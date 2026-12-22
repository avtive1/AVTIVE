import { sanitizeRedirectPath } from "./auth.schemas";
import type { AccountType } from "./auth.types";

const PENDING_ACCOUNT_TYPE_STORAGE_KEY = "avtive_pending_account_type";
const ACCOUNT_TYPE_CHANGE_EVENT = "avtive:account-type-change";

export const SAFE_ATTRIBUTION_KEYS = [
  "source",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
] as const;

export type SafeAttributionKey = (typeof SAFE_ATTRIBUTION_KEYS)[number];
export type AuthAttributionParams = Partial<
  Record<SafeAttributionKey, string | null | undefined>
>;

function sanitizeAttributionParam(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .slice(0, 80);
}

/**
 * Extracts and sanitizes safe marketing attribution query parameters
 * (`source`, `utm_*`, `ref`) from URLSearchParams or a plain record.
 */
export function extractAttributionParams(
  input:
    | URLSearchParams
    | Record<string, string | string[] | null | undefined>
    | null
    | undefined
): Partial<Record<SafeAttributionKey, string>> {
  const result: Partial<Record<SafeAttributionKey, string>> = {};
  if (!input) return result;

  for (const key of SAFE_ATTRIBUTION_KEYS) {
    const raw =
      input instanceof URLSearchParams
        ? input.get(key)
        : Array.isArray(input[key])
          ? input[key]?.[0]
          : input[key];
    const clean = sanitizeAttributionParam(raw);
    if (clean) {
      result[key] = clean;
    }
  }
  return result;
}

/**
 * Parses an untrusted query parameter or stored string into a strict AccountType,
 * returning null when absent or invalid so callers can distinguish explicit intent
 * from defaults.
 */
export function parseAccountTypeParam(
  raw: string | null | undefined
): AccountType | null {
  if (!raw || typeof raw !== "string") {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "team" || normalized === "self") {
    return normalized;
  }
  return null;
}

export function savePendingAccountType(accountType: AccountType): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_ACCOUNT_TYPE_STORAGE_KEY, accountType);
    window.dispatchEvent(new Event(ACCOUNT_TYPE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors in restricted browser modes
  }
}

export function readPendingAccountType(): AccountType | null {
  if (typeof window === "undefined") return null;
  try {
    return parseAccountTypeParam(
      window.sessionStorage.getItem(PENDING_ACCOUNT_TYPE_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function getServerPendingAccountType(): AccountType | null {
  return null;
}

export function subscribePendingAccountType(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(ACCOUNT_TYPE_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(ACCOUNT_TYPE_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function clearPendingAccountType(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_ACCOUNT_TYPE_STORAGE_KEY);
    window.dispatchEvent(new Event(ACCOUNT_TYPE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Builds a /signup, /register, or /login href preserving accountType, safe next path,
 * pre-filled invited email, and safe marketing attribution parameters when present.
 */
export function buildAuthFlowHref(
  pathname: "/signup" | "/register" | "/login",
  options?: {
    accountType?: AccountType | null;
    next?: string | null;
    email?: string | null;
    attribution?: AuthAttributionParams | null;
  }
): string {
  const params = new URLSearchParams();
  if (pathname !== "/login" && options?.accountType) {
    params.set("accountType", options.accountType);
  }
  const safeNext = options?.next ? sanitizeRedirectPath(options.next, "") : "";
  if (safeNext) {
    params.set("next", safeNext);
  }
  const cleanEmail = (options?.email ?? "").trim();
  if (cleanEmail) {
    params.set("email", cleanEmail);
  }
  if (options?.attribution) {
    for (const key of SAFE_ATTRIBUTION_KEYS) {
      const cleanValue = sanitizeAttributionParam(options.attribution[key]);
      if (cleanValue) {
        params.set(key, cleanValue);
      }
    }
  }
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
