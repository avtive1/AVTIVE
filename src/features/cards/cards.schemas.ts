import { z } from "zod";
import {
  getAllLanguageOptions,
  getValidLanguageCodeSet,
  normalizeIsoLanguageCode,
  type LanguageOption,
} from "@/lib/validation/languages";
import type { SubscriptionTier, VCardThemeId } from "./cards.types";

export type { LanguageOption };

/**
 * Standardized ISO 639-1 + BCP-47 language registry for General Settings (PDF Page 11).
 * `uiTranslated` honestly tracks actual localization coverage.
 */
export const SUPPORTED_LANGUAGES: LanguageOption[] = getAllLanguageOptions();

export const VALID_LANGUAGE_CODES: Set<string> = getValidLanguageCodeSet();

/**
 * Normalizes legacy/short locale codes (such as Postgres default `'en'`)
 * to a canonical code from `SUPPORTED_LANGUAGES`.
 */
export function normalizeLanguageCode(raw: string | null | undefined): string {
  return normalizeIsoLanguageCode(raw);
}

export const generalSettingsSchema = z.object({
  language: z
    .string()
    .trim()
    .transform((code) => (code.toLowerCase() === "en" ? "en-US" : code))
    .refine(
      (code) => VALID_LANGUAGE_CODES.has(code),
      "Please select a supported ISO language from the registry."
    ),
  subscriptionTheme: z.enum([
    "basic",
    "standard",
    "premium",
    "platinum",
  ]) satisfies z.ZodType<SubscriptionTier>,
  vcardTheme: z.enum([
    "basic-classic",
    "basic-teal",
    "standard-skyline",
    "premium-gold",
  ]) satisfies z.ZodType<VCardThemeId>,
});

export type GeneralSettingsInput = z.infer<typeof generalSettingsSchema>;
