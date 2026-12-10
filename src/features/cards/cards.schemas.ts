import { z } from "zod";
import type { SubscriptionTier, VCardThemeId } from "./cards.types";

export type LanguageOption = {
  code: string;
  label: string;
  nativeName: string;
  regionTag: string;
  uiTranslated: boolean;
};

/**
 * Maintained BCP-47 locale registry for General Settings (PDF Page 11).
 * `uiTranslated` honestly tracks actual localization coverage.
 */
export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en-US", label: "English (US)", nativeName: "English", regionTag: "US", uiTranslated: true },
  { code: "en-GB", label: "English (UK)", nativeName: "English", regionTag: "GB", uiTranslated: true },
  { code: "ar-AE", label: "Arabic (UAE)", nativeName: "العربية", regionTag: "AE", uiTranslated: false },
  { code: "ar-SA", label: "Arabic (Saudi Arabia)", nativeName: "العربية", regionTag: "SA", uiTranslated: false },
  { code: "ur-PK", label: "Urdu (Pakistan)", nativeName: "اردو", regionTag: "PK", uiTranslated: false },
  { code: "es-ES", label: "Spanish (Spain)", nativeName: "Español", regionTag: "ES", uiTranslated: false },
  { code: "es-MX", label: "Spanish (Mexico)", nativeName: "Español", regionTag: "MX", uiTranslated: false },
  { code: "fr-FR", label: "French (France)", nativeName: "Français", regionTag: "FR", uiTranslated: false },
  { code: "de-DE", label: "German (Germany)", nativeName: "Deutsch", regionTag: "DE", uiTranslated: false },
  { code: "it-IT", label: "Italian (Italy)", nativeName: "Italiano", regionTag: "IT", uiTranslated: false },
  { code: "pt-BR", label: "Portuguese (Brazil)", nativeName: "Português", regionTag: "BR", uiTranslated: false },
  { code: "nl-NL", label: "Dutch (Netherlands)", nativeName: "Nederlands", regionTag: "NL", uiTranslated: false },
  { code: "tr-TR", label: "Turkish (Turkey)", nativeName: "Türkçe", regionTag: "TR", uiTranslated: false },
  { code: "hi-IN", label: "Hindi (India)", nativeName: "हिन्दी", regionTag: "IN", uiTranslated: false },
  { code: "zh-CN", label: "Chinese (Simplified)", nativeName: "简体中文", regionTag: "CN", uiTranslated: false },
  { code: "ja-JP", label: "Japanese (Japan)", nativeName: "日本語", regionTag: "JP", uiTranslated: false },
  { code: "ko-KR", label: "Korean (South Korea)", nativeName: "한국어", regionTag: "KR", uiTranslated: false },
  { code: "id-ID", label: "Indonesian", nativeName: "Bahasa Indonesia", regionTag: "ID", uiTranslated: false },
  { code: "ms-MY", label: "Malay (Malaysia)", nativeName: "Bahasa Melayu", regionTag: "MY", uiTranslated: false },
  { code: "ru-RU", label: "Russian", nativeName: "Русский", regionTag: "RU", uiTranslated: false },
  { code: "pl-PL", label: "Polish", nativeName: "Polski", regionTag: "PL", uiTranslated: false },
  { code: "sv-SE", label: "Swedish", nativeName: "Svenska", regionTag: "SE", uiTranslated: false },
];

export const VALID_LANGUAGE_CODES = new Set(
  SUPPORTED_LANGUAGES.map((entry) => entry.code)
);

export const generalSettingsSchema = z.object({
  language: z
    .string()
    .trim()
    .refine(
      (code) => VALID_LANGUAGE_CODES.has(code),
      "Please select a supported language from the registry."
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
