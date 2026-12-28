import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sendAuthNotificationEmail } from "@/lib/auth/auth-notifications";
import {
  signActivityCookieValue,
  verifyActivityCookieValue,
} from "@/lib/auth/session-activity-server";
import {
  ACTIVITY_COOKIE_NAME,
  getSessionInactivityTimeoutMs,
  isActivityTimestampExpired,
  isProtectedWorkspacePath,
  LAST_LOGIN_EMAIL_COOKIE_NAME,
} from "@/lib/auth/session-timeout";
import { getPublicSupabaseEnv, isPublicSupabaseConfigured } from "@/lib/env";
import type { Database } from "@/types/database.types";
import {
  applySessionPersistenceCookieOptions,
  isSessionOnlyModeFromCookies,
} from "./session-persistence";

/**
 * Refreshes expiring Supabase auth sessions via Next.js proxy cookies, enforces
 * the server-side inactivity timeout policy on protected workspace routes using
 * an HMAC-signed HttpOnly activity cookie, and preserves session-only cookie
 * persistence and CDN no-store headers.
 */
export async function updateSession(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  const currentPathWithQuery = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  requestHeaders.set("x-avtive-pathname", currentPathWithQuery);

  let supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  });

  if (!isPublicSupabaseConfigured()) {
    return supabaseResponse;
  }

  const pathname = request.nextUrl.pathname;
  const isProtected = isProtectedWorkspacePath(pathname);
  const hasSupabaseAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));

  // Fast path: anonymous visitors with zero Supabase auth cookies skip creating
  // a Supabase SSR client and avoid a blocking cross-region Auth network round-trip.
  if (!isProtected && !hasSupabaseAuthCookie) {
    return supabaseResponse;
  }

  try {
    const { url, publishableKey } = getPublicSupabaseEnv();

    const supabase = createServerClient<Database>(url, publishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          const sessionOnly = isSessionOnlyModeFromCookies(
            request.cookies.getAll()
          );
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request: { headers: requestHeaders },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(
              name,
              value,
              applySessionPersistenceCookieOptions(value, options, sessionOnly)
            )
          );
          if (headers) {
            for (const [headerName, headerValue] of Object.entries(headers)) {
              supabaseResponse.headers.set(headerName, headerValue);
            }
          }
        },
      },
    });

    const isSessionAwareEntryRoute =
      pathname === "/" ||
      pathname === "/login" ||
      pathname === "/signup" ||
      pathname === "/register";

    if (!isProtected) {
      if (isSessionAwareEntryRoute) {
        const {
          data: { user: entryUser },
        } = await supabase.auth.getUser();
        if (entryUser && entryUser.email_confirmed_at) {
          const nextParam = request.nextUrl.searchParams.get("next") ?? "";
          const isInviteFlow =
            nextParam.startsWith("/workspaces/invite/") ||
            nextParam.startsWith("/join-workspace/");
          if (!isInviteFlow) {
            const redirectUrl = new URL("/dashboard", request.url);
            const redirectRes = NextResponse.redirect(redirectUrl);
            for (const cookie of supabaseResponse.cookies.getAll()) {
              redirectRes.cookies.set(cookie);
            }
            return redirectRes;
          }
        }
      } else {
        await supabase.auth.getClaims();
      }
      return supabaseResponse;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return supabaseResponse;
    }

    const isHttps =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ||
      request.nextUrl.protocol === "https:";
    const rawActivity = request.cookies.get(ACTIVITY_COOKIE_NAME)?.value;
    const verifiedTs = await verifyActivityCookieValue(rawActivity, user.id);

    if (verifiedTs !== null && isActivityTimestampExpired(verifiedTs)) {
      // Server-enforced inactivity expiry: notify, sign out, clear cookies, redirect to login
      if (user.email) {
        const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
        const userName =
          (typeof meta.full_name === "string" && meta.full_name.trim()) ||
          user.email.split("@")[0] ||
          null;
        await sendAuthNotificationEmail({
          type: "logout",
          userId: user.id,
          email: user.email,
          userName,
          reason: "inactivity_timeout",
          userAgent: request.headers.get("user-agent"),
        }).catch(() => {});
      }

      await supabase.auth.signOut().catch(() => {});

      const loginUrl = new URL("/login?reason=session_expired", request.url);
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.cookies.set(ACTIVITY_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 0,
      });
      redirectResponse.cookies.set(LAST_LOGIN_EMAIL_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 0,
      });
      for (const cookie of request.cookies.getAll()) {
        if (cookie.name.startsWith("sb-")) {
          redirectResponse.cookies.set(cookie.name, "", {
            path: "/",
            maxAge: 0,
          });
        }
      }
      return redirectResponse;
    }

    // Always disable browser/CDN caching on protected workspace routes so
    // back/forward navigation after sign-out never reveals protected content.
    supabaseResponse.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private"
    );
    supabaseResponse.headers.set("Pragma", "no-cache");

    // Seed signed activity cookie on first protected navigation after deploy/OAuth
    if (verifiedTs === null) {
      const freshCookie = await signActivityCookieValue(user.id, Date.now());
      supabaseResponse.cookies.set(ACTIVITY_COOKIE_NAME, freshCookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: Math.ceil(getSessionInactivityTimeoutMs() / 1000) + 60,
      });
    }
  } catch {
    // Allow public and guarded routes to proceed gracefully on transient errors.
  }

  return supabaseResponse;
}
