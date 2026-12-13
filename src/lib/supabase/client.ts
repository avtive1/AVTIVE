import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicSupabaseEnv } from "@/lib/env";
import type { Database } from "@/types/database.types";
import {
  applySessionPersistenceCookieOptions,
  isSessionOnlyModeFromCookies,
  parseDocumentCookies,
  serializeBrowserCookie,
} from "./session-persistence";

let browserClient: SupabaseClient<Database> | null = null;

/**
 * Returns the browser Supabase SSR client initialized with centralized
 * validated environment configuration and Keep-Me-Logged-In cookie persistence.
 */
export function createClient(): SupabaseClient<Database> {
  if (browserClient === null) {
    const { url, publishableKey } = getPublicSupabaseEnv();
    browserClient = createBrowserClient<Database>(url, publishableKey, {
      cookies: {
        getAll() {
          return parseDocumentCookies();
        },
        setAll(cookiesToSet) {
          if (typeof document === "undefined") return;
          const sessionOnly = isSessionOnlyModeFromCookies(
            parseDocumentCookies()
          );
          for (const { name, value, options } of cookiesToSet) {
            const effectiveOptions = applySessionPersistenceCookieOptions(
              value,
              options,
              sessionOnly
            );
            document.cookie = serializeBrowserCookie(
              name,
              value,
              effectiveOptions
            );
          }
        },
      },
    });
  }

  return browserClient;
}
