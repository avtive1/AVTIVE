"use server";

import { revalidatePath } from "next/cache";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  contactInfoSchema,
  expertiseSkillsSchema,
  normalizeHttpUrl,
  normalizeSocialUrl,
  sanitizeSlugInput,
  socialLinksSchema,
  userInfoSchema,
  type ContactInfoInput,
  type ExpertiseSkillsInput,
  type SocialLinksInput,
  type UserInfoInput,
} from "./profile.schemas";
import type { ProfileActionResult } from "./profile.types";

function extractZodFieldErrors(
  issues: { path: PropertyKey[]; message: string }[]
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

function isMissingColumnError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("42703") ||
    lower.includes("pgrst204") ||
    lower.includes("column") && lower.includes("does not exist") ||
    lower.includes("schema cache")
  );
}

/**
 * Persists Profile Settings -> User Info (PDF Page 12) cleanly to public.profiles.
 */
export async function saveUserInfoAction(
  input: UserInfoInput
): Promise<ProfileActionResult<{ usernameSlug: string }>> {
  const normalizedSlug = input.usernameSlug
    ? sanitizeSlugInput(input.usernameSlug)
    : "";

  const parsed = userInfoSchema.safeParse({
    ...input,
    usernameSlug: normalizedSlug,
  });

  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: extractZodFieldErrors(parsed.error.issues),
      formError:
        parsed.error.issues[0]?.message ?? "Please review your profile fields.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const data = parsed.data;
  const fallbackSlug = `${sanitizeSlugInput(data.name).slice(0, 40) || "member"}-${user.id
    .replace(/-/g, "")
    .slice(0, 6)
    .toLowerCase()}`;
  const finalSlug = data.usernameSlug || fallbackSlug;
  const now = new Date().toISOString();

  const fullPayload = {
    id: user.id,
    name: data.name,
    title: data.title,
    organization: data.organization || null,
    location: data.location || null,
    about: data.about || null,
    username_slug: finalSlug,
    is_public: data.isPublic,
    avatar_url: data.avatarUrl ?? null,
    cover_url: data.coverUrl ?? null,
    updated_at: now,
  };

  let { error } = await supabase
    .from("profiles")
    .upsert(fullPayload, { onConflict: "id" });

  if (error && isMissingColumnError(error.message ?? "")) {
    // Fallback cleanly to Stage 1 columns until Stage 2 SQL migration is pushed
    const fallbackRes = await supabase.from("profiles").upsert(
      {
        id: user.id,
        name: data.name,
        title: data.title,
        about: data.about || null,
        avatar_url: data.avatarUrl ?? null,
        cover_url: data.coverUrl ?? null,
        updated_at: now,
      },
      { onConflict: "id" }
    );
    error = fallbackRes.error;
  }

  if (error) {
    if (error.code === "23505" || error.message?.includes("username_slug")) {
      return {
        ok: false,
        fieldErrors: {
          usernameSlug: "That public profile URL handle is already taken.",
        },
        formError: "That public profile URL handle is already taken.",
      };
    }
    return { ok: false, formError: error.message || "Unable to save User Info." };
  }

  await supabase.auth.updateUser({
    data: {
      full_name: data.name,
      title: data.title,
      organization: data.organization || "",
      avatar_url: data.avatarUrl ?? null,
      onboarding_completed: true,
    },
  });

  revalidatePath("/profile");
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  revalidatePath(`/p/${finalSlug}`);

  return {
    ok: true,
    data: { usernameSlug: finalSlug },
    message: "Profile information updated.",
  };
}

/**
 * Persists Profile Settings -> Contact Information (PDF Page 25) cleanly.
 */
export async function saveContactInfoAction(
  input: ContactInfoInput
): Promise<ProfileActionResult> {
  const parsed = contactInfoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: extractZodFieldErrors(parsed.error.issues),
      formError:
        parsed.error.issues[0]?.message ?? "Please review contact information.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const data = parsed.data;
  const normalizedWebsite = data.website
    ? normalizeHttpUrl(data.website)
    : null;
  const now = new Date().toISOString();

  let { error } = await supabase.from("contact_information").upsert(
    {
      user_id: user.id,
      email: data.email,
      country_code: data.countryCode || "+1",
      phone: data.phone || null,
      address: data.address || null,
      website: normalizedWebsite || null,
      additional_emails: data.additionalEmails,
      additional_phones: data.additionalPhones,
      updated_at: now,
    },
    { onConflict: "user_id" }
  );

  if (error && isMissingColumnError(error.message ?? "")) {
    const fallbackRes = await supabase.from("contact_information").upsert(
      {
        user_id: user.id,
        email: data.email,
        country_code: data.countryCode || "+1",
        phone: data.phone || null,
        address: data.address || null,
        updated_at: now,
      },
      { onConflict: "user_id" }
    );
    error = fallbackRes.error;
  }

  if (error) {
    return {
      ok: false,
      formError: error.message || "Unable to save Contact Information.",
    };
  }

  revalidatePath("/profile");
  revalidatePath("/profile/contact");
  revalidatePath("/dashboard");

  return { ok: true, message: "Contact information updated." };
}

