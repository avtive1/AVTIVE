import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
} from "@/features/onboarding/onboarding.types";
import type { LeadCaptureConfig } from "@/features/leads/leads.types";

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

export function isTierAllowed(
  requested: SubscriptionTier,
  entitled: SubscriptionTier
): boolean {
  return TIER_RANK[requested] <= TIER_RANK[entitled];
}

export function isVCardThemeAllowed(
  themeId: VCardThemeId,
  entitled: SubscriptionTier
): boolean {
  const option = VCARD_THEME_OPTIONS.find((item) => item.id === themeId);
  if (!option) return false;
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

export type CardPreviewData = {
  usernameSlug: string;
  isPublic: boolean;
  name: string;
  title: string;
  organization: string;
  location: string;
  about: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  vcardTheme: VCardThemeId;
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

/**
 * Generates an RFC-compatible vCard 3.0 payload for real Save Contact downloads.
 */
export function generateVCardString(
  card: CardPreviewData,
  profileUrl?: string
): string {
  const lines: string[] = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${escapeVCardText(card.name || "Avtive Contact")}`,
  ];

  if (card.title.trim()) {
    lines.push(`TITLE:${escapeVCardText(card.title)}`);
  }
  if (card.organization.trim()) {
    lines.push(`ORG:${escapeVCardText(card.organization)}`);
  }
  if (card.contact.email.trim()) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${card.contact.email.trim()}`);
  }
  for (const extra of card.contact.additionalEmails) {
    if (extra.value.trim()) {
      lines.push(`EMAIL;TYPE=INTERNET:${extra.value.trim()}`);
    }
  }
  if (card.contact.phone.trim()) {
    const combined = `${card.contact.countryCode.trim()} ${card.contact.phone.trim()}`.trim();
    lines.push(`TEL;TYPE=CELL,VOICE:${combined}`);
  }
  for (const extra of card.contact.additionalPhones) {
    if (extra.value.trim()) {
      const combined = `${extra.countryCode.trim()} ${extra.value.trim()}`.trim();
      lines.push(`TEL;TYPE=VOICE:${combined}`);
    }
  }
  if (card.contact.address.trim()) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCardText(card.contact.address)};;;;`);
  }
  if (card.contact.website.trim()) {
    lines.push(`URL:${card.contact.website.trim()}`);
  } else if (profileUrl) {
    lines.push(`URL:${profileUrl}`);
  }
  if (card.about.trim()) {
    lines.push(`NOTE:${escapeVCardText(card.about)}`);
  }

  lines.push("END:VCARD");
  return `${lines.join("\r\n")}\r\n`;
}
