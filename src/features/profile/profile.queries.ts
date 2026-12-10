import { requireAuthenticatedUser } from "@/features/auth/auth.queries";
import {
  normalizeSubscriptionTier,
  normalizeVCardTheme,
  type AdditionalEmailEntry,
  type AdditionalPhoneEntry,
  type SubscriptionTier,
} from "@/features/cards/cards.types";
import { calculateProfileCompletion } from "@/features/dashboard/dashboard.utils";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
} from "@/features/onboarding/onboarding.types";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSlugInput } from "./profile.schemas";
import type { UserProfileBundle } from "./profile.types";

function parseJsonStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function parseJsonSkills(raw: unknown): ExtractedSkillItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ExtractedSkillItem[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry === "string" && entry.trim()) {
      items.push({ id: `skill-${index + 1}`, name: entry.trim(), featured: index < 5 });
    } else if (typeof entry === "object" && entry !== null) {
      const rec = entry as Record<string, unknown>;
      const name = typeof rec.name === "string" ? rec.name.trim() : "";
      if (name) {
        items.push({
          id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `skill-${index + 1}`,
          name,
          featured: Boolean(rec.featured),
        });
      }
    }
  });
  return items;
}

function parseJsonPortfolioLinks(raw: unknown): ExtractedPortfolioLink[] {
  if (!Array.isArray(raw)) return [];
  const items: ExtractedPortfolioLink[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry !== "object" || entry === null) return;
    const rec = entry as Record<string, unknown>;
    const username = typeof rec.username === "string" ? rec.username.trim() : "";
    if (!username) return;
    items.push({
      id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `portfolio-${index + 1}`,
      platform: typeof rec.platform === "string" && rec.platform.trim() ? rec.platform.trim() : "website",
      username,
    });
  });
  return items;
}

function parseAdditionalEmails(raw: unknown): AdditionalEmailEntry[] {
  if (!Array.isArray(raw)) return [];
  const items: AdditionalEmailEntry[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry !== "object" || entry === null) return;
    const rec = entry as Record<string, unknown>;
    const value = typeof rec.value === "string" ? rec.value.trim() : "";
    if (!value) return;
    items.push({
      id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `email-${index + 1}`,
      label: typeof rec.label === "string" && rec.label.trim() ? rec.label.trim() : "Other",
      value,
    });
  });
  return items;
}

function parseAdditionalPhones(raw: unknown): AdditionalPhoneEntry[] {
  if (!Array.isArray(raw)) return [];
  const items: AdditionalPhoneEntry[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry !== "object" || entry === null) return;
    const rec = entry as Record<string, unknown>;
    const value = typeof rec.value === "string" ? rec.value.trim() : "";
    if (!value) return;
    items.push({
      id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `phone-${index + 1}`,
      label: typeof rec.label === "string" && rec.label.trim() ? rec.label.trim() : "Mobile",
      countryCode: typeof rec.countryCode === "string" && rec.countryCode.trim() ? rec.countryCode.trim() : "+1",
      value,
    });
  });
  return items;
}

function deriveFallbackSlug(name: string, userId: string): string {
  const base = sanitizeSlugInput(name) || "member";
  const shortId = userId.replace(/-/g, "").slice(0, 6).toLowerCase();
  return `${base.slice(0, 40)}-${shortId}`;
}

/**
 * Loads the complete authenticated individual profile, card preview state,
 * settings, and server-managed subscription entitlement.
 */
