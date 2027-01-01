"use client";

import {
  isVCardThemeAllowed,
  normalizeVCardTheme,
  type VCardThemeId,
} from "@/features/cards/cards.types";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { validateAndNormalizePhone } from "@/lib/validation/phone";
import { parseLocationParts } from "@/lib/location/location-utils";
import {
  linkedinUrlSchema,
  reviewedOnboardingSchema,
  type ReviewedOnboardingInput,
  workDetailsSchema,
} from "./onboarding.schemas";
import type { OnboardingActionResult } from "./onboarding.types";

const UNCONFIGURED_MESSAGE =
  "Authentication service is not configured yet. Configure Supabase environment variables to save onboarding details.";

function isMissingTableError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("pgrst205") ||
    lower.includes("could not find the table") ||
    lower.includes("does not exist") ||
    lower.includes("42p01")
  );
}

function deriveInitialPublicSlug(fullName: string, userId: string): string {
  const base = fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = userId.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 6) || "member";
  return `${base || "avtive-user"}-${suffix}`;
}

/**
 * Saves an optional onboarding profile picture URL to `profiles.avatar_url` and auth user metadata.
 */
export async function saveOnboardingAvatar(
  avatarUrl: string | null
): Promise<OnboardingActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_MESSAGE };
  }

  const trimmed = avatarUrl?.trim() || null;
  if (trimmed && !/^https?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      formError: "Invalid profile picture URL.",
    };
  }

  try {
    const supabase = createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        ok: false,
        formError: "Your session has expired. Please sign in again.",
      };
    }

    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const resolvedFullName =
      (typeof meta.full_name === "string" && meta.full_name.trim()) ||
      user.email?.split("@")[0] ||
      "Avtive User";
    const now = new Date().toISOString();

    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        name: resolvedFullName,
        avatar_url: trimmed,
        updated_at: now,
      },
      { onConflict: "id" }
    );

    if (profileError && !isMissingTableError(profileError.message || "")) {
      return {
        ok: false,
        formError: profileError.message || "Unable to save profile picture.",
      };
    }

    const { error: authError } = await supabase.auth.updateUser({
      data: {
        avatar_url: trimmed,
      },
    });

    if (authError) {
      return {
        ok: false,
        formError:
          authError.message || "Unable to save profile picture to your account.",
      };
    }

    return {
      ok: true,
      redirectTo: "/onboarding/welcome",
    };
  } catch {
    return {
      ok: false,
      formError: "Unable to save your profile picture right now.",
    };
  }
}

/**
 * Validates and persists a LinkedIn profile URL into user metadata and `social_links`.
 */
export async function saveLinkedInUrl(
  rawUrl: string
): Promise<OnboardingActionResult> {
  const parsed = linkedinUrlSchema.safeParse(rawUrl);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: {
        linkedinUrl:
          parsed.error.issues[0]?.message ?? "Please enter a valid LinkedIn URL.",
      },
      formError:
        parsed.error.issues[0]?.message ?? "Please enter a valid LinkedIn URL.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_MESSAGE };
  }

  try {
    const supabase = createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        ok: false,
        formError: "Please sign in again to save your LinkedIn URL.",
      };
    }

    const { error } = await supabase.auth.updateUser({
      data: {
        linkedin_url: parsed.data,
      },
    });

    if (error) {
      return {
        ok: false,
        formError: error.message || "Unable to save LinkedIn URL.",
      };
    }

    // Best-effort persist into public.social_links so LinkedIn appears on Profile & Card immediately
    try {
      await supabase.from("social_links").upsert(
        {
          user_id: user.id,
          platform: "linkedin",
          username: parsed.data,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,platform" }
      );
    } catch {
      // Metadata fallback will still merge it during final onboarding save
    }

    return {
      ok: true,
      redirectTo: "/onboarding/style?source=linkedin",
      notice:
        "LinkedIn URL saved. Automated profile scraping is not connected yet, so please pick your card style and confirm your details next.",
    };
  } catch {
    return {
      ok: false,
      formError: "Unable to save LinkedIn URL right now.",
    };
  }
}

/**
 * Saves confirmed onboarding work details and any user-reviewed extracted resume fields
 * strictly to verified database tables without inventing columns.
 */
