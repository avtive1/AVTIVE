import { headers } from "next/headers";
import { getSiteUrl } from "./env";

/**
 * Resolves the canonical absolute origin URL for server-side QR codes, NFC links,
 * public profile cards, and email signatures without falling back to broken relative paths.
 */
export async function resolveRequestSiteUrl(): Promise<string> {
  try {
    return getSiteUrl();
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
      const rawProto = hdrs
        .get("x-forwarded-proto")
        ?.split(",")[0]
        ?.trim()
        .toLowerCase();
      const proto =
        rawProto === "http" || rawProto === "https"
          ? rawProto
          : rawHost.startsWith("localhost") || rawHost.startsWith("127.0.0.1")
            ? "http"
            : "https";
      return `${proto}://${rawHost}`;
    }
  } catch {
    // Outside a request context (e.g. unit tests)
  }

  return "http://localhost:3000";
}
