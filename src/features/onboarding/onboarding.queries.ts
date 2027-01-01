import { requireAuthenticatedUser } from "@/features/auth/auth.queries";
import { normalizeVCardTheme } from "@/features/cards/cards.types";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { formatCityCountry } from "@/lib/location/location-utils";
import { createClient } from "@/lib/supabase/server";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
  OnboardingProfileState,
  ParsedResumeData,
  PendingResumeDraft,
  ResumeDocumentType,
  ResumeExtractionMethod,
} from "./onboarding.types";

function parseJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function parseSkillsArray(value: unknown): ExtractedSkillItem[] {
  if (!Array.isArray(value)) return [];
  const out: ExtractedSkillItem[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (typeof item === "string" && item.trim()) {
      out.push({ id: `skill-${i}`, name: item.trim(), featured: i < 5 });
    } else if (item && typeof item === "object" && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>;
      if (typeof rec.name === "string" && rec.name.trim()) {
        out.push({
          id: typeof rec.id === "string" && rec.id ? rec.id : `skill-${i}`,
          name: rec.name.trim(),
          featured: Boolean(rec.featured),
        });
      }
    }
  }
  return out;
}

function parsePortfolioArray(value: unknown): ExtractedPortfolioLink[] {
  if (!Array.isArray(value)) return [];
  const out: ExtractedPortfolioLink[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>;
      const username = typeof rec.username === "string" ? rec.username.trim() : "";
      if (username) {
        out.push({
          id: typeof rec.id === "string" && rec.id ? rec.id : `port-${i}`,
          platform: typeof rec.platform === "string" && rec.platform ? rec.platform : "Portfolio",
          username,
        });
      }
    }
  }
  return out;
}

