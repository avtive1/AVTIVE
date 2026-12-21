import { NextResponse, type NextRequest } from "next/server";
import {
  getCanonicalAppOrigin,
  isAppOnlyPathname,
  isMarketingHostname,
  normalizeHostname,
} from "@/features/marketing/marketing-links";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const rawHost =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host;
  const pathname = request.nextUrl.pathname;

  if (isMarketingHostname(rawHost)) {
    // 1. On marketing hosts (www.avtive.app, avtive.app), serve the integrated
    //    marketing homepage at "/" without replacing the main app's root screen.
    if (pathname === "/") {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = "/marketing";
      const reqHeaders = new Headers(request.headers);
      reqHeaders.set("x-avtive-marketing-host", normalizeHostname(rawHost));
      return NextResponse.rewrite(rewriteUrl, {
        request: { headers: reqHeaders },
      });
    }

    // 2. Application/auth/workspace routes must never render inside the marketing
    //    domain — safely redirect to the canonical App origin preserving query params.
    if (isAppOnlyPathname(pathname)) {
      const appOrigin = getCanonicalAppOrigin();
      const target = new URL(`${pathname}${request.nextUrl.search}`, appOrigin);
      return NextResponse.redirect(target, 307);
    }
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff|woff2|ico)$).*)",
  ],
};
