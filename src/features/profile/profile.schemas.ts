import { z } from "zod";
import { validateEmailSyntaxAndStructure } from "@/lib/validation/email-syntax";
import { validateAndNormalizePhone } from "@/lib/validation/phone";

export type SocialPlatformMeta = {
  id: string;
  label: string;
  domainPrefix: string;
  baseUrl: string;
  placeholder: string;
  badgeColor: string;
  shortLabel: string;
};

export const SUPPORTED_SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  {
    id: "linkedin",
    label: "LinkedIn",
    domainPrefix: "linkedin.com/in/",
    baseUrl: "https://www.linkedin.com/in/",
    placeholder: "username",
    badgeColor: "#0A66C2",
    shortLabel: "in",
  },
  {
    id: "instagram",
    label: "Instagram",
    domainPrefix: "instagram.com/",
    baseUrl: "https://www.instagram.com/",
    placeholder: "username",
    badgeColor: "#E4405F",
    shortLabel: "IG",
  },
  {
    id: "facebook",
    label: "Facebook",
    domainPrefix: "facebook.com/",
    baseUrl: "https://www.facebook.com/",
    placeholder: "username",
    badgeColor: "#1877F2",
    shortLabel: "f",
  },
  {
    id: "twitter",
    label: "X (Twitter)",
    domainPrefix: "x.com/",
    baseUrl: "https://x.com/",
    placeholder: "username",
    badgeColor: "#111827",
    shortLabel: "X",
  },
  {
    id: "behance",
    label: "Behance",
    domainPrefix: "behance.net/",
    baseUrl: "https://www.behance.net/",
    placeholder: "username",
    badgeColor: "#1769FF",
    shortLabel: "Bē",
  },
  {
    id: "dribbble",
    label: "Dribbble",
    domainPrefix: "dribbble.com/",
    baseUrl: "https://dribbble.com/",
    placeholder: "username",
    badgeColor: "#EA4C89",
    shortLabel: "Dr",
  },
  {
    id: "github",
    label: "GitHub",
    domainPrefix: "github.com/",
    baseUrl: "https://github.com/",
    placeholder: "username",
    badgeColor: "#181717",
    shortLabel: "GH",
  },
  {
    id: "pinterest",
    label: "Pinterest",
    domainPrefix: "pinterest.com/",
    baseUrl: "https://www.pinterest.com/",
    placeholder: "username",
    badgeColor: "#BD081C",
    shortLabel: "P",
  },
  {
    id: "youtube",
    label: "YouTube",
    domainPrefix: "youtube.com/@",
    baseUrl: "https://www.youtube.com/@",
    placeholder: "channel",
    badgeColor: "#FF0000",
    shortLabel: "YT",
  },
  {
    id: "snapchat",
    label: "Snapchat",
    domainPrefix: "snapchat.com/add/",
    baseUrl: "https://www.snapchat.com/add/",
    placeholder: "username",
    badgeColor: "#FACC15",
    shortLabel: "SC",
  },
  {
    id: "tiktok",
    label: "TikTok",
    domainPrefix: "tiktok.com/@",
    baseUrl: "https://www.tiktok.com/@",
    placeholder: "username",
    badgeColor: "#111827",
    shortLabel: "TT",
  },
  {
    id: "reddit",
    label: "Reddit",
    domainPrefix: "reddit.com/u/",
    baseUrl: "https://www.reddit.com/u/",
    placeholder: "username",
    badgeColor: "#FF4500",
    shortLabel: "R",
  },
];

export const PORTFOLIO_PLATFORMS = [
  { id: "behance.net", label: "Behance", prefix: "behance.net/", baseUrl: "https://www.behance.net/" },
  { id: "dribbble.com", label: "Dribbble", prefix: "dribbble.com/", baseUrl: "https://dribbble.com/" },
  { id: "github.com", label: "GitHub", prefix: "github.com/", baseUrl: "https://github.com/" },
  { id: "figma.com", label: "Figma", prefix: "figma.com/@", baseUrl: "https://www.figma.com/@" },
  { id: "notion.site", label: "Notion", prefix: "https://", baseUrl: "https://" },
  { id: "website", label: "Custom URL", prefix: "https://", baseUrl: "https://" },
] as const;

