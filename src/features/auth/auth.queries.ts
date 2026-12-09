import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Retrieves the currently authenticated Supabase user on the server.
 * Returns null when Supabase is unconfigured or no valid session exists.
 */
export async function getCurrentUser(): Promise<User | null> {
  if (!isPublicSupabaseConfigured()) {
    return null;
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

/**
 * Enforces an authenticated session on protected workspace routes.
 * Redirects unauthenticated visitors to /login.
 */
export async function requireAuthenticatedUser(): Promise<User> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}
