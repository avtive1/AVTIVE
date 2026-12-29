export const SUPPORTED_UI_LOCALES = ["en"] as const;

export type UiLocale = (typeof SUPPORTED_UI_LOCALES)[number];

export const DEFAULT_UI_LOCALE: UiLocale = "en";

export const LOCALE_COOKIE_NAME = "avtive_locale";

/**
 * V1 website language is English only.
 * Any stored locale value resolves safely to `"en"`.
 */
export function resolveUiLocale(raw: string | null | undefined): UiLocale {
  void raw;
  return DEFAULT_UI_LOCALE;
}

export function isRtlLocale(locale: UiLocale): boolean {
  void locale;
  return false;
}