export async function saveReviewedOnboardingDetails(
  input: ReviewedOnboardingInput
): Promise<OnboardingActionResult> {
  const parsed = reviewedOnboardingSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      fieldErrors,
      formError:
        parsed.error.issues[0]?.message ?? "Please complete required fields.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_MESSAGE };
  }

  try {
    const supabase = createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        ok: false,
        formError: "Your session has expired. Please sign in again to save.",
      };
    }

    const data = parsed.data;
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const resolvedFullName =
      data.fullName?.trim() ||
      (typeof meta.full_name === "string" && meta.full_name.trim()) ||
      user.email?.split("@")[0] ||
      "Avtive User";
    const now = new Date().toISOString();
    let hasCustomSlug = false;
    try {
      const profilesTable = supabase.from("profiles") as unknown as {
        select?: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{
              data?: { username_slug?: string | null } | null;
            }>;
          };
        };
      };
      if (typeof profilesTable.select === "function") {
        const { data: existingProfileSlug } = await profilesTable
          .select("username_slug")
          .eq("id", user.id)
          .maybeSingle();
        hasCustomSlug = Boolean(
          typeof existingProfileSlug?.username_slug === "string" &&
            existingProfileSlug.username_slug.trim()
        );
      }
    } catch {
      hasCustomSlug = false;
    }
    const shouldAssignInitialSlug = !meta.onboarding_completed && !hasCustomSlug;
    const initialSlug = shouldAssignInitialSlug
      ? deriveInitialPublicSlug(resolvedFullName, user.id)
      : undefined;

    const mergedSocialLinks = [...(data.socialLinks ?? [])];
    const metaLinkedIn =
      typeof meta.linkedin_url === "string" && meta.linkedin_url.trim()
        ? meta.linkedin_url.trim()
        : "";
    if (
      metaLinkedIn &&
      !mergedSocialLinks.some((s) => s.platform.toLowerCase() === "linkedin")
    ) {
      const checkedLi = linkedinUrlSchema.safeParse(metaLinkedIn);
      if (checkedLi.success) {
        mergedSocialLinks.push({
          platform: "linkedin",
          username: checkedLi.data,
        });
      }
    }

    const locationParts = parseLocationParts(data.location);

    const coreWrites: PromiseLike<{ error: { message?: string } | null }>[] = [
      supabase.from("profiles").upsert(
        {
          id: user.id,
          name: resolvedFullName,
          title: data.title,
          organization: data.organization,
          ...(initialSlug ? { username_slug: initialSlug } : {}),
          ...(locationParts.location
            ? {
                location: locationParts.location,
                ...(locationParts.city ? { city: locationParts.city } : {}),
                ...(locationParts.country ? { country: locationParts.country } : {}),
              }
            : {}),
          ...(data.about?.trim() ? { about: data.about.trim() } : {}),
          updated_at: now,
        },
        { onConflict: "id" }
      ),
      supabase.from("company_profiles").upsert(
        {
          user_id: user.id,
          company_name: data.organization,
          title: data.title,
          ...(data.websiteUrl?.trim()
            ? { website_url: data.websiteUrl.trim() }
            : {}),
          updated_at: now,
        },
        { onConflict: "user_id" }
      ),
    ];

    if (data.email?.trim() || data.phone?.trim() || data.websiteUrl?.trim()) {
      const normalizedPhone = data.phone?.trim()
        ? validateAndNormalizePhone({
            countryCode: data.countryCode,
            phone: data.phone,
          })
        : null;
      const savedCountryCode =
        normalizedPhone && normalizedPhone.valid && !normalizedPhone.empty
          ? normalizedPhone.countryCode
          : data.countryCode?.trim() || null;
      const savedPhone =
        normalizedPhone && normalizedPhone.valid && !normalizedPhone.empty
          ? normalizedPhone.nationalNumber
          : data.phone?.trim() || null;

      coreWrites.push(
        supabase.from("contact_information").upsert(
          {
            user_id: user.id,
            email: data.email?.trim() || null,
            country_code: savedCountryCode,
            phone: savedPhone,
            ...(data.websiteUrl?.trim()
              ? { website: data.websiteUrl.trim() }
              : {}),
            updated_at: now,
          },
          { onConflict: "user_id" }
        )
      );
    }

    const dedupedSkills = (() => {
      const seen = new Set<string>();
      const out: NonNullable<typeof data.skills> = [];
      for (const skill of data.skills ?? []) {
        const key = skill.name.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push({ ...skill, name: skill.name.trim() });
      }
      return out;
    })();

    const hasExpertise =
      dedupedSkills.length > 0 ||
      (data.services && data.services.length > 0) ||
      (data.portfolioLinks && data.portfolioLinks.length > 0);

    if (hasExpertise) {
      coreWrites.push(
        supabase.from("profile_expertise_skills").upsert(
          {
            user_id: user.id,
            skills: dedupedSkills,
            services: data.services ?? [],
            portfolio_links: data.portfolioLinks ?? [],
            updated_at: now,
          },
          { onConflict: "user_id" }
        )
      );
    }

    if (mergedSocialLinks.length > 0) {
      coreWrites.push(
        supabase.from("social_links").upsert(
          mergedSocialLinks.map((link) => ({
            user_id: user.id,
            platform: link.platform,
            username: link.username,
            updated_at: now,
          })),
          { onConflict: "user_id,platform" }
        )
      );
    }

    const results = await Promise.all(coreWrites);
    const failedWrite = results.find((res) => res.error);
    if (failedWrite?.error) {
      const msg = failedWrite.error.message || "Database write failed.";
      if (isMissingTableError(msg)) {
        return {
          ok: false,
          formError:
            "We couldn't save your profile right now because the profile service is not ready. Your details remain intact here — please try again shortly or contact support.",
        };
      }
      return {
        ok: false,
        formError: "We couldn't save your profile details. Please review your entries and try again.",
      };
    }

    const { error: authError } = await supabase.auth.updateUser({
      data: {
        full_name: resolvedFullName,
        title: data.title,
        organization: data.organization,
        onboarding_completed: true,
      },
    });

    if (authError) {
      return {
        ok: false,
        formError:
          authError.message ||
          "Profile rows were saved, but updating session metadata failed.",
      };
    }

    // Best-effort guarantee Personal Workspace + Owner membership & clear temporary DB draft
    try {
      const rpcClient = supabase as unknown as {
        rpc?: (fn: string, args: Record<string, unknown>) => PromiseLike<unknown>;
      };
      if (typeof rpcClient.rpc === "function") {
        await rpcClient.rpc("ensure_personal_workspace", {
          p_default_name: resolvedFullName,
        });
      }
    } catch {
      // Non-fatal before Migration #17 is applied
    }

    try {
      const draftTable = supabase.from("onboarding_resume_drafts") as unknown as {
        delete?: () => { eq: (col: string, val: string) => PromiseLike<unknown> };
      };
      if (typeof draftTable.delete === "function") {
        await draftTable.delete().eq("user_id", user.id);
      }
    } catch {
      // Ignore draft cleanup errors
    }

    return {
      ok: true,
      redirectTo: "/dashboard",
    };
  } catch {
    return {
      ok: false,
      formError: "Unable to save your onboarding details right now.",
    };
  }
}

