import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv, isPublicSupabaseConfigured } from "@/lib/env";
import type { Database } from "@/types/database.types";

/**
 * Refreshes expiring Supabase auth sessions via Next.js proxy cookies so
 * Server Components and Route Handlers consistently observe valid sessions.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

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
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    });

    await supabase.auth.getClaims();
  } catch {
    // Allow public and guarded routes to proceed gracefully on transient errors.
  }

  return supabaseResponse;
}
