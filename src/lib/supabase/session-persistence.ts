import type { CookieOptions } from "@supabase/ssr";

export const SESSION_MODE_COOKIE_NAME = "avtive_session_mode";
export const SESSION_ONLY_VALUE = "session";

export type CookieRecord = {
  name: string;
  value: string;
};

/**
 * Returns true when the current browser/request opted out of "Keep me logged in"
 * and requested browser-session-only auth cookies.
 */
export function isSessionOnlyModeFromCookies(
  cookies: readonly CookieRecord[] | null | undefined
): boolean {
  if (!cookies || cookies.length === 0) return false;
  return cookies.some(
    (cookie) =>
      cookie.name === SESSION_MODE_COOKIE_NAME &&
      cookie.value === SESSION_ONLY_VALUE
  );
}

/**
 * Strips `maxAge` and `expires` from Supabase auth cookies when session-only mode
 * is active, while always preserving cookie-deletion writes (`maxAge === 0` or empty value).
 */
export function applySessionPersistenceCookieOptions(
  value: string,
  options: CookieOptions | undefined,
  sessionOnly: boolean
): CookieOptions {
  const next: CookieOptions = { ...(options ?? {}) };
  if (!sessionOnly) {
    return next;
  }

  const isDeletion =
    value === "" ||
    next.maxAge === 0 ||
    (next.expires instanceof Date && next.expires.getTime() <= Date.now());

  if (isDeletion) {
    return next;
  }

  delete next.maxAge;
  delete next.expires;
  return next;
}

/**
 * Parses `document.cookie` into `{ name, value }` pairs in browser contexts.
 */
export function parseDocumentCookies(cookieHeader?: string): CookieRecord[] {
  const raw =
    cookieHeader ??
    (typeof document !== "undefined" ? document.cookie : "");
  if (!raw) return [];

  const result: CookieRecord[] = [];
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const name = trimmed.slice(0, eqIndex).trim();
    const rawValue = trimmed.slice(eqIndex + 1).trim();
    if (!name) continue;
    try {
      result.push({ name, value: decodeURIComponent(rawValue) });
    } catch {
      result.push({ name, value: rawValue });
    }
  }
  return result;
}

/**
 * Serializes a single browser cookie string for `document.cookie` assignment.
 */
export function serializeBrowserCookie(
  name: string,
  value: string,
  options?: CookieOptions
): string {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  const path = options?.path ?? "/";
  segments.push(`Path=${path}`);

  if (options?.domain) {
    segments.push(`Domain=${options.domain}`);
  }
  if (typeof options?.maxAge === "number") {
    segments.push(`Max-Age=${Math.floor(options.maxAge)}`);
  }
  if (options?.expires instanceof Date) {
    segments.push(`Expires=${options.expires.toUTCString()}`);
  }
  if (options?.sameSite) {
    const sameSiteValue =
      options.sameSite === true
        ? "Strict"
        : typeof options.sameSite === "string"
          ? options.sameSite.charAt(0).toUpperCase() +
            options.sameSite.slice(1).toLowerCase()
          : null;
    if (sameSiteValue) {
      segments.push(`SameSite=${sameSiteValue}`);
    }
  } else {
    segments.push("SameSite=Lax");
  }

  const isHttps =
    typeof window !== "undefined" && window.location?.protocol === "https:";
  if (options?.secure || (options?.secure !== false && isHttps)) {
    segments.push("Secure");
  }

  return segments.join("; ");
}

/**
 * Sets or clears the non-sensitive `avtive_session_mode` preference cookie in the browser.
 * - `keepLoggedIn = false`: writes a browser session cookie (`avtive_session_mode=session`)
 *   so subsequent Supabase auth cookies omit `Max-Age`/`Expires`.
 * - `keepLoggedIn = true`: clears the marker cookie so Supabase uses persistent cookies.
 */
export function setBrowserSessionMode(keepLoggedIn: boolean): void {
  if (typeof document === "undefined") return;
  if (keepLoggedIn) {
    document.cookie = serializeBrowserCookie(SESSION_MODE_COOKIE_NAME, "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
    });
  } else {
    document.cookie = serializeBrowserCookie(
      SESSION_MODE_COOKIE_NAME,
      SESSION_ONLY_VALUE,
      {
        path: "/",
        sameSite: "lax",
      }
    );
  }
}
