import { formatCityCountry } from "@/lib/location/location-utils";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
} from "@/features/onboarding/onboarding.types";
import {
  createDefaultLeadCaptureConfig,
  parseLeadCaptureFields,
} from "@/features/leads/leads.types";
import { normalizeCardVisibilityConfig } from "@/features/profile/visibility";
import {
  normalizeVCardTheme,
  type AdditionalEmailEntry,
  type AdditionalPhoneEntry,
  type CardPreviewData,
  type PublicRecommendationItem,
} from "./cards.types";

type RawPublicCardJson = {
  username_slug?: string | null;
  name?: string | null;
  title?: string | null;
  organization?: string | null;
  city?: string | null;
  country?: string | null;
  location?: string | null;
  about?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  vcard_theme?: string | null;
  visibility_config?: unknown;
  is_verified?: boolean | null;
  recommendations?: unknown;
  contact?: {
    email?: string | null;
    country_code?: string | null;
    phone?: string | null;
    address?: string | null;
    website?: string | null;
    additional_emails?: unknown;
    additional_phones?: unknown;
  } | null;
  social_links?: unknown;
  expertise?: {
    services?: unknown;
    skills?: unknown;
    portfolio_links?: unknown;
    cover_letter?: string | null;
  } | null;
  lead_capture?: {
    enabled?: boolean | null;
    header_text?: string | null;
    disclaimer_text?: string | null;
    button_text?: string | null;
    fields?: unknown;
  } | null;
};

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function parseSkillItems(raw: unknown): ExtractedSkillItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ExtractedSkillItem[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry === "string" && entry.trim()) {
      items.push({
        id: `skill-${index + 1}`,
        name: entry.trim(),
        featured: index < 5,
      });
    } else if (typeof entry === "object" && entry !== null) {
      const record = entry as Record<string, unknown>;
      const name = typeof record.name === "string" ? record.name.trim() : "";
      if (name) {
        items.push({
          id:
            typeof record.id === "string" && record.id.trim()
              ? record.id.trim()
              : `skill-${index + 1}`,
          name,
          featured: Boolean(record.featured),
        });
      }
    }
  });
  return items;
}

function parseSocialLinks(raw: unknown): ExtractedSocialLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (typeof entry !== "object" || entry === null) return null;
      const record = entry as Record<string, unknown>;
      const platform =
        typeof record.platform === "string" ? record.platform.trim() : "";
      const username =
        typeof record.username === "string" ? record.username.trim() : "";
      return platform && username ? { platform, username } : null;
    })
    .filter((item): item is ExtractedSocialLink => item !== null);
}

function parsePortfolioLinks(raw: unknown): ExtractedPortfolioLink[] {
  if (!Array.isArray(raw)) return [];
  const items: ExtractedPortfolioLink[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry !== "object" || entry === null) return;
    const record = entry as Record<string, unknown>;
    const platform =
      typeof record.platform === "string" ? record.platform.trim() : "web";
    const username =
      typeof record.username === "string" ? record.username.trim() : "";
    if (username) {
      items.push({
        id:
          typeof record.id === "string" && record.id.trim()
            ? record.id.trim()
            : `portfolio-${index + 1}`,
        platform,
        username,
      });
    }
  });
  return items;
}

function parseAdditionalEmails(raw: unknown): AdditionalEmailEntry[] {
  if (!Array.isArray(raw)) return [];
  const items: AdditionalEmailEntry[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry !== "object" || entry === null) return;
    const record = entry as Record<string, unknown>;
    const value = typeof record.value === "string" ? record.value.trim() : "";
    if (!value) return;
    items.push({
      id:
        typeof record.id === "string" && record.id.trim()
          ? record.id.trim()
          : `email-${index + 1}`,
      label:
        typeof record.label === "string" && record.label.trim()
          ? record.label.trim()
          : "Other",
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
    const record = entry as Record<string, unknown>;
    const value = typeof record.value === "string" ? record.value.trim() : "";
    if (!value) return;
    items.push({
      id:
        typeof record.id === "string" && record.id.trim()
          ? record.id.trim()
          : `phone-${index + 1}`,
      label:
        typeof record.label === "string" && record.label.trim()
          ? record.label.trim()
          : "Mobile",
      countryCode:
        typeof record.countryCode === "string" ? record.countryCode.trim() : "+1",
      value,
    });
  });
  return items;
}

