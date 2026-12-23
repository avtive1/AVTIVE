export const SUPPORTED_UI_LOCALES = ["en", "ur", "es"] as const;

export type UiLocale = (typeof SUPPORTED_UI_LOCALES)[number];

export const DEFAULT_UI_LOCALE: UiLocale = "en";

export const LOCALE_COOKIE_NAME = "avtive_locale";

/**
 * Resolves any ISO 639-1 / BCP-47 string (e.g. "en-US", "ur-PK", "es-MX")
 * into a fully translated Avtive UI locale, defaulting safely to "en".
 */
export function resolveUiLocale(raw: string | null | undefined): UiLocale {
  const base = (raw ?? "").trim().toLowerCase().split("-")[0];
  if (base === "ur") return "ur";
  if (base === "es") return "es";
  return DEFAULT_UI_LOCALE;
}

export function isRtlLocale(locale: UiLocale): boolean {
  return locale === "ur";
}
