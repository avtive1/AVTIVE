/**
 * Complete standardized ISO 639-1 language dataset + BCP-47 regional presets,
 * using `Intl.DisplayNames` for standardized English and native language names.
 */

export type LanguageOption = {
  code: string;
  label: string;
  nativeName: string;
  regionTag: string;
  uiTranslated: boolean;
};

/**
 * Primary BCP-47 regional locales retained for backward compatibility with
 * saved `user_settings.language` records.
 */
const PRIORITY_REGIONAL_LOCALES: LanguageOption[] = [
  { code: "en-US", label: "English (United States)", nativeName: "English", regionTag: "EN-US", uiTranslated: true },
  { code: "en-GB", label: "English (United Kingdom)", nativeName: "English", regionTag: "EN-GB", uiTranslated: true },
  { code: "en-PK", label: "English (Pakistan)", nativeName: "English", regionTag: "EN-PK", uiTranslated: true },
  { code: "ar-AE", label: "Arabic (UAE)", nativeName: "العربية", regionTag: "AR-AE", uiTranslated: false },
  { code: "ar-SA", label: "Arabic (Saudi Arabia)", nativeName: "العربية", regionTag: "AR-SA", uiTranslated: false },
  { code: "ur-PK", label: "Urdu (Pakistan)", nativeName: "اردو", regionTag: "UR-PK", uiTranslated: true },
  { code: "es-ES", label: "Spanish (Spain)", nativeName: "Español", regionTag: "ES-ES", uiTranslated: true },
  { code: "es-MX", label: "Spanish (Mexico)", nativeName: "Español", regionTag: "ES-MX", uiTranslated: true },
  { code: "fr-FR", label: "French (France)", nativeName: "Français", regionTag: "FR-FR", uiTranslated: false },
  { code: "de-DE", label: "German (Germany)", nativeName: "Deutsch", regionTag: "DE-DE", uiTranslated: false },
  { code: "it-IT", label: "Italian (Italy)", nativeName: "Italiano", regionTag: "IT-IT", uiTranslated: false },
  { code: "pt-BR", label: "Portuguese (Brazil)", nativeName: "Português", regionTag: "PT-BR", uiTranslated: false },
  { code: "nl-NL", label: "Dutch (Netherlands)", nativeName: "Nederlands", regionTag: "NL-NL", uiTranslated: false },
  { code: "tr-TR", label: "Turkish (Turkey)", nativeName: "Türkçe", regionTag: "TR-TR", uiTranslated: false },
  { code: "hi-IN", label: "Hindi (India)", nativeName: "हिन्दी", regionTag: "HI-IN", uiTranslated: false },
  { code: "zh-CN", label: "Chinese (Simplified)", nativeName: "简体中文", regionTag: "ZH-CN", uiTranslated: false },
  { code: "zh-TW", label: "Chinese (Traditional)", nativeName: "繁體中文", regionTag: "ZH-TW", uiTranslated: false },
  { code: "ja-JP", label: "Japanese (Japan)", nativeName: "日本語", regionTag: "JA-JP", uiTranslated: false },
  { code: "ko-KR", label: "Korean (South Korea)", nativeName: "한국어", regionTag: "KO-KR", uiTranslated: false },
  { code: "id-ID", label: "Indonesian", nativeName: "Bahasa Indonesia", regionTag: "ID-ID", uiTranslated: false },
  { code: "ms-MY", label: "Malay (Malaysia)", nativeName: "Bahasa Melayu", regionTag: "MS-MY", uiTranslated: false },
  { code: "ru-RU", label: "Russian", nativeName: "Русский", regionTag: "RU-RU", uiTranslated: false },
  { code: "pl-PL", label: "Polish", nativeName: "Polski", regionTag: "PL-PL", uiTranslated: false },
  { code: "sv-SE", label: "Swedish", nativeName: "Svenska", regionTag: "SV-SE", uiTranslated: false },
];

/**
 * Official ISO 639-1 two-letter language codes (183 living/standard codes).
 */
const ISO_639_1_CODES = [
  "aa", "ab", "ae", "af", "ak", "am", "an", "ar", "as", "av", "ay", "az",
  "ba", "be", "bg", "bi", "bm", "bn", "bo", "br", "bs",
  "ca", "ce", "ch", "co", "cr", "cs", "cu", "cv", "cy",
  "da", "de", "dv", "dz",
  "ee", "el", "en", "eo", "es", "et", "eu",
  "fa", "ff", "fi", "fj", "fo", "fr", "fy",
  "ga", "gd", "gl", "gn", "gu", "gv",
  "ha", "he", "hi", "ho", "hr", "ht", "hu", "hy", "hz",
  "ia", "id", "ie", "ig", "ii", "ik", "io", "is", "it", "iu",
  "ja", "jv",
  "ka", "kg", "ki", "kj", "kk", "kl", "km", "kn", "ko", "kr", "ks", "ku", "kv", "kw", "ky",
  "la", "lb", "lg", "li", "ln", "lo", "lt", "lu", "lv",
  "mg", "mh", "mi", "mk", "ml", "mn", "mr", "ms", "mt", "my",
  "na", "nb", "nd", "ne", "ng", "nl", "nn", "no", "nr", "nv", "ny",
  "oc", "oj", "om", "or", "os",
  "pa", "pi", "pl", "ps", "pt",
  "qu",
  "rm", "rn", "ro", "ru", "rw",
  "sa", "sc", "sd", "se", "sg", "si", "sk", "sl", "sm", "sn", "so", "sq", "sr", "ss", "st", "su", "sv", "sw",
  "ta", "te", "tg", "th", "ti", "tk", "tl", "tn", "to", "tr", "ts", "tt", "tw", "ty",
  "ug", "uk", "ur", "uz",
  "ve", "vi", "vo",
  "wa", "wo",
  "xh",
  "yi", "yo",
  "za", "zh", "zu",
] as const;

