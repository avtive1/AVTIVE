import { z } from "zod";
import { sanitizeAttributionValue } from "./marketing-links";

export const WAITLIST_ROLE_OPTIONS = [
  "Student",
  "Freelance/Self Employeed",
  "Freelance/Self Employed",
  "Employee",
  "Business Owner / Founder",
  "Other",
] as const;

export function normalizeWaitlistEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Normalizes a phone string into a canonical digit representation for
 * duplicate detection without inventing a missing country code.
 */
export function normalizeWaitlistPhone(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

export function isValidWaitlistPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return false;
  return /^[+]?[\d\s().-]{10,30}$/.test(raw.trim());
}

const optionalAttributionField = z
  .string()
  .max(120)
  .optional()
  .transform((val) => {
    const clean = sanitizeAttributionValue(val);
    return clean || undefined;
  });

export const waitlistSubmitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name must be 120 characters or fewer"),
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .max(254, "Email address is too long")
    .email("Please enter a valid email address"),
  phone: z
    .string()
    .trim()
    .min(1, "Phone number is required")
    .max(30, "Phone number is too long")
    .refine(isValidWaitlistPhone, "Please enter a valid phone number"),
  role: z
    .string()
    .trim()
    .min(1, "Role is required")
    .max(80, "Role must be 80 characters or fewer"),
  website: z.string().max(200).optional().default(""),
  consentSource: z
    .string()
    .max(80)
    .optional()
    .transform((val) => sanitizeAttributionValue(val) || "marketing_waitlist_modal"),
  utmSource: optionalAttributionField,
  utmMedium: optionalAttributionField,
  utmCampaign: optionalAttributionField,
  utmTerm: optionalAttributionField,
  utmContent: optionalAttributionField,
  ref: optionalAttributionField,
});

export type WaitlistSubmitInput = z.infer<typeof waitlistSubmitSchema>;

export const waitlistUnsubscribeSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(16, "Invalid unsubscribe token.")
      .max(128, "Invalid unsubscribe token.")
      .optional(),
    userId: z
      .string()
      .trim()
      .min(1, "Invalid subscriber identifier.")
      .max(128, "Invalid subscriber identifier.")
      .optional(),
    reason: z
      .string()
      .trim()
      .max(500, "Reason must be 500 characters or fewer.")
      .optional(),
  })
  .refine(
    (data) => Boolean(data.token || data.userId),
    "An unsubscribe token or subscriber identifier is required."
  );

export type WaitlistUnsubscribeInput = z.infer<typeof waitlistUnsubscribeSchema>;
