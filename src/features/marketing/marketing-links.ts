import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import type { AccountType } from "@/features/auth/auth.types";

const DEFAULT_MARKETING_HOSTS = new Set(["www.avtive.app", "avtive.app"]);

const ATTRIBUTION_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
] as const;

const APP_ONLY_PATH_PREFIXES = [
  "/login",
  "/signup",
  "/register",
  "/welcome",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/update-password",
  "/referral-code",
  "/suspended",
  "/auth/",
  "/dashboard",
  "/onboarding",
  "/profile",
  "/settings",
  "/contacts",
  "/workspaces",
  "/sharing",
  "/leads",
  "/recommendations",
  "/verification",
  "/exports",
  "/support",
  "/account",
  "/admin",
] as const;

export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost || typeof rawHost !== "string") return "";
  const first = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  return first.replace(/:\d+$/, "");
}

function getConfiguredMarketingHostSet(): Set<string> {
  const hosts = new Set(DEFAULT_MARKETING_HOSTS);
  const extra =
    process.env.MARKETING_HOSTNAMES ??
    process.env.NEXT_PUBLIC_MARKETING_HOSTNAMES ??
    "";
  for (const part of extra.split(",")) {
    const clean = normalizeHostname(part);
    if (clean) hosts.add(clean);
  }
  return hosts;
}

/**
 * Identifies configured public marketing domain hostnames (e.g. www.avtive.app, avtive.app).
 */
export function isMarketingHostname(rawHost: string | null | undefined): boolean {
  const host = normalizeHostname(rawHost);
  if (!host) return false;
  return getConfiguredMarketingHostSet().has(host);
}

/**
 * Returns true when a pathname belongs to the Avtive product auth, onboarding,
 * workspace, or dashboard routes rather than the public marketing pages.
 */
export function isAppOnlyPathname(pathname: string): boolean {
  const clean = pathname.trim();
  if (!clean.startsWith("/")) return false;
  return APP_ONLY_PATH_PREFIXES.some(
    (prefix) =>
      clean === prefix ||
      clean.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`)
  );
}

export const CANONICAL_PRODUCTION_ORIGIN = "https://www.avtive.app";

/**
 * Normalizes a configured origin URL so bare apex `avtive.app` always resolves
 * to the single canonical production origin `https://www.avtive.app`.
 */
export function normalizeCanonicalOrigin(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("URL must use http or https protocol.");
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "avtive.app") {
    return CANONICAL_PRODUCTION_ORIGIN;
  }
  return parsed.origin.replace(/\/+$/, "");
}

/**
 * Resolves the canonical origin of the unified Avtive application for outbound
 * transactional emails and absolute link generation.
 * Only allows http(s) URLs, normalizes apex `avtive.app` to `www.avtive.app`,
 * and defaults to `https://www.avtive.app` (never a separate Vercel URL).
 */
export function getCanonicalAppOrigin(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_MARKETING_URL,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      return normalizeCanonicalOrigin(trimmed);
    } catch {
      // ignore invalid URL
    }
  }
  return CANONICAL_PRODUCTION_ORIGIN;
}

export function getCanonicalMarketingOrigin(): string {
  return getCanonicalAppOrigin();
}

/**
 * Sanitizes a marketing attribution parameter value (alphanumeric, hyphen, underscore, dot).
 */
export function sanitizeAttributionValue(
  raw: string | null | undefined,
  maxLen = 80
): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .slice(0, maxLen);
}

/**
 * Builds a safe same-origin link from the integrated landing page to the existing
 * Avtive product authentication routes (/register, /signup, /login), preserving
 * sanitized attribution and next-redirect parameters.
 *
 * Because the landing page and product run as ONE unified Next.js application,
 * links default to clean same-origin relative paths (/login?..., /register?...)
 * on every hostname unless `forceAbsolute: true` is explicitly requested (e.g. emails).
 */
export function buildMarketingToAppHref(
  targetPath: "/register" | "/signup" | "/login" | "/welcome",
  options?: {
    accountType?: AccountType;
    source?: string;
    next?: string | null;
    incomingParams?: URLSearchParams | Record<string, string | null | undefined>;
    currentHost?: string | null;
    forceAbsolute?: boolean;
  }
): string {
  const params = new URLSearchParams();

  if (targetPath !== "/login" && options?.accountType) {
    params.set("accountType", options.accountType);
  }

  const safeNext = options?.next ? sanitizeRedirectPath(options.next, "") : "";
  if (safeNext) {
    params.set("next", safeNext);
  }

  const cleanSource = sanitizeAttributionValue(options?.source);
  if (cleanSource) {
    params.set("source", cleanSource);
  }

  if (options?.incomingParams) {
    const readParam = (key: string): string | null | undefined =>
      options.incomingParams instanceof URLSearchParams
        ? options.incomingParams.get(key)
        : options.incomingParams?.[key];

    for (const key of ATTRIBUTION_PARAMS) {
      const sanitized = sanitizeAttributionValue(readParam(key));
      if (sanitized) {
        params.set(key, sanitized);
      }
    }
  }

  const qs = params.toString();
  const relativePath = qs ? `${targetPath}?${qs}` : targetPath;

  if (options?.forceAbsolute === true) {
    return `${getCanonicalAppOrigin()}${relativePath}`;
  }

  return relativePath;
}