export const COUNTRY_DIAL_CODES = [
  { code: "+1", label: "US/CA (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+92", label: "PK (+92)" },
  { code: "+966", label: "SA (+966)" },
  { code: "+91", label: "IN (+91)" },
  { code: "+49", label: "DE (+49)" },
  { code: "+33", label: "FR (+33)" },
  { code: "+61", label: "AU (+61)" },
  { code: "+65", label: "SG (+65)" },
] as const;

const VALID_SOCIAL_PLATFORM_IDS = new Set(
  SUPPORTED_SOCIAL_PLATFORMS.map((p) => p.id)
);

export const USERNAME_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;

export function sanitizeSlugWhileTyping(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 50);
}

export function sanitizeSlugInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

/**
 * Normalizes a handle or full URL into a validated http(s) URL for the given social platform.
 */
export function normalizeSocialUrl(
  platform: string,
  rawValue: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: false, error: "Profile URL or username is required." };
  }

  const meta = SUPPORTED_SOCIAL_PLATFORMS.find((p) => p.id === platform);
  if (!meta) {
    return { ok: false, error: `Unsupported platform: ${platform}` };
  }

  let candidate = trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(candidate) && !/^https?:\/\//i.test(candidate)) {
    return { ok: false, error: "Only HTTP and HTTPS URLs are allowed." };
  }
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      const cleanHandle = candidate.replace(/^[@/]+/, "");
      if (!cleanHandle || /[\s:]/.test(cleanHandle)) {
        return {
          ok: false,
          error: `Enter a valid ${meta.label} username or full URL.`,
        };
      }
      candidate = `${meta.baseUrl}${cleanHandle}`;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, error: "Only HTTP and HTTPS URLs are allowed." };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: `Invalid ${meta.label} URL format.` };
  }
}

export function normalizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/\s/.test(trimmed)) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".")) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Normalizes a portfolio URL or handle using the selected portfolio platform's baseUrl
 * when a bare handle is provided, rejecting non-HTTP(S) schemes and invalid hosts.
 */
export function normalizePortfolioUrl(
  platform: string,
  raw: string
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed) || /^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/i.test(trimmed)) {
    return normalizeHttpUrl(trimmed);
  }
  const normalizedPlatform = platform.trim().toLowerCase();
  const meta = PORTFOLIO_PLATFORMS.find(
    (p) =>
      p.id === normalizedPlatform ||
      p.label.toLowerCase() === normalizedPlatform
  );
  if (meta && meta.baseUrl !== "https://") {
    const cleanHandle = trimmed.replace(/^[@/]+/, "");
    if (!cleanHandle || /[\s:]/.test(cleanHandle)) return null;
    return normalizeHttpUrl(`${meta.baseUrl}${cleanHandle}`);
  }
  return normalizeHttpUrl(trimmed);
}

const optionalImageUrlSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    "Image URL must be a valid HTTP or HTTPS address."
  );

export const userInfoSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Your name must be at least 2 characters.")
    .max(120, "Your name must be 120 characters or fewer."),
  title: z
    .string()
    .trim()
    .min(2, "Title is required.")
    .max(120, "Title must be 120 characters or fewer."),
  organization: z
    .string()
    .trim()
    .max(120, "Organization must be 120 characters or fewer.")
    .optional()
    .default(""),
  city: z
    .string()
    .trim()
    .max(100, "City must be 100 characters or fewer.")
    .optional()
    .default(""),
  country: z
    .string()
    .trim()
    .max(100, "Country must be 100 characters or fewer.")
    .optional()
    .default(""),
  location: z
    .string()
    .trim()
    .max(120, "Location must be 120 characters or fewer.")
    .optional()
    .default(""),
  about: z
    .string()
    .trim()
    .max(200, "About section cannot exceed 200 characters.")
    .optional()
    .default(""),
  usernameSlug: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (val) => !val || USERNAME_SLUG_REGEX.test(val),
      "Profile URL handle must be 3–50 lowercase letters, numbers, or hyphens."
    )
    .optional()
    .default(""),
  isPublic: z.boolean().default(true),
  avatarUrl: optionalImageUrlSchema,
  coverUrl: optionalImageUrlSchema,
});