function parsePublicRecommendations(raw: unknown): PublicRecommendationItem[] {
  if (!Array.isArray(raw)) return [];
  const list: PublicRecommendationItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    const content = typeof rec.content === "string" ? rec.content.trim() : "";
    const recommenderName =
      typeof rec.recommender_name === "string"
        ? rec.recommender_name.trim()
        : typeof rec.recommenderName === "string"
          ? rec.recommenderName.trim()
          : "";
    const rating =
      typeof rec.rating === "number" && rec.rating >= 1 && rec.rating <= 5
        ? Math.round(rec.rating)
        : 5;
    if (!id || !content || !recommenderName) continue;
    list.push({
      id,
      recommenderName,
      recommenderPosition:
        typeof rec.recommender_position === "string"
          ? rec.recommender_position.trim()
          : typeof rec.recommenderPosition === "string"
            ? rec.recommenderPosition.trim()
            : "",
      recommenderCompany:
        typeof rec.recommender_company === "string"
          ? rec.recommender_company.trim()
          : typeof rec.recommenderCompany === "string"
            ? rec.recommenderCompany.trim()
            : "",
      relationship:
        typeof rec.relationship === "string" ? rec.relationship.trim() : "",
      rating,
      content,
      publishedAt:
        typeof rec.published_at === "string"
          ? rec.published_at
          : typeof rec.publishedAt === "string"
            ? rec.publishedAt
            : null,
    });
  }
  return list;
}

export type PublicCardLookupResult =
  | { status: "found"; card: CardPreviewData }
  | { status: "not_found" }
  | { status: "error"; message: string };

/**
 * Fetches whitelisted public digital card fields via column-scoped Postgres RPC `get_public_card`,
 * distinguishing genuinely missing/ineligible cards (`not_found`) from database/RPC errors (`error`)
 * so `/p/[slug]` never turns backend failures into misleading 404 responses.
 */
export async function lookupPublicCardBySlug(
  rawSlug: string
): Promise<PublicCardLookupResult> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug || !/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) {
    return { status: "not_found" };
  }

  if (!isPublicSupabaseConfigured()) {
    return { status: "not_found" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_public_card", {
      p_slug: slug,
    });

    if (error) {
      return {
        status: "error",
        message: "Unable to load this digital card right now. Please try again.",
      };
    }

    if (!data || typeof data !== "object") {
      return { status: "not_found" };
    }

    const payload = data as RawPublicCardJson;
    if (!payload.username_slug) {
      return { status: "not_found" };
    }

    const ownerName = payload.name?.trim() || "Avtive Member";
    const defaultCapture = createDefaultLeadCaptureConfig(ownerName);
    const rawLeadCapture = payload.lead_capture;

    return {
      status: "found",
      card: {
        usernameSlug: payload.username_slug,
        isPublic: true,
        name: ownerName,
        title: payload.title?.trim() || "",
        organization: payload.organization?.trim() || "",
        city: payload.city?.trim() || "",
        country: payload.country?.trim() || "",
        location: formatCityCountry(
          payload.city,
          payload.country,
          payload.location
        ),
        about: payload.about?.trim() || "",
        avatarUrl: payload.avatar_url?.trim() || null,
        coverUrl: payload.cover_url?.trim() || null,
        vcardTheme: normalizeVCardTheme(payload.vcard_theme),
        visibilityConfig: normalizeCardVisibilityConfig(payload.visibility_config),
        isVerified: Boolean(payload.is_verified),
        recommendations: parsePublicRecommendations(payload.recommendations),
        contact: {
          email: payload.contact?.email?.trim() || "",
          countryCode: payload.contact?.country_code?.trim() || "+1",
          phone: payload.contact?.phone?.trim() || "",
          address: payload.contact?.address?.trim() || "",
          website: payload.contact?.website?.trim() || "",
          additionalEmails: parseAdditionalEmails(
            payload.contact?.additional_emails
          ),
          additionalPhones: parseAdditionalPhones(
            payload.contact?.additional_phones
          ),
        },
        socialLinks: parseSocialLinks(payload.social_links),
        expertise: {
          services: parseStringArray(payload.expertise?.services),
          skills: parseSkillItems(payload.expertise?.skills),
          portfolioLinks: parsePortfolioLinks(payload.expertise?.portfolio_links),
          coverLetter: payload.expertise?.cover_letter?.trim() || "",
        },
        leadCapture: rawLeadCapture
          ? {
              enabled:
                typeof rawLeadCapture.enabled === "boolean"
                  ? rawLeadCapture.enabled
                  : true,
              headerText:
                rawLeadCapture.header_text?.trim() || defaultCapture.headerText,
              disclaimerText:
                rawLeadCapture.disclaimer_text?.trim() ||
                defaultCapture.disclaimerText,
              buttonText:
                rawLeadCapture.button_text?.trim() || defaultCapture.buttonText,
              fields: parseLeadCaptureFields(rawLeadCapture.fields),
            }
          : defaultCapture,
      },
    };
  } catch {
    return {
      status: "error",
      message: "Unable to load this digital card right now. Please try again.",
    };
  }
}

/**
 * Backward-compatible wrapper returning the resolved public card or null.
 */
export async function getPublicCardBySlug(
  rawSlug: string
): Promise<CardPreviewData | null> {
  const result = await lookupPublicCardBySlug(rawSlug);
  return result.status === "found" ? result.card : null;
}
