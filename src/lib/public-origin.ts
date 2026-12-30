export const CANONICAL_PUBLIC_ORIGIN = "https://www.avtive.app";

/**
 * Resolves the canonical public origin for client-side QR codes and copied card URLs.
 * Always forces `https://www.avtive.app` for bare apex `avtive.app`, `www.avtive.app`,
 * and any `*.vercel.app` deployment host (including branch preview deployments behind
 * Vercel SSO login protection). Preserves local dev origins (`localhost`, `127.0.0.1`).
 */
export function resolveCanonicalPublicOrigin(rawOrigin?: string): string {
  const candidate =
    rawOrigin ??
    (typeof window !== "undefined" ? window.location.origin : CANONICAL_PUBLIC_ORIGIN);

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") {
      return parsed.origin;
    }
    if (
      host === "avtive.app" ||
      host === "www.avtive.app" ||
      host.endsWith(".vercel.app")
    ) {
      return CANONICAL_PUBLIC_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return CANONICAL_PUBLIC_ORIGIN;
  }
}

/**
 * Appends `src=qr` to a public profile URL without creating duplicate query delimiters.
 */
export function appendQrSourceParam(profileUrl: string): string {
  if (!profileUrl) return "";
  try {
    const parsed = new URL(profileUrl);
    if (!parsed.searchParams.has("src")) {
      parsed.searchParams.set("src", "qr");
    }
    return parsed.toString();
  } catch {
    return profileUrl.includes("?")
      ? `${profileUrl}&src=qr`
      : `${profileUrl}?src=qr`;
  }
}
