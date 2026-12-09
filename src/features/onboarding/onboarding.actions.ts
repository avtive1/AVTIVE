"use client";

import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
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

/**
 * Validates and persists a LinkedIn profile URL into user metadata for onboarding.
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

    return {
      ok: true,
      redirectTo: "/onboarding/details",
      notice:
        "LinkedIn URL saved. Automated profile scraping is not connected yet, so please confirm your details below.",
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

    const coreWrites: PromiseLike<{ error: { message?: string } | null }>[] = [
      supabase.from("profiles").upsert(
        {
          id: user.id,
          name: resolvedFullName,
          title: data.title,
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

    if (data.email?.trim() || data.phone?.trim()) {
      coreWrites.push(
        supabase.from("contact_information").upsert(
          {
            user_id: user.id,
            email: data.email?.trim() || null,
            country_code: data.countryCode?.trim() || null,
            phone: data.phone?.trim() || null,
            updated_at: now,
          },
          { onConflict: "user_id" }
        )
      );
    }

    const hasExpertise =
      (data.skills && data.skills.length > 0) ||
      (data.services && data.services.length > 0) ||
      (data.portfolioLinks && data.portfolioLinks.length > 0);

    if (hasExpertise) {
      coreWrites.push(
        supabase.from("profile_expertise_skills").upsert(
          {
            user_id: user.id,
            skills: data.skills ?? [],
            services: data.services ?? [],
            portfolio_links: data.portfolioLinks ?? [],
            updated_at: now,
          },
          { onConflict: "user_id" }
        )
      );
    }

    if (data.socialLinks && data.socialLinks.length > 0) {
      coreWrites.push(
        supabase.from("social_links").upsert(
          data.socialLinks.map((link) => ({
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
            "Database tables have not been applied to this Supabase project yet (missing table / PGRST205). Apply supabase/migrations/202612090001_core_application_tables.sql first; your reviewed details remain intact here.",
        };
      }
      return { ok: false, formError: msg };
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