export type UserInfoInput = z.infer<typeof userInfoSchema>;

export const contactInfoSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, "Email address is required.")
      .max(160, "Email address must be 160 characters or fewer.")
      .email("Please enter a valid email address.")
      .superRefine((val, ctx) => {
        const check = validateEmailSyntaxAndStructure(val);
        if (!check.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: check.message,
          });
        }
      }),
    countryCode: z.string().trim().max(8).optional().default("+1"),
    phone: z.string().trim().max(30).optional().default(""),
    address: z
      .string()
      .trim()
      .max(250, "Address must be 250 characters or fewer.")
      .optional()
      .default(""),
    website: z
      .string()
      .trim()
      .max(250, "Website URL must be 250 characters or fewer.")
      .optional()
      .default("")
      .refine(
        (val) => !val || normalizeHttpUrl(val) !== null,
        "Please enter a valid website URL."
      ),
    additionalEmails: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().trim().min(1).max(30),
          value: z
            .string()
            .trim()
            .max(160)
            .email("Additional email must be valid."),
        })
      )
      .max(5, "You can add up to 5 additional email addresses.")
      .default([]),
    additionalPhones: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().trim().min(1).max(30),
          countryCode: z.string().trim().max(8).default("+1"),
          value: z.string().trim().min(4, "Phone number is too short.").max(30),
        })
      )
      .max(5, "You can add up to 5 additional phone numbers.")
      .default([]),
  })
  .superRefine((data, ctx) => {
    if (data.phone && data.phone.trim()) {
      const check = validateAndNormalizePhone({
        countryCode: data.countryCode,
        phone: data.phone,
      });
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phone"],
          message: check.message,
        });
      }
    }
    data.additionalPhones.forEach((entry, index) => {
      if (entry.value.trim()) {
        const check = validateAndNormalizePhone({
          countryCode: entry.countryCode,
          phone: entry.value,
        });
        if (!check.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["additionalPhones", index, "value"],
            message: check.message,
          });
        }
      }
    });
  });

export type ContactInfoInput = z.infer<typeof contactInfoSchema>;

export const socialLinksSchema = z.object({
  links: z
    .array(
      z.object({
        platform: z
          .string()
          .trim()
          .toLowerCase()
          .refine(
            (val) => VALID_SOCIAL_PLATFORM_IDS.has(val),
            "Unsupported social platform."
          ),
        username: z.string().trim().min(1, "Enter a username or profile URL."),
      })
    )
    .max(12, "You can save up to 12 social links."),
});

export type SocialLinksInput = z.infer<typeof socialLinksSchema>;

export const expertiseSkillsSchema = z.object({
  services: z
    .array(z.string().trim().min(1).max(60))
    .max(12, "You can add up to 12 services.")
    .default([]),
  portfolioLinks: z
    .array(
      z.object({
        id: z.string().min(1),
        platform: z.string().trim().min(1).max(50),
        username: z
          .string()
          .trim()
          .min(1, "Enter a portfolio URL or handle.")
          .max(250),
      })
    )
    .max(10, "You can add up to 10 portfolio links.")
    .default([]),
  coverLetter: z
    .string()
    .trim()
    .max(200, "Cover letter cannot exceed 200 characters.")
    .optional()
    .default(""),
  skills: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(50),
        featured: z.boolean().default(false),
      })
    )
    .max(20, "You can add up to 20 skills.")
    .default([]),
});

export type ExpertiseSkillsInput = z.infer<typeof expertiseSkillsSchema>;

export const MAX_PROFILE_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB

export function verifyImageMagicBytes(
  buffer: Buffer
): { valid: true; mime: "image/jpeg" | "image/png" | "image/webp"; ext: string } | { valid: false; error: string } {
  if (!buffer || buffer.byteLength < 12) {
    return { valid: false, error: "Image file is empty or corrupted." };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mime: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { valid: true, mime: "image/png", ext: "png" };
  }
  // WEBP: RIFF .... WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { valid: true, mime: "image/webp", ext: "webp" };
  }

  return {
    valid: false,
    error: "Only JPEG, PNG, and WebP images are supported (max 5 MB).",
  };
}
