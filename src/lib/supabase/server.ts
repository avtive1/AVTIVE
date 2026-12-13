import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getPublicSupabaseEnv } from "@/lib/env";
import type { Database } from "@/types/database.types";
import {
  applySessionPersistenceCookieOptions,
  isSessionOnlyModeFromCookies,
} from "./session-persistence";

/**
 * Creates a per-request Supabase SSR server client bound to Next.js cookies,
 * preserving session-only vs persistent cookie preferences during token refresh.
 */
export async function createClient(): Promise<SupabaseClient<Database>> {
  const cookieStore = await cookies();
  const { url, publishableKey } = getPublicSupabaseEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          const sessionOnly = isSessionOnlyModeFromCookies(
            cookieStore.getAll()
          );
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(
              name,
              value,
              applySessionPersistenceCookieOptions(value, options, sessionOnly)
            )
          );
        } catch {
          // Called from a Server Component render where cookies cannot be mutated.
        }
      },
    },
  });
}
