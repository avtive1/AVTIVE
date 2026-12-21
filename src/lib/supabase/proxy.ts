import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv, isPublicSupabaseConfigured } from "@/lib/env";
import type { Database } from "@/types/database.types";
import {
  applySessionPersistenceCookieOptions,
  isSessionOnlyModeFromCookies,
} from "./session-persistence";

/**
 * Refreshes expiring Supabase auth sessions via Next.js proxy cookies so
 * Server Components and Route Handlers consistently observe valid sessions,
 * while preserving session-only cookie persistence and CDN no-store headers.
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

    await supabase.auth.getClaims();
  } catch {
    // Allow public and guarded routes to proceed gracefully on transient errors.
  }

  return supabaseResponse;
}