let cachedLanguages: LanguageOption[] | null = null;
let cachedCodeSet: Set<string> | null = null;

function buildLanguageRegistry(): LanguageOption[] {
  if (cachedLanguages) return cachedLanguages;

  let enNames: Intl.DisplayNames | null = null;
  try {
    enNames = new Intl.DisplayNames(["en"], { type: "language" });
  } catch {
    enNames = null;
  }

  const byCode = new Map<string, LanguageOption>();
  for (const preset of PRIORITY_REGIONAL_LOCALES) {
    byCode.set(preset.code, preset);
  }

  for (const iso of ISO_639_1_CODES) {
    if (byCode.has(iso)) continue;
    let englishLabel: string = iso.toUpperCase();
    try {
      englishLabel = enNames?.of(iso) ?? iso.toUpperCase();
    } catch {
      englishLabel = iso.toUpperCase();
    }

    let nativeLabel = englishLabel;
    try {
      const nativeDisplay = new Intl.DisplayNames([iso], { type: "language" });
      nativeLabel = nativeDisplay.of(iso) ?? englishLabel;
    } catch {
      nativeLabel = englishLabel;
    }

    // Capitalize first letter nicely for consistency
    const formatTitle = (s: string) =>
      s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

    byCode.set(iso, {
      code: iso,
      label: formatTitle(englishLabel),
      nativeName: formatTitle(nativeLabel),
      regionTag: iso.toUpperCase(),
      uiTranslated: false,
    });
  }

  const all = Array.from(byCode.values()).sort((a, b) => {
    // Keep English (US) and English (UK) at the very top for quick access
    if (a.code === "en-US") return -1;
    if (b.code === "en-US") return 1;
    if (a.code === "en-GB") return -1;
    if (b.code === "en-GB") return 1;
    return a.label.localeCompare(b.label);
  });

  cachedLanguages = all;
  cachedCodeSet = new Set(all.map((entry) => entry.code));
  return all;
}

export function getAllLanguageOptions(): LanguageOption[] {
  return buildLanguageRegistry();
}

/**
 * Returns ONLY languages backed by complete, verified next-intl UI translations
 * so UI selectors never expose fake or untranslated options.
 */
export function getUiTranslatedLanguageOptions(): LanguageOption[] {
  return buildLanguageRegistry().filter((entry) => entry.uiTranslated);
}

export function getValidLanguageCodeSet(): Set<string> {
  if (!cachedCodeSet) {
    buildLanguageRegistry();
  }
  return cachedCodeSet!;
}

/**
 * Normalizes stored locale strings (including legacy `'en'`) to a canonical
 * standardized ISO 639-1 or BCP-47 code from the registry.
 */
export function normalizeIsoLanguageCode(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "en-US";
  const all = getAllLanguageOptions();
  const validSet = getValidLanguageCodeSet();

  const lower = trimmed.toLowerCase();
  if (lower === "en") return "en-US";

  // Prefer canonical priority regional presets for short 2-letter base codes
  // (e.g. "fr" -> "fr-FR", "de" -> "de-DE", "ur" -> "ur-PK") for backward compatibility.
  if (!lower.includes("-")) {
    const priorityMatch = PRIORITY_REGIONAL_LOCALES.find(
      (entry) => entry.code.toLowerCase().split("-")[0] === lower
    );
    if (priorityMatch) return priorityMatch.code;
  }

  if (validSet.has(trimmed)) return trimmed;

  const exactInsensitive = all.find(
    (entry) => entry.code.toLowerCase() === lower
  );
  if (exactInsensitive) return exactInsensitive.code;

  const baseLang = lower.split("-")[0];
  const priorityBase = PRIORITY_REGIONAL_LOCALES.find(
    (entry) => entry.code.toLowerCase().split("-")[0] === baseLang
  );
  if (priorityBase) return priorityBase.code;

  const baseMatch = all.find((entry) => entry.code.toLowerCase() === baseLang);
  return baseMatch ? baseMatch.code : "en-US";
}

export function findLanguageOption(code: string | null | undefined): LanguageOption {
  const normalized = normalizeIsoLanguageCode(code);
  const all = getAllLanguageOptions();
  return all.find((entry) => entry.code === normalized) ?? all[0];
}

/**
 * Extracts an explicit ISO-3166 country code from a regional BCP-47 locale tag
 * (e.g. "en-PK" -> "PK", "en-US" -> "US", "ur-PK" -> "PK"). Returns `null` for
 * generic language codes without a region so callers render a neutral globe icon
 * instead of assigning an arbitrary country flag.
 */
export function getLanguageLocaleFlagIso(
  code: string | null | undefined
): string | null {
  const trimmed = (code ?? "").trim();
  const match = trimmed.match(/^[a-zA-Z]{2,3}-([a-zA-Z]{2})$/);
  return match ? match[1].toUpperCase() : null;
}
