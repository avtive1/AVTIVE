import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
} from "@/features/onboarding/onboarding.types";
import type { LeadCaptureConfig } from "@/features/leads/leads.types";
import type { CardVisibilityConfig } from "@/features/profile/visibility";

export type SubscriptionTier = "basic" | "standard" | "premium" | "platinum";

export type VCardThemeId =
  | "basic-classic"
  | "basic-teal"
  | "standard-skyline"
  | "premium-gold";

export const TIER_RANK: Record<SubscriptionTier, number> = {
  basic: 1,
  standard: 2,
  premium: 3,
  platinum: 4,
};

export type SubscriptionTierOption = {
  id: SubscriptionTier;
  label: string;
  description: string;
  rank: number;
};

export const SUBSCRIPTION_TIERS: SubscriptionTierOption[] = [
  {
    id: "basic",
    label: "Basic",
    description: "Select a theme",
    rank: 1,
  },
  {
    id: "standard",
    label: "Standard",
    description: "Select a theme",
    rank: 2,
  },
  {
    id: "premium",
    label: "Premium",
    description: "Select a theme",
    rank: 3,
  },
  {
    id: "platinum",
    label: "Platinum",
    description: "Select a theme",
    rank: 4,
  },
];

export type VCardThemeOption = {
  id: VCardThemeId;
  label: string;
  requiredTier: SubscriptionTier;
  description: string;
};

export const VCARD_THEME_OPTIONS: VCardThemeOption[] = [
  {
    id: "basic-classic",
    label: "Classic Split",
    requiredTier: "basic",
    description: "Dark monochrome header with split portrait and contact actions",
  },
  {
    id: "basic-teal",
    label: "Teal Modern",
    requiredTier: "basic",
    description: "Teal accent banner with circular portrait and inline QR code",
  },
  {
    id: "standard-skyline",
    label: "Skyline Minimal",
    requiredTier: "standard",
    description: "Architectural cover with centered portrait and numbered services",
  },
  {
    id: "premium-gold",
    label: "Executive Gold",
    requiredTier: "premium",
    description: "Warm gold split layout with expanded media showcase",
  },
];

export function normalizeSubscriptionTier(
  raw: string | null | undefined
): SubscriptionTier {
  const value = (raw ?? "basic").trim().toLowerCase();
  if (
    value === "basic" ||
    value === "standard" ||
    value === "premium" ||
    value === "platinum"
  ) {
    return value;
  }
  return "basic";
}

export function normalizeVCardTheme(
  raw: string | null | undefined
): VCardThemeId {
  const value = (raw ?? "basic").trim().toLowerCase();
  if (value === "basic" || value === "basic-classic") return "basic-classic";
  if (value === "basic-teal") return "basic-teal";
  if (value === "standard" || value === "standard-skyline") {
    return "standard-skyline";
  }
  if (value === "premium" || value === "premium-gold") return "premium-gold";
  return "basic-classic";
}

/**
 * V1 Free-Beta entitlement policy: all approved V1 card themes and styles are
 * unlocked without commercial subscription paywalls. Security permissions
 * (RBAC, Viewer restrictions, RLS, workspace isolation) remain strictly enforced.
 */
export const V1_FREE_BETA_ENABLED = true;

export function isTierAllowed(
  requested: SubscriptionTier,
  entitled: SubscriptionTier
): boolean {
  if (!(requested in TIER_RANK)) return false;
  if (V1_FREE_BETA_ENABLED) return true;
  return TIER_RANK[requested] <= TIER_RANK[entitled];
}

export function isVCardThemeAllowed(
  themeId: VCardThemeId,
  entitled: SubscriptionTier
): boolean {
  const option = VCARD_THEME_OPTIONS.find((item) => item.id === themeId);
  if (!option) return false;
  if (V1_FREE_BETA_ENABLED) return true;
  return isTierAllowed(option.requiredTier, entitled);
}

export type AdditionalEmailEntry = {
  id: string;
  label: string;
  value: string;
};

