import { requireAuthenticatedUser } from "@/features/auth/auth.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { DashboardOverview } from "./dashboard.types";
import { calculateProfileCompletion } from "./dashboard.utils";

/**
 * Loads authenticated user workspace and card summary state for Dashboard Foundation.
 */
export async function getDashboardOverview(): Promise<DashboardOverview> {
  const user = await requireAuthenticatedUser();
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const accountType = meta.account_type === "team" ? "team" : "self";
  const email = user.email ?? "";

  let fullName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    email.split("@")[0] ||
    "User";
  let title = typeof meta.title === "string" ? meta.title.trim() : "";
  let organization =
    typeof meta.organization === "string" ? meta.organization.trim() : "";
  let about = "";
  let avatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url.trim()
      ? meta.avatar_url.trim()
      : null;
  let vcardTheme = "basic";
  let linksCount =
    typeof meta.linkedin_url === "string" && meta.linkedin_url.trim() ? 1 : 0;

  if (isPublicSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const [profileRes, companyRes, settingsRes, linksRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("name, title, about, avatar_url")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("company_profiles")
          .select("company_name, title")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("user_settings")
          .select("vcard_theme")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("social_links")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
      ]);

      if (profileRes.data) {
        if (profileRes.data.name?.trim()) {
          fullName = profileRes.data.name.trim();
        }
        if (profileRes.data.title?.trim()) {
          title = profileRes.data.title.trim();
        }
        if (profileRes.data.about?.trim()) {
          about = profileRes.data.about.trim();
        }
        if (profileRes.data.avatar_url?.trim()) {
          avatarUrl = profileRes.data.avatar_url.trim();
        }
      }

      if (companyRes.data) {
        if (companyRes.data.company_name?.trim()) {
          organization = companyRes.data.company_name.trim();
        }
        if (!title && companyRes.data.title?.trim()) {
          title = companyRes.data.title.trim();
        }
      }

      if (settingsRes.data?.vcard_theme?.trim()) {
        vcardTheme = settingsRes.data.vcard_theme.trim();
      }

      if (typeof linksRes.count === "number" && linksRes.count > linksCount) {
        linksCount = linksRes.count;
      }
    } catch {
      // Keep user metadata fallback values if DB tables/RLS are not initialized yet.
    }
  }

  const firstName = fullName.split(/\s+/)[0] || "User";
  const initial = firstName.charAt(0).toUpperCase() || "A";
  const workspaceName =
    accountType === "team" && organization
      ? organization
      : `${firstName}'s Workspace`;

  return {
    userId: user.id,
    email,
    fullName,
    firstName,
    initial,
    workspaceName,
    accountType,
    title,
    organization,
    about,
    avatarUrl,
    vcardTheme,
    onboardingCompleted:
      Boolean(meta.onboarding_completed) || Boolean(title && organization),
    profileCompletionPercent: calculateProfileCompletion({
      fullName,
      title,
      organization,
      about,
      avatarUrl,
      linksCount,
    }),
  };
}
