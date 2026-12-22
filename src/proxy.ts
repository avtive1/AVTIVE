import { NextResponse, type NextRequest } from "next/server";
import {
  CANONICAL_PRODUCTION_ORIGIN,
  normalizeHostname,
} from "@/features/marketing/marketing-links";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Unified single-application proxy:
 * - Bare apex `avtive.app` permanently redirects (308) to `https://www.avtive.app`,
 *   preserving pathname and query parameters so the entire user journey stays on one host.
 * - Public marketing routes (/, /beta-access, /unsubscribe) and public sharing/invite
 *   routes render without forcing login.
 * - Auth and workspace routes (/welcome, /login, /register, /signup, /onboarding/*, /dashboard/*)
 *   live on the exact same application origin with refreshed Supabase SSR cookies
 *   and zero cross-domain redirects.
 */
export async function proxy(request: NextRequest) {
  const rawHost =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host;
  const host = normalizeHostname(rawHost);

  if (host === "avtive.app") {
    const target = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      CANONICAL_PRODUCTION_ORIGIN
    );
    return NextResponse.redirect(target, 308);
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff|woff2|ico)$).*)",
  ],
};
