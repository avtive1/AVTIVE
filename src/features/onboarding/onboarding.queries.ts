import { requireAuthenticatedUser } from "@/features/auth/auth.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { OnboardingProfileState } from "./onboarding.types";

/**
 * Loads genuine user and profile state needed by onboarding screens.
 */
export async function getOnboardingState(): Promise<OnboardingProfileState> {
  const user = await requireAuthenticatedUser();

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const accountType = meta.account_type === "team" ? "team" : "self";
  const email = user.email ?? "";
  const fallbackName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    email.split("@")[0] ||
    "User";

  let profileName = fallbackName;
  let profileTitle = typeof meta.title === "string" ? meta.title : "";
  let organization =
    typeof meta.organization === "string" ? meta.organization : "";
  let avatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url.trim()
      ? meta.avatar_url.trim()
      : null;

  if (isPublicSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const [profileResult, companyResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("name, title, organization, avatar_url")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("company_profiles")
          .select("company_name, title")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

      if (profileResult.data) {
        if (profileResult.data.name?.trim()) {
          profileName = profileResult.data.name.trim();
        }
        if (profileResult.data.title?.trim()) {
          profileTitle = profileResult.data.title.trim();
        }
        if (profileResult.data.organization?.trim()) {
          organization = profileResult.data.organization.trim();
        }
        if (profileResult.data.avatar_url?.trim()) {
          avatarUrl = profileResult.data.avatar_url.trim();
        }
      }

      if (companyResult.data) {
        if (companyResult.data.company_name?.trim()) {
          organization = companyResult.data.company_name.trim();
        }
        if (!profileTitle && companyResult.data.title?.trim()) {
          profileTitle = companyResult.data.title.trim();
        }
      }
    } catch {
      // Keep user metadata fallbacks if database queries fail before schema setup.
    }
  }

  const firstName = profileName.split(/\s+/)[0] || "there";
  const initial = firstName.charAt(0).toUpperCase() || "A";

  return {
    userId: user.id,
    email,
    fullName: profileName,
    firstName,
    initial,
    avatarUrl,
    accountType,
    title: profileTitle,
    organization,
    linkedinUrl:
      typeof meta.linkedin_url === "string" ? meta.linkedin_url : "",
    onboardingCompleted: Boolean(meta.onboarding_completed),
  };
}