function parseDraftRow(
  userId: string,
  row: {
    source: string;
    file_name: string | null;
    file_size: number | null;
    mime_type: string | null;
    extraction_method: string | null;
    storage_path: string | null;
    parsed_fields: unknown;
    edited_fields: unknown;
    warnings: unknown;
    missing_fields: unknown;
    selected_theme: string;
    created_at: string;
    updated_at: string;
  }
): PendingResumeDraft | null {
  const pf = parseJsonObject(row.parsed_fields);
  const ef = parseJsonObject(row.edited_fields);
  const hasResumeParsed = Object.keys(pf).length > 0 && Boolean(row.file_name);
  const hasEdits = Object.keys(ef).length > 0;
  if (!hasResumeParsed && !hasEdits) {
    return null;
  }

  const parsed: ParsedResumeData = {
    fullName: typeof pf.fullName === "string" ? pf.fullName : "",
    email: typeof pf.email === "string" ? pf.email : "",
    countryCode: typeof pf.countryCode === "string" ? pf.countryCode : "+1",
    phone: typeof pf.phone === "string" ? pf.phone : "",
    jobTitle: typeof pf.jobTitle === "string" ? pf.jobTitle : "",
    organization: typeof pf.organization === "string" ? pf.organization : "",
    about: typeof pf.about === "string" ? pf.about : "",
    websiteUrl: typeof pf.websiteUrl === "string" ? pf.websiteUrl : "",
    ...(typeof pf.location === "string" && pf.location.trim()
      ? { location: pf.location.trim() }
      : {}),
    skills: parseSkillsArray(pf.skills),
    services: parseStringArray(pf.services),
    socialLinks: Array.isArray(pf.socialLinks)
      ? (pf.socialLinks as ExtractedSocialLink[]).filter(
          (l) => l && typeof l.platform === "string" && typeof l.username === "string"
        )
      : [],
    portfolioLinks: parsePortfolioArray(pf.portfolioLinks),
    experienceHighlights: parseStringArray(pf.experienceHighlights),
    educationHighlights: parseStringArray(pf.educationHighlights),
  };

  const ext: ResumeDocumentType =
    row.file_name?.toLowerCase().endsWith(".docx")
      ? "DOCX"
      : row.file_name?.toLowerCase().endsWith(".txt")
        ? "TXT"
        : "PDF";

  const method =
    row.extraction_method === "text" ||
    row.extraction_method === "ocr" ||
    row.extraction_method === "docx" ||
    row.extraction_method === "txt"
      ? (row.extraction_method as ResumeExtractionMethod)
      : undefined;

  return {
    userId,
    source:
      row.source === "resume" || row.source === "linkedin" || row.source === "manual"
        ? row.source
        : "manual",
    fileName: row.file_name ?? "",
    fileSize: row.file_size ?? undefined,
    fileType: ext,
    extractionMethod: method,
    storagePath: row.storage_path,
    warnings: parseStringArray(row.warnings),
    missingFields: parseStringArray(row.missing_fields),
    selectedTheme: normalizeVCardTheme(row.selected_theme),
    parsed,
    edited: hasEdits ? (ef as Partial<ParsedResumeData>) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Loads genuine user, profile, selected theme, and persistent DB onboarding draft state.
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
  let location = "";
  let about = "";
  // Keep contact email strictly separate from the authenticated login email
  // so resume review never displays or saves user.email as an extracted field.
  let contactEmail = "";
  let countryCode = "+1";
  let phone = "";
  let websiteUrl = "";
  let avatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url.trim()
      ? meta.avatar_url.trim()
      : null;
  let selectedTheme = "basic-classic";
  let skills: ExtractedSkillItem[] = [];
  let services: string[] = [];
  let socialLinks: ExtractedSocialLink[] = [];
  let portfolioLinks: ExtractedPortfolioLink[] = [];
  let serverDraft: PendingResumeDraft | null = null;

  if (isPublicSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const [
        profileResult,
        companyResult,
        contactResult,
        expertiseResult,
        socialResult,
        settingsResult,
        draftResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("name, title, organization, city, country, location, about, avatar_url")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("company_profiles")
          .select("company_name, title, website_url")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("contact_information")
          .select("email, country_code, phone, website")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("profile_expertise_skills")
          .select("skills, services, portfolio_links")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("social_links")
          .select("platform, username")
          .eq("user_id", user.id),
        supabase
          .from("user_settings")
          .select("vcard_theme")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("onboarding_resume_drafts")
          .select("*")
          .eq("user_id", user.id)
          .gt("expires_at", new Date().toISOString())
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
        location = formatCityCountry(
          profileResult.data.city,
          profileResult.data.country,
          profileResult.data.location
        );
        if (profileResult.data.about?.trim()) {
          about = profileResult.data.about.trim();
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
        if (companyResult.data.website_url?.trim()) {
          websiteUrl = companyResult.data.website_url.trim();
        }
      }

      if (contactResult.data) {
        if (contactResult.data.email?.trim()) {
          contactEmail = contactResult.data.email.trim();
        }
        if (contactResult.data.country_code?.trim()) {
          countryCode = contactResult.data.country_code.trim();
        }
        if (contactResult.data.phone?.trim()) {
          phone = contactResult.data.phone.trim();
        }
        if (contactResult.data.website?.trim()) {
          websiteUrl = contactResult.data.website.trim();
        }
      }

      if (expertiseResult.data) {
        skills = parseSkillsArray(expertiseResult.data.skills);
        services = parseStringArray(expertiseResult.data.services);
        portfolioLinks = parsePortfolioArray(expertiseResult.data.portfolio_links);
      }

      if (Array.isArray(socialResult.data)) {
        socialLinks = socialResult.data
          .filter((s) => s.platform && s.username)
          .map((s) => ({ platform: s.platform, username: s.username }));
      }

      if (settingsResult.data?.vcard_theme) {
        selectedTheme = normalizeVCardTheme(settingsResult.data.vcard_theme);
      }

      if (draftResult.data) {
        serverDraft = parseDraftRow(user.id, draftResult.data);
        if (draftResult.data.selected_theme) {
          selectedTheme = normalizeVCardTheme(draftResult.data.selected_theme);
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
    location,
    about,
    contactEmail,
    countryCode,
    phone,
    websiteUrl,
    linkedinUrl:
      typeof meta.linkedin_url === "string" ? meta.linkedin_url : "",
    selectedTheme,
    skills,
    services,
    socialLinks,
    portfolioLinks,
    onboardingCompleted: Boolean(meta.onboarding_completed),
    teamPromptCompleted: Boolean(meta.team_prompt_completed),
    serverDraft,
  };
}