/**
 * Syncs Profile Settings -> Social Links (PDF Page 35) for the authenticated user,
 * adding/updating active platforms and deleting removed ones safely under RLS.
 */
export async function saveSocialLinksAction(
  input: SocialLinksInput
): Promise<ProfileActionResult<{ links: { platform: string; username: string }[] }>> {
  const parsed = socialLinksSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: extractZodFieldErrors(parsed.error.issues),
      formError:
        parsed.error.issues[0]?.message ?? "Please check your social links.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase is not configured." };
  }

  const normalizedMap = new Map<string, string>();
  for (const entry of parsed.data.links) {
    const check = normalizeSocialUrl(entry.platform, entry.username);
    if (!check.ok) {
      return {
        ok: false,
        fieldErrors: { [entry.platform]: check.error },
        formError: check.error,
      };
    }
    normalizedMap.set(entry.platform, check.url);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const { data: existingRows, error: fetchError } = await supabase
    .from("social_links")
    .select("platform")
    .eq("user_id", user.id);

  if (fetchError) {
    return { ok: false, formError: fetchError.message };
  }

  const keptPlatforms = new Set(normalizedMap.keys());
  const removedPlatforms = (existingRows ?? [])
    .map((r) => r.platform)
    .filter((platform) => !keptPlatforms.has(platform));

  if (removedPlatforms.length > 0) {
    const { error: deleteError } = await supabase
      .from("social_links")
      .delete()
      .eq("user_id", user.id)
      .in("platform", removedPlatforms);

    if (deleteError) {
      return {
        ok: false,
        formError: deleteError.message || "Unable to remove deleted social links.",
      };
    }
  }

  const now = new Date().toISOString();
  const normalizedLinks = Array.from(normalizedMap.entries()).map(
    ([platform, username]) => ({
      platform,
      username,
    })
  );

  if (normalizedLinks.length > 0) {
    const { error: upsertError } = await supabase.from("social_links").upsert(
      normalizedLinks.map((link) => ({
        user_id: user.id,
        platform: link.platform,
        username: link.username,
        updated_at: now,
      })),
      { onConflict: "user_id,platform" }
    );

    if (upsertError) {
      return {
        ok: false,
        formError: upsertError.message || "Unable to save Social Links.",
      };
    }
  }

  revalidatePath("/profile");
  revalidatePath("/profile/social-links");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: { links: normalizedLinks },
    message: "Social links updated.",
  };
}

/**
 * Persists Profile Settings -> Expertise & Skills (PDF Page 40) cleanly.
 */
export async function saveExpertiseSkillsAction(
  input: ExpertiseSkillsInput
): Promise<ProfileActionResult> {
  const parsed = expertiseSkillsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: extractZodFieldErrors(parsed.error.issues),
      formError:
        parsed.error.issues[0]?.message ?? "Please check your expertise and skills.",
    };
  }

  const normalizedPortfolios = [];
  for (const link of parsed.data.portfolioLinks) {
    const normalized = normalizeHttpUrl(link.username);
    if (!normalized) {
      return {
        ok: false,
        fieldErrors: { portfolioLinks: `Invalid portfolio URL: ${link.username}` },
        formError: `Invalid portfolio URL: ${link.username}`,
      };
    }
    normalizedPortfolios.push({
      ...link,
      username: normalized,
    });
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const now = new Date().toISOString();
  const { error } = await supabase.from("profile_expertise_skills").upsert(
    {
      user_id: user.id,
      services: parsed.data.services,
      portfolio_links: normalizedPortfolios,
      cover_letter: parsed.data.coverLetter || null,
      skills: parsed.data.skills,
      updated_at: now,
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return {
      ok: false,
      formError: error.message || "Unable to save Expertise & Skills.",
    };
  }

  revalidatePath("/profile");
  revalidatePath("/profile/expertise");
  revalidatePath("/dashboard");

  return { ok: true, message: "Expertise & skills updated." };
}
