import { headers } from "next/headers";
import { getSiteUrl } from "./env";

function normalizeAvtiveOrigin(origin: string): string {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "avtive.app" ||
      (host === "avtive-rho.vercel.app" && process.env.VERCEL_ENV === "production")
    ) {
      return "https://www.avtive.app";
    }
    return parsed.origin;
  } catch {
    return origin;
  }
}

/**
 * Resolves the canonical absolute origin URL for server-side QR codes, NFC links,
 * public profile cards, and email signatures without falling back to broken relative paths
 * or bare apex avtive.app redirects.
 */
export async function resolveRequestSiteUrl(): Promise<string> {
  try {
    return normalizeAvtiveOrigin(getSiteUrl());
  } catch {
    // Fall back to incoming request headers when NEXT_PUBLIC_SITE_URL is unset
  }

  try {
    const hdrs = await headers();
    const rawHost =
      hdrs.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      hdrs.get("host")?.split(",")[0]?.trim() ||
      "";
    if (rawHost && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost)) {
      const loweredHost = rawHost.toLowerCase();
      if (loweredHost === "avtive.app") {
        return "https://www.avtive.app";
      }
      const rawProto = hdrs
        .get("x-forwarded-proto")
        ?.split(",")[0]
        ?.trim()
        .toLowerCase();
      const proto =
        rawProto === "http" || rawProto === "https"
          ? rawProto
          : loweredHost.startsWith("localhost") || loweredHost.startsWith("127.0.0.1")
            ? "http"
            : "https";
      return `${proto}://${rawHost}`;
    }
  } catch {
    // Outside a request context (e.g. unit tests)
  }

  return "http://localhost:3000";
}
