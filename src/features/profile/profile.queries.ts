import { cache } from "react";
import { requireAuthenticatedUser } from "@/features/auth/auth.queries";
import { normalizeLanguageCode } from "@/features/cards/cards.schemas";
import {
  normalizeSubscriptionTier,
  normalizeVCardTheme,
  V1_FREE_BETA_ENABLED,
  type AdditionalEmailEntry,
  type AdditionalPhoneEntry,
  type PublicRecommendationItem,
  type SubscriptionTier,
} from "@/features/cards/cards.types";
import {
  DEFAULT_CARD_VISIBILITY,
  normalizeCardVisibilityConfig,
  type CardVisibilityConfig,
} from "./visibility";
import {
  calculateProfileCompletion,
  getNextIncompleteProfileTarget,
  getProfileSetupChecklist,
} from "@/features/dashboard/dashboard.utils";
import type { NotificationRecord } from "@/features/dashboard/integrations.types";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
} from "@/features/onboarding/onboarding.types";
import { getUserWorkspacesState } from "@/features/workspaces/workspaces.queries";
import { formatCityCountry } from "@/lib/location/location-utils";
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
 * Deduplicated per server request via React `cache()`.
 */
export const getFullUserProfile = cache(async function getFullUserProfile(): Promise<UserProfileBundle> {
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
  let city = "";
  let country = "";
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
  let notifications: NotificationRecord[] = [];
  let visibilityConfig: CardVisibilityConfig = DEFAULT_CARD_VISIBILITY;
  let isVerified = false;
  let recommendations: PublicRecommendationItem[] = [];
  let isPlatformAdmin = false;

  // Track strictly persisted personal DB fields so completion never inflates from auth-email fallbacks
  let persistedPersonalName = "";
  let persistedPersonalTitle = "";
  let persistedPersonalOrg = "";
  let persistedPersonalAbout = "";
  let persistedPersonalAvatar: string | null = null;
  let persistedPersonalContactEmail = "";
  let persistedPersonalPhone = "";
  let persistedPersonalAddress = "";
  let persistedPersonalSlug = "";

  const initialFirstName =
    (typeof meta.full_name === "string" && meta.full_name.trim())
      ? meta.full_name.trim().split(/\s+/)[0]
      : (authEmail.split("@")[0] || "User").split(/\s+/)[0] || "User";
  const initialDefaultWorkspaceName = `${initialFirstName}'s Workspace`;

  const workspacesPromise = getUserWorkspacesState(
    user.id,
    initialDefaultWorkspaceName
  );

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
      notificationsRes,
      verificationRes,
      adminRes,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "name, title, about, avatar_url, cover_url, username_slug, is_public, organization, city, country, location, visibility_config"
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
      supabase
        .from("notifications")
        .select("id, type, title, body, connection_id, read_at, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("identity_verifications")
        .select("id")
        .eq("user_id", user.id)
        .eq("status", "approved")
        .limit(1)
        .maybeSingle(),
      supabase
        .from("platform_admins")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (!verificationRes.error && verificationRes.data?.id) {
      isVerified = true;
    }
    if (!adminRes.error && adminRes.data?.user_id) {
      isPlatformAdmin = true;
    }

    // Fallback gracefully to earlier columns if newest migrations are not yet applied remotely
    if (extProfileRes.error) {
      const stage2ProfileRes = await supabase
        .from("profiles")
        .select(
          "name, title, about, avatar_url, cover_url, username_slug, is_public, organization, location, visibility_config"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (!stage2ProfileRes.error && stage2ProfileRes.data) {
        if (stage2ProfileRes.data.name?.trim()) {
          name = stage2ProfileRes.data.name.trim();
          persistedPersonalName = name;
        }
        if (stage2ProfileRes.data.title?.trim()) {
          title = stage2ProfileRes.data.title.trim();
          persistedPersonalTitle = title;
        }
        if (stage2ProfileRes.data.about?.trim()) {
          about = stage2ProfileRes.data.about.trim();
          persistedPersonalAbout = about;
        }
        if (stage2ProfileRes.data.avatar_url?.trim()) {
          avatarUrl = stage2ProfileRes.data.avatar_url.trim();
          persistedPersonalAvatar = avatarUrl;
        }
        if (stage2ProfileRes.data.cover_url?.trim()) coverUrl = stage2ProfileRes.data.cover_url.trim();
        if (stage2ProfileRes.data.username_slug?.trim()) {
          usernameSlug = stage2ProfileRes.data.username_slug.trim();
          persistedPersonalSlug = usernameSlug;
        }
        if (typeof stage2ProfileRes.data.is_public === "boolean") isPublic = stage2ProfileRes.data.is_public;
        if (stage2ProfileRes.data.organization?.trim()) {
          organization = stage2ProfileRes.data.organization.trim();
          persistedPersonalOrg = organization;
        }
        if (stage2ProfileRes.data.location?.trim()) location = stage2ProfileRes.data.location.trim();
        visibilityConfig = normalizeCardVisibilityConfig(
          stage2ProfileRes.data.visibility_config
        );
      } else {
        profileExtensionsReady = false;
        const baseProfileRes = await supabase
          .from("profiles")
          .select("name, title, about, avatar_url, cover_url")
          .eq("id", user.id)
          .maybeSingle();
        if (baseProfileRes.data) {
          if (baseProfileRes.data.name?.trim()) {
            name = baseProfileRes.data.name.trim();
            persistedPersonalName = name;
          }
          if (baseProfileRes.data.title?.trim()) {
            title = baseProfileRes.data.title.trim();
            persistedPersonalTitle = title;
          }
          if (baseProfileRes.data.about?.trim()) {
            about = baseProfileRes.data.about.trim();
            persistedPersonalAbout = about;
          }
          if (baseProfileRes.data.avatar_url?.trim()) {
            avatarUrl = baseProfileRes.data.avatar_url.trim();
            persistedPersonalAvatar = avatarUrl;
          }
          if (baseProfileRes.data.cover_url?.trim()) coverUrl = baseProfileRes.data.cover_url.trim();
        }
      }
    } else if (extProfileRes.data) {
      if (extProfileRes.data.name?.trim()) {
        name = extProfileRes.data.name.trim();
        persistedPersonalName = name;
      }
      if (extProfileRes.data.title?.trim()) {
        title = extProfileRes.data.title.trim();
        persistedPersonalTitle = title;
      }
      if (extProfileRes.data.about?.trim()) {
        about = extProfileRes.data.about.trim();
        persistedPersonalAbout = about;
      }
      if (extProfileRes.data.avatar_url?.trim()) {
        avatarUrl = extProfileRes.data.avatar_url.trim();
        persistedPersonalAvatar = avatarUrl;
      }
      if (extProfileRes.data.cover_url?.trim()) coverUrl = extProfileRes.data.cover_url.trim();
      if (extProfileRes.data.username_slug?.trim()) {
        usernameSlug = extProfileRes.data.username_slug.trim();
        persistedPersonalSlug = usernameSlug;
      }
      if (typeof extProfileRes.data.is_public === "boolean") isPublic = extProfileRes.data.is_public;
      if (extProfileRes.data.organization?.trim()) {
        organization = extProfileRes.data.organization.trim();
        persistedPersonalOrg = organization;
      }
      if (extProfileRes.data.city?.trim()) city = extProfileRes.data.city.trim();
      if (extProfileRes.data.country?.trim()) country = extProfileRes.data.country.trim();
      if (extProfileRes.data.location?.trim()) location = extProfileRes.data.location.trim();
      location = formatCityCountry(city, country, location);
      visibilityConfig = normalizeCardVisibilityConfig(
        extProfileRes.data.visibility_config
      );
    }

    if (companyRes.data) {
      if (!organization && companyRes.data.company_name?.trim()) {
        organization = companyRes.data.company_name.trim();
        persistedPersonalOrg = organization;
      }
      if (!title && companyRes.data.title?.trim()) {
        title = companyRes.data.title.trim();
        persistedPersonalTitle = title;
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
        if (baseContactRes.data.email?.trim()) {
          contactEmail = baseContactRes.data.email.trim();
          persistedPersonalContactEmail = contactEmail;
        }
        if (baseContactRes.data.country_code?.trim()) countryCode = baseContactRes.data.country_code.trim();
        if (baseContactRes.data.phone?.trim()) {
          phone = baseContactRes.data.phone.trim();
          persistedPersonalPhone = phone;
        }
        if (baseContactRes.data.address?.trim()) {
          address = baseContactRes.data.address.trim();
          persistedPersonalAddress = address;
        }
      }
    } else if (extContactRes.data) {
      if (extContactRes.data.email?.trim()) {
        contactEmail = extContactRes.data.email.trim();
        persistedPersonalContactEmail = contactEmail;
      }
      if (extContactRes.data.country_code?.trim()) countryCode = extContactRes.data.country_code.trim();
      if (extContactRes.data.phone?.trim()) {
        phone = extContactRes.data.phone.trim();
        persistedPersonalPhone = phone;
      }
      if (extContactRes.data.address?.trim()) {
        address = extContactRes.data.address.trim();
        persistedPersonalAddress = address;
      }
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
        language = normalizeLanguageCode(baseSettingsRes.data.language);
        subscriptionTheme = normalizeSubscriptionTier(baseSettingsRes.data.subscription_theme);
        vcardTheme = normalizeVCardTheme(baseSettingsRes.data.vcard_theme);
      }
    } else if (extSettingsRes.data) {
      language = normalizeLanguageCode(extSettingsRes.data.language);
      subscriptionTheme = normalizeSubscriptionTier(extSettingsRes.data.subscription_theme);
      vcardTheme = normalizeVCardTheme(extSettingsRes.data.vcard_theme);
      pendingConnectionReminderEnabled = extSettingsRes.data.pending_connection_reminder_enabled;
      pendingConnectionReminderDelayMinutes =
        extSettingsRes.data.pending_connection_reminder_delay_minutes;
    }

    if (!notificationsRes.error && notificationsRes.data) {
      notifications = notificationsRes.data.map((row) => ({
        id: row.id,
        type: row.type as NotificationRecord["type"],
        title: row.title,
        body: row.body,
        connectionId: row.connection_id,
        readAt: row.read_at,
        createdAt: row.created_at,
      }));
    }

    if (entitlementRes.error) {
      entitlementsReady = false;
      entitledTier = V1_FREE_BETA_ENABLED ? "platinum" : "basic";
    } else if (entitlementRes.data?.tier) {
      entitledTier = V1_FREE_BETA_ENABLED
        ? "platinum"
        : normalizeSubscriptionTier(entitlementRes.data.tier);
    } else if (V1_FREE_BETA_ENABLED) {
      entitledTier = "platinum";
    }
  } else if (V1_FREE_BETA_ENABLED) {
    entitledTier = "platinum";
  }

  // Ensure slug is always populated even before DB backfill
  if (!usernameSlug) {
    usernameSlug = deriveFallbackSlug(name, user.id);
  }

  const personalUserName = name;
  const personalAvatarUrl = avatarUrl;
  const firstName = personalUserName.split(/\s+/)[0] || "User";
  const initial = firstName.charAt(0).toUpperCase() || "A";
  const defaultWorkspaceName = `${firstName}'s Workspace`;

  // Compute strictly persisted Personal Profile completion BEFORE loading any Team workspace card
  const personalCompletionInput = {
    fullName: persistedPersonalName,
    title: persistedPersonalTitle,
    organization: persistedPersonalOrg,
    about: persistedPersonalAbout,
    avatarUrl: persistedPersonalAvatar,
    linksCount: socialLinks.filter((l) => l.username.trim()).length,
    contactConfigured: Boolean(
      persistedPersonalContactEmail &&
        (persistedPersonalPhone || persistedPersonalAddress)
    ),
    skillsCount: skills.length + services.length,
  };
  const personalProfileCompletionPercent = calculateProfileCompletion(
    personalCompletionInput
  );
  const personalNextIncompleteTarget = getNextIncompleteProfileTarget(
    personalCompletionInput
  );
  let activeCardReady = Boolean(
    persistedPersonalName && persistedPersonalTitle && (persistedPersonalSlug || usernameSlug)
  );
  let hasPersistedSlug = Boolean(persistedPersonalSlug.trim());

  const workspacesState = await workspacesPromise;
  const activeWorkspace = workspacesState.activeWorkspace;
  if (activeWorkspace.isPersonal && activeWorkspace.name === initialDefaultWorkspaceName) {
    activeWorkspace.name = defaultWorkspaceName;
  }
  const workspaceName = activeWorkspace.name;

  // When an additional (non-personal) workspace is active, load its isolated workspace card
  // so personal private data is never leaked across unrelated workspaces.
  let activeCardPersistedName = persistedPersonalName;
  let activeCardPersistedTitle = persistedPersonalTitle;
  let activeCardPersistedOrg = persistedPersonalOrg;
  let activeCardPersistedAbout = persistedPersonalAbout;
  let activeCardPersistedAvatar = persistedPersonalAvatar;
  let activeCardPersistedContactEmail = persistedPersonalContactEmail;
  let activeCardPersistedPhone = persistedPersonalPhone;
  let activeCardPersistedAddress = persistedPersonalAddress;

  // Run workspace card lookup & recommendations concurrently to remove sequential waterfall
  const shouldLoadTeamCard =
    isPublicSupabaseConfigured() &&
    workspacesState.tablesReady &&
    !activeWorkspace.isPersonal;

  const supabaseForScope = isPublicSupabaseConfigured()
    ? await createClient()
    : null;

  const wsCardPromise =
    shouldLoadTeamCard && supabaseForScope
      ? supabaseForScope
          .from("workspace_cards")
          .select(
            "name, title, organization, city, country, location, about, avatar_url, cover_url, username_slug, is_public, vcard_theme, visibility_config, contact_email, contact_country_code, contact_phone, contact_address, contact_website, additional_emails, additional_phones, social_links, services, skills, portfolio_links, cover_letter"
          )
          .eq("workspace_id", activeWorkspace.id)
          .maybeSingle()
      : Promise.resolve(null);

  const recPromise = Promise.resolve({
    data: [] as Array<{
      id: string;
      recommender_name: string;
      recommender_position: string | null;
      relationship: string | null;
      rating: number;
      content: string;
      published_at: string | null;
    }>,
    error: null,
  });

  const [wsCardRes, recRes] = await Promise.all([wsCardPromise, recPromise]);

  if (shouldLoadTeamCard) {
    const wsCard = wsCardRes?.data;

    // Never leak caller's personal identity verification onto a Team workspace card
    isVerified = false;
    name = wsCard?.name?.trim() || activeWorkspace.name;
    title = wsCard?.title?.trim() || "";
    organization = wsCard?.organization?.trim() || "";
    city = wsCard?.city?.trim() || "";
    country = wsCard?.country?.trim() || "";
    location = formatCityCountry(city, country, wsCard?.location);
    about = wsCard?.about?.trim() || "";
    avatarUrl = wsCard?.avatar_url?.trim() || activeWorkspace.iconUrl || null;
    coverUrl = wsCard?.cover_url?.trim() || null;
    usernameSlug = wsCard?.username_slug?.trim() || activeWorkspace.slug;
    isPublic = typeof wsCard?.is_public === "boolean" ? wsCard.is_public : true;
    // Never fall back to caller's personal vcardTheme on a Team workspace card
    vcardTheme = normalizeVCardTheme(wsCard?.vcard_theme ?? "basic-classic");

    contactEmail = wsCard?.contact_email?.trim() || "";
    countryCode = wsCard?.contact_country_code?.trim() || "+1";
    phone = wsCard?.contact_phone?.trim() || "";
    address = wsCard?.contact_address?.trim() || "";
    website = wsCard?.contact_website?.trim() || "";
    additionalEmails = parseAdditionalEmails(wsCard?.additional_emails);
    additionalPhones = parseAdditionalPhones(wsCard?.additional_phones);

    socialLinks = Array.isArray(wsCard?.social_links)
      ? (wsCard.social_links as unknown[])
          .filter(
            (item): item is { platform: string; username: string } =>
              typeof item === "object" &&
              item !== null &&
              typeof (item as Record<string, unknown>).platform === "string" &&
              typeof (item as Record<string, unknown>).username === "string"
          )
          .map((item) => ({
            platform: item.platform,
            username: item.username,
          }))
      : [];

    services = parseJsonStringArray(wsCard?.services);
    skills = parseJsonSkills(wsCard?.skills);
    portfolioLinks = parseJsonPortfolioLinks(wsCard?.portfolio_links);
    coverLetter = wsCard?.cover_letter?.trim() || "";
    visibilityConfig = normalizeCardVisibilityConfig(wsCard?.visibility_config);

    activeCardPersistedName = wsCard?.name?.trim() || "";
    activeCardPersistedTitle = wsCard?.title?.trim() || "";
    activeCardPersistedOrg = wsCard?.organization?.trim() || "";
    activeCardPersistedAbout = wsCard?.about?.trim() || "";
    activeCardPersistedAvatar = wsCard?.avatar_url?.trim() || null;
    activeCardPersistedContactEmail = contactEmail;
    activeCardPersistedPhone = phone;
    activeCardPersistedAddress = address;
    activeCardReady = Boolean(wsCard?.title?.trim() && wsCard?.username_slug?.trim());
    hasPersistedSlug = Boolean(wsCard?.username_slug?.trim());
  }

  if (!recRes.error && recRes.data.length > 0) {
    recommendations = recRes.data.map((row) => ({
      id: row.id,
      recommenderName: row.recommender_name,
      recommenderPosition: row.recommender_position ?? "",
      recommenderCompany: "",
      relationship: row.relationship ?? "",
      rating: row.rating,
      content: row.content,
      publishedAt: row.published_at,
    }));
  }

  const completionInput = activeWorkspace.isPersonal
    ? personalCompletionInput
    : {
        fullName: activeCardPersistedName,
        title: activeCardPersistedTitle,
        organization: activeCardPersistedOrg,
        about: activeCardPersistedAbout,
        avatarUrl: activeCardPersistedAvatar,
        linksCount: socialLinks.filter((l) => l.username.trim()).length,
        contactConfigured: Boolean(
          activeCardPersistedContactEmail &&
            (activeCardPersistedPhone || activeCardPersistedAddress)
        ),
        skillsCount: skills.length + services.length,
      };
  const profileCompletionPercent = calculateProfileCompletion(completionInput);
  const profileSetupSteps = getProfileSetupChecklist(completionInput);
  const nextIncompleteTarget = getNextIncompleteProfileTarget(completionInput);

  return {
    userId: user.id,
    authEmail,
    accountType,
    firstName,
    initial,
    workspaceName,
    activeWorkspace,
    workspaces: workspacesState.workspaces,
    workspacesReady: workspacesState.tablesReady,
    card: {
      usernameSlug,
      isPublic,
      name,
      title,
      organization,
      city,
      country,
      location: formatCityCountry(city, country, location),
      about,
      avatarUrl,
      coverUrl,
      vcardTheme,
      visibilityConfig,
      isVerified,
      recommendations,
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
    completionInput,
    profileSetupSteps,
    nextIncompleteProfileHref: nextIncompleteTarget.href,
    nextIncompleteProfileLabel: nextIncompleteTarget.label,
    personalProfileCompletionPercent,
    personalNextIncompleteHref: personalNextIncompleteTarget.href,
    personalNextIncompleteLabel: personalNextIncompleteTarget.label,
    personalUserName,
    personalAvatarUrl,
    activeCardReady,
    hasPersistedSlug,
    onboardingCompleted: Boolean(meta.onboarding_completed),
    teamPromptCompleted: Boolean(meta.team_prompt_completed),
    isPlatformAdmin,
    notifications,
    schemaReady: {
      profileExtensions: profileExtensionsReady,
      entitlements: entitlementsReady,
    },
  };
});
