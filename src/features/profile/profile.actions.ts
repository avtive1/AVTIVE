"use server";

import { revalidatePath } from "next/cache";
import { dispatchUserNotification } from "@/features/notifications/notifications.server";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { formatCityCountry } from "@/lib/location/location-utils";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { validateAndNormalizePhone } from "@/lib/validation/phone";
import type { Json } from "@/types/database.types";
import {
  normalizeCardVisibilityConfig,
  type CardVisibilityConfig,
} from "./visibility";
import {
  contactInfoSchema,
  expertiseSkillsSchema,
  normalizeHttpUrl,
  normalizePortfolioUrl,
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
  const rawSlug = (input.usernameSlug ?? "").trim();
  const normalizedSlug = rawSlug ? sanitizeSlugInput(rawSlug) : "";

  if (rawSlug && !normalizedSlug) {
    return {
      ok: false,
      fieldErrors: {
        usernameSlug:
          "Profile URL handle must use lowercase letters, numbers, or hyphens.",
      },
      formError:
        "Profile URL handle must use lowercase letters, numbers, or hyphens.",
    };
  }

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
  const cleanCity = (data.city ?? "").trim();
  const cleanCountry = (data.country ?? "").trim();
  const composedLocation =
    formatCityCountry(cleanCity, cleanCountry) || (data.location ?? "").trim();
  const fallbackSlug = `${sanitizeSlugInput(data.name).slice(0, 40) || "member"}-${user.id
    .replace(/-/g, "")
    .slice(0, 6)
    .toLowerCase()}`;
  const finalSlug = data.usernameSlug || fallbackSlug;
  const now = new Date().toISOString();

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (wsCtx.workspaceId) {
    if (
      !hasModulePermission({
        role: wsCtx.role,
        module: "digital_cards",
        action: "edit",
        moduleOverrides: wsCtx.modulePermissions,
      })
    ) {
      return {
        ok: false,
        formError:
          "You do not have permission to edit this workspace's digital card.",
      };
    }

    let { error: wsCardErr } = await supabase.from("workspace_cards").upsert(
      {
        workspace_id: wsCtx.workspaceId,
        name: data.name,
        title: data.title,
        organization: data.organization || null,
        city: cleanCity || null,
        country: cleanCountry || null,
        location: composedLocation || null,
        about: data.about || null,
        username_slug: finalSlug,
        is_public: data.isPublic,
        avatar_url: data.avatarUrl ?? null,
        cover_url: data.coverUrl ?? null,
        updated_at: now,
      },
      { onConflict: "workspace_id" }
    );

    if (wsCardErr && isMissingColumnError(wsCardErr.message ?? "")) {
      const wsFallback = await supabase.from("workspace_cards").upsert(
        {
          workspace_id: wsCtx.workspaceId,
          name: data.name,
          title: data.title,
          organization: data.organization || null,
          location: composedLocation || null,
          about: data.about || null,
          username_slug: finalSlug,
          is_public: data.isPublic,
          avatar_url: data.avatarUrl ?? null,
          cover_url: data.coverUrl ?? null,
          updated_at: now,
        },
        { onConflict: "workspace_id" }
      );
      wsCardErr = wsFallback.error;
    }

    if (wsCardErr) {
      if (wsCardErr.code === "23505" || wsCardErr.message?.includes("username_slug")) {
        return {
          ok: false,
          fieldErrors: {
            usernameSlug: "That public profile URL handle is already taken.",
          },
          formError: "That public profile URL handle is already taken.",
        };
      }
      return {
        ok: false,
        formError: wsCardErr.message || "Unable to save workspace card info.",
      };
    }

    revalidatePath("/profile");
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    revalidatePath(`/p/${finalSlug}`);

    return {
      ok: true,
      data: { usernameSlug: finalSlug },
      message: "Workspace card information updated.",
    };
  }

  const fullPayload = {
    id: user.id,
    name: data.name,
    title: data.title,
    organization: data.organization || null,
    city: cleanCity || null,
    country: cleanCountry || null,
    location: composedLocation || null,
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
  let usedLegacyFallback = false;

  if (error && isMissingColumnError(error.message ?? "")) {
    const locationOnlyRes = await supabase.from("profiles").upsert(
      {
        id: user.id,
        name: data.name,
        title: data.title,
        organization: data.organization || null,
        location: composedLocation || null,
        about: data.about || null,
        username_slug: finalSlug,
        is_public: data.isPublic,
        avatar_url: data.avatarUrl ?? null,
        cover_url: data.coverUrl ?? null,
        updated_at: now,
      },
      { onConflict: "id" }
    );
    error = locationOnlyRes.error;

    if (error && isMissingColumnError(error.message ?? "")) {
      usedLegacyFallback = true;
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

  // Keep company_profiles.company_name in sync when clearing/updating organization so stale onboarding values do not reappear
  try {
    const companyTable = supabase.from("company_profiles") as {
      update?: (values: Record<string, unknown>) => {
        eq: (col: string, val: string) => PromiseLike<unknown>;
      };
    };
    if (typeof companyTable.update === "function") {
      await companyTable
        .update({
          company_name: data.organization || "",
          title: data.title,
          updated_at: now,
        })
        .eq("user_id", user.id);
    }
  } catch {
    // Non-fatal if company_profiles row does not exist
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
    message: usedLegacyFallback
      ? "Core profile fields updated. Extended fields (handle, organization, location) require database schema updates."
      : "Profile information updated.",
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
  const normalizedPrimaryPhone = data.phone?.trim()
    ? validateAndNormalizePhone({
        countryCode: data.countryCode,
        phone: data.phone,
      })
    : null;
  const savedCountryCode =
    normalizedPrimaryPhone &&
    normalizedPrimaryPhone.valid &&
    !normalizedPrimaryPhone.empty
      ? normalizedPrimaryPhone.countryCode
      : data.countryCode || "+1";
  const savedPhone =
    normalizedPrimaryPhone &&
    normalizedPrimaryPhone.valid &&
    !normalizedPrimaryPhone.empty
      ? normalizedPrimaryPhone.nationalNumber
      : data.phone || null;
  const savedAdditionalPhones = data.additionalPhones.map((entry) => {
    const res = validateAndNormalizePhone({
      countryCode: entry.countryCode,
      phone: entry.value,
    });
    if (res.valid && !res.empty) {
      return {
        ...entry,
        countryCode: res.countryCode,
        value: res.nationalNumber,
      };
    }
    return entry;
  });
  const now = new Date().toISOString();

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (wsCtx.workspaceId) {
    if (
      !hasModulePermission({
        role: wsCtx.role,
        module: "digital_cards",
        action: "edit",
        moduleOverrides: wsCtx.modulePermissions,
      })
    ) {
      return {
        ok: false,
        formError:
          "You do not have permission to edit this workspace's contact information.",
      };
    }

    const { error: wsErr } = await supabase.from("workspace_cards").upsert(
      {
        workspace_id: wsCtx.workspaceId,
        contact_email: data.email,
        contact_country_code: savedCountryCode,
        contact_phone: savedPhone,
        contact_address: data.address || null,
        contact_website: normalizedWebsite || null,
        additional_emails: data.additionalEmails as unknown as Json,
        additional_phones: savedAdditionalPhones as unknown as Json,
        updated_at: now,
      },
      { onConflict: "workspace_id" }
    );

    if (wsErr) {
      return {
        ok: false,
        formError: wsErr.message || "Unable to save workspace contact details.",
      };
    }

    revalidatePath("/profile");
    revalidatePath("/profile/contact");
    revalidatePath("/dashboard");
    return { ok: true, message: "Workspace contact information updated." };
  }

  // Snapshot previous primary email/phone before updating so connected Avtive users
  // can be notified if primary contact details changed (PRO.07).
  let prevEmail = "";
  let prevPhone = "";
  try {
    const prevContactRes = await supabase
      .from("contact_information")
      .select("email, phone")
      .eq("user_id", user.id)
      .maybeSingle();
    prevEmail = (prevContactRes.data?.email ?? "").trim().toLowerCase();
    prevPhone = (prevContactRes.data?.phone ?? "").trim();
  } catch {
    // Non-fatal
  }

  let { error } = await supabase.from("contact_information").upsert(
    {
      user_id: user.id,
      email: data.email,
      country_code: savedCountryCode,
      phone: savedPhone,
      address: data.address || null,
      website: normalizedWebsite || null,
      additional_emails: data.additionalEmails,
      additional_phones: savedAdditionalPhones,
      updated_at: now,
    },
    { onConflict: "user_id" }
  );

  if (error && isMissingColumnError(error.message ?? "")) {
    const fallbackRes = await supabase.from("contact_information").upsert(
      {
        user_id: user.id,
        email: data.email,
        country_code: savedCountryCode,
        phone: savedPhone,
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

  // Keep company_profiles.website_url in sync so clearing website does not revert on reload
  try {
    const companyTable = supabase.from("company_profiles") as {
      update?: (values: Record<string, unknown>) => {
        eq: (col: string, val: string) => PromiseLike<unknown>;
      };
    };
    if (typeof companyTable.update === "function") {
      await companyTable
        .update({
          website_url: normalizedWebsite || null,
          updated_at: now,
        })
        .eq("user_id", user.id);
    }
  } catch {
    // Non-fatal if company_profiles row does not exist
  }

  // Notify connected Avtive users if primary email or phone changed without disrupting existing connections (PRO.07)
  const emailChanged =
    Boolean(prevEmail) && prevEmail !== data.email.trim().toLowerCase();
  const phoneChanged =
    Boolean(prevPhone) && prevPhone !== (data.phone ?? "").trim();
  if (emailChanged || phoneChanged) {
    try {
      const { data: profileRow } = await supabase
        .from("profiles")
        .select("name")
        .eq("id", user.id)
        .maybeSingle();
      const ownerDisplayName = profileRow?.name?.trim() || "A connection";
      const changedLabel =
        emailChanged && phoneChanged
          ? "email address and phone number"
          : emailChanged
            ? "email address"
            : "phone number";

      const { data: connectedRows } = await supabase
        .from("contacts")
        .select("matched_avtive_user_id")
        .eq("user_id", user.id)
        .is("workspace_id", null)
        .eq("is_disconnected", false)
        .not("matched_avtive_user_id", "is", null)
        .limit(50);

      const notified = new Set<string>();
      for (const row of connectedRows ?? []) {
        const targetId = row.matched_avtive_user_id;
        if (!targetId || targetId === user.id || notified.has(targetId)) continue;
        notified.add(targetId);
        await dispatchUserNotification({
          userId: targetId,
          category: "networking",
          type: "contact_info_updated",
          title: "Connection Updated Contact Info",
          body: `${ownerDisplayName} updated their ${changedLabel} on Avtive.`,
        });
      }
    } catch {
      // Non-fatal if contacts table is not yet migrated
    }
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

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (wsCtx.workspaceId) {
    if (
      !hasModulePermission({
        role: wsCtx.role,
        module: "digital_cards",
        action: "edit",
        moduleOverrides: wsCtx.modulePermissions,
      })
    ) {
      return {
        ok: false,
        formError:
          "You do not have permission to edit this workspace's social links.",
      };
    }

    const normalizedLinks = Array.from(normalizedMap.entries()).map(
      ([platform, username]) => ({ platform, username })
    );
    const { error: wsErr } = await supabase.from("workspace_cards").upsert(
      {
        workspace_id: wsCtx.workspaceId,
        social_links: normalizedLinks as unknown as Json,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id" }
    );

    if (wsErr) {
      return {
        ok: false,
        formError: wsErr.message || "Unable to save workspace social links.",
      };
    }

    revalidatePath("/profile");
    revalidatePath("/profile/social-links");
    revalidatePath("/dashboard");
    return {
      ok: true,
      data: { links: normalizedLinks },
      message: "Workspace social links updated.",
    };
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
): Promise<
  ProfileActionResult<{
    portfolioLinks: ExpertiseSkillsInput["portfolioLinks"];
  }>
> {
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
    const normalized = normalizePortfolioUrl(link.platform, link.username);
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
  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (wsCtx.workspaceId) {
    if (
      !hasModulePermission({
        role: wsCtx.role,
        module: "digital_cards",
        action: "edit",
        moduleOverrides: wsCtx.modulePermissions,
      })
    ) {
      return {
        ok: false,
        formError:
          "You do not have permission to edit this workspace's expertise and skills.",
      };
    }

    const { error: wsErr } = await supabase.from("workspace_cards").upsert(
      {
        workspace_id: wsCtx.workspaceId,
        services: parsed.data.services as unknown as Json,
        portfolio_links: normalizedPortfolios as unknown as Json,
        cover_letter: parsed.data.coverLetter || null,
        skills: parsed.data.skills as unknown as Json,
        updated_at: now,
      },
      { onConflict: "workspace_id" }
    );

    if (wsErr) {
      return {
        ok: false,
        formError: wsErr.message || "Unable to save workspace expertise & skills.",
      };
    }

    revalidatePath("/profile");
    revalidatePath("/profile/expertise");
    revalidatePath("/dashboard");
    return {
      ok: true,
      data: { portfolioLinks: normalizedPortfolios },
      message: "Workspace expertise & skills updated.",
    };
  }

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

  return {
    ok: true,
    data: { portfolioLinks: normalizedPortfolios },
    message: "Expertise & skills updated.",
  };
}

/**
 * Saves field visibility toggles, section visibility toggles, and section display order
 * for the active workspace's public digital card (PRO.03–PRO.05).
 */
export async function saveCardVisibilityAction(
  rawConfig: CardVisibilityConfig
): Promise<ProfileActionResult<{ visibilityConfig: CardVisibilityConfig }>> {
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

  const normalized = normalizeCardVisibilityConfig(rawConfig);
  const now = new Date().toISOString();
  const wsCtx = await resolveActiveWorkspaceContext(user.id);

  if (wsCtx.workspaceId) {
    if (
      !hasModulePermission({
        role: wsCtx.role,
        module: "digital_cards",
        action: "edit",
        moduleOverrides: wsCtx.modulePermissions,
      })
    ) {
      return {
        ok: false,
        formError:
          "You do not have permission to edit visibility settings for this workspace card.",
      };
    }

    const { data: wsCard, error: wsErr } = await supabase
      .from("workspace_cards")
      .upsert(
        {
          workspace_id: wsCtx.workspaceId,
          visibility_config: normalized as unknown as Json,
          updated_at: now,
        },
        { onConflict: "workspace_id" }
      )
      .select("username_slug")
      .maybeSingle();

    if (wsErr) {
      return {
        ok: false,
        formError: wsErr.message || "Unable to save workspace visibility settings.",
      };
    }

    revalidatePath("/profile");
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/nfc");
    if (wsCard?.username_slug) {
      revalidatePath(`/p/${wsCard.username_slug}`);
    }

    return {
      ok: true,
      data: { visibilityConfig: normalized },
      message: "Workspace card visibility and section order updated.",
    };
  }

  const { data: profileRow, error } = await supabase
    .from("profiles")
    .update({
      visibility_config: normalized as unknown as Json,
      updated_at: now,
    })
    .eq("id", user.id)
    .select("username_slug")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      formError: isMissingColumnError(error.message ?? "")
        ? "Public visibility controls require applying the latest V1 database migration."
        : error.message || "Unable to save card visibility settings.",
    };
  }

  revalidatePath("/profile");
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/nfc");
  if (profileRow?.username_slug) {
    revalidatePath(`/p/${profileRow.username_slug}`);
  }

  return {
    ok: true,
    data: { visibilityConfig: normalized },
    message: "Public card visibility and section order updated.",
  };
}
