import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerSupabaseAdminEnv } from "@/lib/env";
import type { Database } from "@/types/database.types";

/**
 * Creates a server-only Supabase admin client using SUPABASE_SECRET_KEY.
 * Never import or invoke this module from Client Components.
 */
export function createAdminClient(): SupabaseClient<Database> {
  if (typeof window !== "undefined") {
    throw new Error(
      "Server-only Supabase admin client cannot be accessed in the browser."
    );
  }

  const { url, secretKey } = getServerSupabaseAdminEnv();

  return createClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
