import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { sanitizeRedirectPath } from "./auth.schemas";

export type PlatformAdminRole = "super_admin" | "moderator" | "verifier";

/**
 * Retrieves the currently authenticated Supabase user on the server.
 * Deduplicated per RSC request via React `cache()`.
 * Returns null when Supabase is unconfigured or no valid session exists.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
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
});

/**
 * Checks whether the authenticated user has an active platform suspension.
 * Degrades cleanly if the suspension table has not been applied yet.
 */
export async function getActiveAccountSuspension(
  userId: string
): Promise<{ suspended: boolean; reason: string | null }> {
  if (!isPublicSupabaseConfigured()) {
    return { suspended: false, reason: null };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("account_suspensions")
      .select("reason")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("suspended_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return { suspended: false, reason: null };
    }

    return { suspended: true, reason: data.reason };
  } catch {
    return { suspended: false, reason: null };
  }
}

/**
 * Enforces an authenticated, non-suspended session on protected workspace routes.
 * Redirects unauthenticated visitors to /login and suspended accounts to /suspended.
 */
export async function requireAuthenticatedUser(options?: {
  allowSuspended?: boolean;
  nextPath?: string;
}): Promise<User> {
  const user = await getCurrentUser();

  if (!user) {
    let rawNext = options?.nextPath ?? null;
    if (!rawNext) {
      try {
        const hdrs = await headers();
        rawNext = hdrs.get("x-avtive-pathname");
      } catch {
        rawNext = null;
      }
    }

    const safeNext = rawNext ? sanitizeRedirectPath(rawNext, "") : "";
    if (
      safeNext &&
      safeNext !== "/" &&
      !safeNext.startsWith("/login") &&
      !safeNext.startsWith("/signup") &&
      !safeNext.startsWith("/register") &&
      !safeNext.startsWith("/verify-email")
    ) {
      redirect(`/login?next=${encodeURIComponent(safeNext)}`);
    }
    redirect("/login");
  }

  // Enforce email verification on all protected workspace routes (Google accounts with
  // verified email claims already have email_confirmed_at populated by Supabase).
  if (!user.email_confirmed_at && user.email) {
    const verifyParams = new URLSearchParams({
      email: user.email.trim().toLowerCase(),
      flow: "email",
    });
    redirect(`/verify-email?${verifyParams.toString()}`);
  }

  if (!options?.allowSuspended) {
    const suspension = await getActiveAccountSuspension(user.id);
    if (suspension.suspended) {
      redirect("/suspended");
    }
  }

  return user;
}

/**
 * Checks platform-admin membership strictly via the server-managed `public.platform_admins`
 * table (NEVER trusts editable `user_metadata` or client claims).
 */
export async function getPlatformAdminRecord(
  userId: string
): Promise<{ isAdmin: boolean; adminRole: PlatformAdminRole | null }> {
  if (!isPublicSupabaseConfigured()) {
    return { isAdmin: false, adminRole: null };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("platform_admins")
      .select("admin_role")
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data?.admin_role) {
      return { isAdmin: false, adminRole: null };
    }

    const rawRole = data.admin_role;
    if (
      rawRole !== "super_admin" &&
      rawRole !== "moderator" &&
      rawRole !== "verifier"
    ) {
      return { isAdmin: false, adminRole: null };
    }

    return { isAdmin: true, adminRole: rawRole };
  } catch {
    return { isAdmin: false, adminRole: null };
  }
}

/**
 * Enforces Platform Admin Panel authorization on server components and actions.
 */
export async function requirePlatformAdmin(): Promise<{
  user: User;
  adminRole: PlatformAdminRole;
}> {
  const user = await requireAuthenticatedUser();
  const { isAdmin, adminRole } = await getPlatformAdminRecord(user.id);
  if (!isAdmin || !adminRole) {
    redirect("/dashboard");
  }
  return { user, adminRole };
}
