"use client";

import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { linkedinUrlSchema, workDetailsSchema } from "./onboarding.schemas";
import type { OnboardingActionResult } from "./onboarding.types";

const UNCONFIGURED_MESSAGE =
  "Authentication service is not configured yet. Configure Supabase environment variables to save onboarding details.";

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
 * Validates and saves title + organization to Supabase profile tables and user metadata.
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
        formError: "Please sign in again to save your work details.",
      };
    }

    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const fullName =
      (typeof meta.full_name === "string" && meta.full_name.trim()) ||
      user.email?.split("@")[0] ||
      "Avtive User";
    const now = new Date().toISOString();

    const [profileResult, companyResult] = await Promise.all([
      supabase.from("profiles").upsert(
        {
          id: user.id,
          name: fullName,
          title: parsed.data.title,
          updated_at: now,
        },
        { onConflict: "id" }
      ),
      supabase.from("company_profiles").upsert(
        {
          user_id: user.id,
          company_name: parsed.data.organization,
          title: parsed.data.title,
          updated_at: now,
        },
        { onConflict: "user_id" }
      ),
    ]);

    if (profileResult.error || companyResult.error) {
      const dbMessage =
        profileResult.error?.message ||
        companyResult.error?.message ||
        "Unable to save your work details to the database.";
      return { ok: false, formError: dbMessage };
    }

    const { error: authError } = await supabase.auth.updateUser({
      data: {
        title: parsed.data.title,
        organization: parsed.data.organization,
        onboarding_completed: true,
      },
    });

    if (authError) {
      return {
        ok: false,
        formError:
          authError.message || "Work details were saved, but session update failed.",
      };
    }

    return {
      ok: true,
      redirectTo: "/dashboard",
    };
  } catch {
    return {
      ok: false,
      formError: "Unable to save your work details right now.",
    };
  }
}