export async function getFullUserProfile(): Promise<UserProfileBundle> {
  const user = await requireAuthenticatedUser();
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const accountType = meta.account_type === "team" ? "team" : "self";
  const authEmail = user.email ?? "";

  let name =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    authEmail.split("@")[0] ||
    "User";
  let title = typeof meta.title === "string" ? meta.title.trim() : "";
  let organization =
    typeof meta.organization === "string" ? meta.organization.trim() : "";
  let location = "";
  let about = "";
  let avatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url.trim()
      ? meta.avatar_url.trim()
      : null;
  let coverUrl: string | null = null;
  let usernameSlug = deriveFallbackSlug(name, user.id);
  let isPublic = true;

  let contactEmail = authEmail;
  let countryCode = "+1";
  let phone = "";
  let address = "";
  let website = "";
  let additionalEmails: AdditionalEmailEntry[] = [];
  let additionalPhones: AdditionalPhoneEntry[] = [];

  let socialLinks: ExtractedSocialLink[] = [];
  let services: string[] = [];
  let skills: ExtractedSkillItem[] = [];
  let portfolioLinks: ExtractedPortfolioLink[] = [];
  let coverLetter = "";

  let language = "en-US";
  let subscriptionTheme: SubscriptionTier = "basic";
  let vcardTheme = normalizeVCardTheme("basic");
  let pendingConnectionReminderEnabled = true;
  let pendingConnectionReminderDelayMinutes = 30;
  let entitledTier: SubscriptionTier = "basic";

  let profileExtensionsReady = true;
  let entitlementsReady = true;

  if (isPublicSupabaseConfigured()) {
    const supabase = await createClient();

    const [
      extProfileRes,
      extContactRes,
      linksRes,
      expertiseRes,
      extSettingsRes,
      entitlementRes,
      companyRes,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "name, title, about, avatar_url, cover_url, username_slug, is_public, organization, location"
        )
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("contact_information")
        .select(
          "email, country_code, phone, address, website, additional_emails, additional_phones"
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("social_links")
        .select("platform, username")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("profile_expertise_skills")
        .select("services, portfolio_links, cover_letter, skills")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("user_settings")
        .select(
          "language, subscription_theme, vcard_theme, pending_connection_reminder_enabled, pending_connection_reminder_delay_minutes"
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("user_entitlements")
        .select("tier")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("company_profiles")
        .select("company_name, title, website_url")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    // Fallback gracefully to Stage 1 columns if Stage 2 SQL migrations are not yet applied remotely
    if (extProfileRes.error) {
      profileExtensionsReady = false;
      const baseProfileRes = await supabase
        .from("profiles")
        .select("name, title, about, avatar_url, cover_url")
        .eq("id", user.id)
        .maybeSingle();
      if (baseProfileRes.data) {
        if (baseProfileRes.data.name?.trim()) name = baseProfileRes.data.name.trim();
        if (baseProfileRes.data.title?.trim()) title = baseProfileRes.data.title.trim();
        if (baseProfileRes.data.about?.trim()) about = baseProfileRes.data.about.trim();
        if (baseProfileRes.data.avatar_url?.trim()) avatarUrl = baseProfileRes.data.avatar_url.trim();
        if (baseProfileRes.data.cover_url?.trim()) coverUrl = baseProfileRes.data.cover_url.trim();
      }
    } else if (extProfileRes.data) {
      if (extProfileRes.data.name?.trim()) name = extProfileRes.data.name.trim();
      if (extProfileRes.data.title?.trim()) title = extProfileRes.data.title.trim();
      if (extProfileRes.data.about?.trim()) about = extProfileRes.data.about.trim();
      if (extProfileRes.data.avatar_url?.trim()) avatarUrl = extProfileRes.data.avatar_url.trim();
      if (extProfileRes.data.cover_url?.trim()) coverUrl = extProfileRes.data.cover_url.trim();
      if (extProfileRes.data.username_slug?.trim()) usernameSlug = extProfileRes.data.username_slug.trim();
      if (typeof extProfileRes.data.is_public === "boolean") isPublic = extProfileRes.data.is_public;
      if (extProfileRes.data.organization?.trim()) organization = extProfileRes.data.organization.trim();
      if (extProfileRes.data.location?.trim()) location = extProfileRes.data.location.trim();
    }

    if (companyRes.data) {
      if (!organization && companyRes.data.company_name?.trim()) {
        organization = companyRes.data.company_name.trim();
      }
      if (!title && companyRes.data.title?.trim()) {
        title = companyRes.data.title.trim();
      }
      if (!website && companyRes.data.website_url?.trim()) {
        website = companyRes.data.website_url.trim();
      }
    }

    if (extContactRes.error) {
      profileExtensionsReady = false;
      const baseContactRes = await supabase
        .from("contact_information")
        .select("email, country_code, phone, address")
        .eq("user_id", user.id)
        .maybeSingle();
      if (baseContactRes.data) {
        if (baseContactRes.data.email?.trim()) contactEmail = baseContactRes.data.email.trim();
        if (baseContactRes.data.country_code?.trim()) countryCode = baseContactRes.data.country_code.trim();
        if (baseContactRes.data.phone?.trim()) phone = baseContactRes.data.phone.trim();
        if (baseContactRes.data.address?.trim()) address = baseContactRes.data.address.trim();
      }
    } else if (extContactRes.data) {
      if (extContactRes.data.email?.trim()) contactEmail = extContactRes.data.email.trim();
      if (extContactRes.data.country_code?.trim()) countryCode = extContactRes.data.country_code.trim();
      if (extContactRes.data.phone?.trim()) phone = extContactRes.data.phone.trim();
      if (extContactRes.data.address?.trim()) address = extContactRes.data.address.trim();
      if (extContactRes.data.website?.trim()) website = extContactRes.data.website.trim();
      additionalEmails = parseAdditionalEmails(extContactRes.data.additional_emails);
      additionalPhones = parseAdditionalPhones(extContactRes.data.additional_phones);
    }

    if (linksRes.data) {
      socialLinks = linksRes.data
        .filter((row) => row.platform && row.username)
        .map((row) => ({ platform: row.platform, username: row.username }));
    }

    if (expertiseRes.data) {
      services = parseJsonStringArray(expertiseRes.data.services);
      skills = parseJsonSkills(expertiseRes.data.skills);
      portfolioLinks = parseJsonPortfolioLinks(expertiseRes.data.portfolio_links);
      if (expertiseRes.data.cover_letter?.trim()) {
        coverLetter = expertiseRes.data.cover_letter.trim();
      }
    }

    if (extSettingsRes.error) {
      const baseSettingsRes = await supabase
        .from("user_settings")
        .select("language, subscription_theme, vcard_theme")
        .eq("user_id", user.id)
        .maybeSingle();
      if (baseSettingsRes.data) {
        if (baseSettingsRes.data.language?.trim()) language = baseSettingsRes.data.language.trim();
        subscriptionTheme = normalizeSubscriptionTier(baseSettingsRes.data.subscription_theme);
        vcardTheme = normalizeVCardTheme(baseSettingsRes.data.vcard_theme);
      }
    } else if (extSettingsRes.data) {
      if (extSettingsRes.data.language?.trim()) language = extSettingsRes.data.language.trim();
      subscriptionTheme = normalizeSubscriptionTier(extSettingsRes.data.subscription_theme);
      vcardTheme = normalizeVCardTheme(extSettingsRes.data.vcard_theme);
      pendingConnectionReminderEnabled = extSettingsRes.data.pending_connection_reminder_enabled;
      pendingConnectionReminderDelayMinutes =
        extSettingsRes.data.pending_connection_reminder_delay_minutes;
    }

    if (entitlementRes.error) {
      entitlementsReady = false;
      entitledTier = "basic";
    } else if (entitlementRes.data?.tier) {
      entitledTier = normalizeSubscriptionTier(entitlementRes.data.tier);
    }
  }

  // Ensure slug is always populated even before DB backfill
  if (!usernameSlug) {
    usernameSlug = deriveFallbackSlug(name, user.id);
  }

  const firstName = name.split(/\s+/)[0] || "User";
  const initial = firstName.charAt(0).toUpperCase() || "A";
  const workspaceName = `${firstName}'s Workspace`;

  const profileCompletionPercent = calculateProfileCompletion({
    fullName: name,
    title,
    organization,
    about,
    avatarUrl,
    linksCount: socialLinks.length,
    contactConfigured: Boolean(contactEmail && (phone || address)),
    skillsCount: skills.length + services.length,
  });

  return {
    userId: user.id,
    authEmail,
    accountType,
    firstName,
    initial,
    workspaceName,
    card: {
      usernameSlug,
      isPublic,
      name,
      title,
      organization,
      location,
      about,
      avatarUrl,
      coverUrl,
      vcardTheme,
      contact: {
        email: contactEmail,
        countryCode,
        phone,
        address,
        website,
        additionalEmails,
        additionalPhones,
      },
      socialLinks,
      expertise: {
        services,
        skills,
        portfolioLinks,
        coverLetter,
      },
    },
    settings: {
      language,
      subscriptionTheme,
      vcardTheme,
      pendingConnectionReminderEnabled,
      pendingConnectionReminderDelayMinutes,
    },
    entitledTier,
    profileCompletionPercent,
    onboardingCompleted:
      Boolean(meta.onboarding_completed) || Boolean(name && title),
    schemaReady: {
      profileExtensions: profileExtensionsReady,
      entitlements: entitlementsReady,
    },
  };
}
