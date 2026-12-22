import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Unified single-application proxy:
 * - Public marketing routes (/, /beta-access, /unsubscribe) and public sharing/invite
 *   routes render without forcing login.
 * - Auth and workspace routes (/login, /register, /signup, /onboarding/*, /dashboard/*)
 *   live on the exact same application origin with refreshed Supabase SSR cookies
 *   and zero cross-domain redirects.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff|woff2|ico)$).*)",
  ],
};
