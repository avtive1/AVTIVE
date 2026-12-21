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
  const extra = process.env.MARKETING_HOSTNAMES ?? process.env.NEXT_PUBLIC_MARKETING_HOSTNAMES ?? "";
  for (const part of extra.split(",")) {
    const clean = normalizeHostname(part);
    if (clean) hosts.add(clean);
  }
  return hosts;
}

/**
 * Returns true strictly when the incoming request hostname belongs to the
 * public marketing website domain (e.g. www.avtive.app, avtive.app).
 * Never treats app.avtive.app, avtive-rho.vercel.app, preview URLs, or localhost
 * as marketing hosts unless explicitly configured via MARKETING_HOSTNAMES.
 */
export function isMarketingHostname(rawHost: string | null | undefined): boolean {
  const host = normalizeHostname(rawHost);
  if (!host) return false;
  return getConfiguredMarketingHostSet().has(host);
}

/**
 * Returns true when a pathname belongs exclusively to the Avtive application
 * (auth, onboarding, workspace, or dashboard) rather than the marketing site.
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

/**
 * Resolves the safe canonical origin of the main Avtive application
 * (e.g., https://app.avtive.app or https://avtive-rho.vercel.app).
 * Only allows http(s) URLs and never falls back to arbitrary user-supplied hosts.
 */
export function getCanonicalAppOrigin(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        !isMarketingHostname(parsed.host)
      ) {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return "https://app.avtive.app";
}

export function getCanonicalMarketingOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_MARKETING_URL?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return "https://www.avtive.app";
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
 * Builds a safe link from the marketing website to the central Avtive application
 * authentication routes (/register, /signup, /login) preserving safe attribution
 * and next-redirect parameters.
 *
 * - On marketing hosts (www.avtive.app, avtive.app): returns an absolute URL
 *   targeting the canonical App origin (e.g. https://app.avtive.app/register?...).
 * - On app/preview/local hosts (app.avtive.app, avtive-rho.vercel.app, localhost):
 *   returns a clean relative path (/register?...) so preview & local QA stay on-origin.
 */
export function buildMarketingToAppHref(
  targetPath: "/register" | "/signup" | "/login",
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

  const useAbsolute =
    options?.forceAbsolute === true ||
    isMarketingHostname(options?.currentHost);

  if (useAbsolute) {
    return `${getCanonicalAppOrigin()}${relativePath}`;
  }

  return relativePath;
}