export type AdditionalPhoneEntry = {
  id: string;
  label: string;
  countryCode: string;
  value: string;
};

export type PublicRecommendationItem = {
  id: string;
  recommenderName: string;
  recommenderPosition: string;
  recommenderCompany: string;
  relationship: string;
  rating: number;
  content: string;
  publishedAt: string | null;
};

export type CardPreviewData = {
  usernameSlug: string;
  isPublic: boolean;
  name: string;
  title: string;
  organization: string;
  city?: string;
  country?: string;
  location: string;
  about: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  vcardTheme: VCardThemeId;
  visibilityConfig?: CardVisibilityConfig;
  isVerified?: boolean;
  recommendations?: PublicRecommendationItem[];
  contact: {
    email: string;
    countryCode: string;
    phone: string;
    address: string;
    website: string;
    additionalEmails: AdditionalEmailEntry[];
    additionalPhones: AdditionalPhoneEntry[];
  };
  socialLinks: ExtractedSocialLink[];
  expertise: {
    services: string[];
    skills: ExtractedSkillItem[];
    portfolioLinks: ExtractedPortfolioLink[];
    coverLetter: string;
  };
  leadCapture?: LeadCaptureConfig;
};

function escapeVCardText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .trim();
}

function stripVCardControlChars(value: string): string {
  return value.replace(/[\r\n\0]+/g, "").trim();
}

/**
 * Generates an RFC 2426-compatible vCard 3.0 payload for real Save Contact downloads.
 */
export function generateVCardString(
  card: CardPreviewData,
  profileUrl?: string
): string {
  const fullName = (card.name || "Avtive Contact").trim();
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] ?? fullName;
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";

  const lines: string[] = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCardText(lastName)};${escapeVCardText(firstName)};;;`,
    `FN:${escapeVCardText(fullName)}`,
  ];

  if (card.title.trim()) {
    lines.push(`TITLE:${escapeVCardText(card.title)}`);
  }
  if (card.organization.trim()) {
    lines.push(`ORG:${escapeVCardText(card.organization)}`);
  }
  const primaryEmail = stripVCardControlChars(card.contact.email);
  if (primaryEmail) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${primaryEmail}`);
  }
  for (const extra of card.contact.additionalEmails) {
    const cleanEmail = stripVCardControlChars(extra.value);
    if (cleanEmail) {
      lines.push(`EMAIL;TYPE=INTERNET:${cleanEmail}`);
    }
  }
  const primaryPhone = stripVCardControlChars(card.contact.phone);
  if (primaryPhone) {
    const combined = stripVCardControlChars(
      `${card.contact.countryCode} ${primaryPhone}`
    );
    lines.push(`TEL;TYPE=CELL,VOICE:${combined}`);
  }
  for (const extra of card.contact.additionalPhones) {
    const cleanPhone = stripVCardControlChars(extra.value);
    if (cleanPhone) {
      const combined = stripVCardControlChars(
        `${extra.countryCode} ${cleanPhone}`
      );
      lines.push(`TEL;TYPE=VOICE:${combined}`);
    }
  }
  const vcardStreet = card.contact.address.trim();
  const vcardCity = (card.city ?? "").trim();
  const vcardCountry = (card.country ?? "").trim();
  if (vcardStreet || vcardCity || vcardCountry) {
    lines.push(
      `ADR;TYPE=WORK:;;${escapeVCardText(vcardStreet)};${escapeVCardText(vcardCity)};;;${escapeVCardText(vcardCountry)}`
    );
  }
  const cleanWebsite = stripVCardControlChars(card.contact.website);
  const cleanProfileUrl = profileUrl ? stripVCardControlChars(profileUrl) : "";
  if (cleanWebsite) {
    lines.push(`URL:${cleanWebsite}`);
  } else if (cleanProfileUrl) {
    lines.push(`URL:${cleanProfileUrl}`);
  }
  if (card.about.trim()) {
    lines.push(`NOTE:${escapeVCardText(card.about)}`);
  }

  lines.push("END:VCARD");
  return `${lines.join("\r\n")}\r\n`;
}