/**
 * Saves Step 3 work details (`Title` and `Organization`) cleanly.
 */
export async function saveWorkDetails(input: {
  title: string;
  organization: string;
}): Promise<OnboardingActionResult> {
  const parsed = workDetailsSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      fieldErrors,
      formError:
        parsed.error.issues[0]?.message ?? "Please complete required fields.",
    };
  }

  return saveReviewedOnboardingDetails(parsed.data);
}

/**
 * Step 2 ("Pick Your Style"): persists the selected V1 card theme to `user_settings`
 * (and best-effort onboarding draft) with all 4 V1 themes unlocked during Free Beta.
 */
export async function saveOnboardingStyle(
  rawTheme: VCardThemeId
): Promise<OnboardingActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_MESSAGE };
  }

  const normalizedTheme = normalizeVCardTheme(rawTheme);
  if (!isVCardThemeAllowed(normalizedTheme, "platinum")) {
    return {
      ok: false,
      formError: "Please select a supported Avtive card theme.",
    };
  }

  try {
    const supabase = createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        ok: false,
        formError: "Your session has expired. Please sign in again.",
      };
    }

    const now = new Date().toISOString();
    const { error: settingsError } = await supabase.from("user_settings").upsert(
      {
        user_id: user.id,
        vcard_theme: normalizedTheme,
        updated_at: now,
      },
      { onConflict: "user_id" }
    );

    if (settingsError && !isMissingTableError(settingsError.message || "")) {
      return {
        ok: false,
        formError:
          "We couldn't save your selected card style right now. Please try again.",
      };
    }

    try {
      await fetch("/api/onboarding/draft", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedTheme: normalizedTheme }),
      });
    } catch {
      // Best-effort draft sync
    }

    return {
      ok: true,
      redirectTo: "/onboarding/details",
    };
  } catch {
    return {
      ok: false,
      formError: "Unable to save your card style right now.",
    };
  }
}

/**
 * Step 4 ("Get Your Digital Card"): saves any final theme selection, guarantees the
 * user's Personal Workspace + Owner membership, and marks account onboarding complete.
 */
export async function completeOnboardingCard(input?: {
  vcardTheme?: VCardThemeId;
}): Promise<OnboardingActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_MESSAGE };
  }

  try {
    const supabase = createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        ok: false,
        formError: "Your session has expired. Please sign in again.",
      };
    }

    const now = new Date().toISOString();
    if (input?.vcardTheme) {
      const normalizedTheme = normalizeVCardTheme(input.vcardTheme);
      const { error: settingsError } = await supabase.from("user_settings").upsert(
        {
          user_id: user.id,
          vcard_theme: normalizedTheme,
          updated_at: now,
        },
        { onConflict: "user_id" }
      );
      if (settingsError && !isMissingTableError(settingsError.message || "")) {
        return {
          ok: false,
          formError:
            "We couldn't save your card theme right now. Please try again.",
        };
      }
    }

    try {
      const rpcClient = supabase as unknown as {
        rpc?: (fn: string, args: Record<string, unknown>) => PromiseLike<unknown>;
      };
      if (typeof rpcClient.rpc === "function") {
        await rpcClient.rpc("ensure_personal_workspace", {
          p_default_name:
            typeof user.user_metadata?.full_name === "string"
              ? user.user_metadata.full_name
              : null,
        });
      }
    } catch {
      // Graceful fallback before Migration #17
    }

    const { error: authError } = await supabase.auth.updateUser({
      data: {
        onboarding_completed: true,
      },
    });

    if (authError) {
      return {
        ok: false,
        formError:
          authError.message ||
          "Your card was saved, but finalizing onboarding status failed.",
      };
    }

    return {
      ok: true,
      redirectTo: "/dashboard",
    };
  } catch {
    return {
      ok: false,
      formError: "Unable to finish digital card setup right now.",
    };
  }
}
