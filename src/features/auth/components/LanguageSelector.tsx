"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check, ChevronDown, Search } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import { isRtlLocale, LOCALE_COOKIE_NAME, resolveUiLocale } from "@/i18n/config";
import {
  findLanguageOption,
  getLanguageLocaleFlagIso,
  getUiTranslatedLanguageOptions,
  normalizeIsoLanguageCode,
} from "@/lib/validation/languages";

const LANGUAGE_STORAGE_KEY = "avtive_ui_language";
const LANGUAGE_CHANGE_EVENT = "avtive-language-change";

function subscribeLanguage(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(LANGUAGE_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(LANGUAGE_CHANGE_EVENT, handler);
  };
}

function readStoredLanguage(): string {
  try {
    const cookieMatch = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${LOCALE_COOKIE_NAME}=`));
    if (cookieMatch) {
      const cookieVal = decodeURIComponent(
        cookieMatch.slice(LOCALE_COOKIE_NAME.length + 1)
      );
      if (cookieVal) return normalizeIsoLanguageCode(cookieVal);
    }
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return raw ? normalizeIsoLanguageCode(raw) : "";
  } catch {
    return "";
  }
}

function getServerLanguage(): string {
  return "";
}

function persistLocaleCookie(uiLocale: string): void {
  try {
    document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(uiLocale)}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

/**
 * Searchable language selector powered by next-intl.
 * Displays ONLY genuinely translated UI languages and persists the chosen locale
 * via cookie + localStorage so refreshes and navigation keep the translated UI.
 */
export function LanguageSelector() {
  const router = useRouter();
  const activeLocale = useLocale();
  const t = useTranslations("language");
  const storedCode = useSyncExternalStore(
    subscribeLanguage,
    readStoredLanguage,
    getServerLanguage
  );
  const selectedCode = storedCode || normalizeIsoLanguageCode(activeLocale);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const translatedLanguages = useMemo(() => {
    const seen = new Set<string>();
    const unique: ReturnType<typeof getUiTranslatedLanguageOptions> = [];
    for (const lang of getUiTranslatedLanguageOptions()) {
      const uiLocale = resolveUiLocale(lang.code);
      if (seen.has(uiLocale)) continue;
      seen.add(uiLocale);
      unique.push(lang);
    }
    return unique;
  }, []);
  const selectedOption = useMemo(
    () => findLanguageOption(selectedCode),
    [selectedCode]
  );
  const selectedUiLocale = resolveUiLocale(selectedOption.code);

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return translatedLanguages;
    return translatedLanguages.filter(
      (lang) =>
        lang.nativeName.toLowerCase().includes(q) ||
        lang.label.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q)
    );
  }, [translatedLanguages, query]);

  useEffect(() => {
    if (!open) return;
    searchInputRef.current?.focus();

    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    const resolved = resolveUiLocale(selectedCode);
    document.documentElement.lang = resolved;
    // Keep structural layout strictly LTR so Urdu never reverses sidebars, grids, or headers;
    // RTL text direction is applied selectively via `data-text-dir="rtl"` styles.
    document.documentElement.dir = "ltr";
    document.documentElement.dataset.textDir = isRtlLocale(resolved)
      ? "rtl"
      : "ltr";
  }, [selectedCode]);

  const handleSelect = (code: string) => {
    const normalized = normalizeIsoLanguageCode(code);
    const uiLocale = resolveUiLocale(normalized);
    setOpen(false);
    setQuery("");
    persistLocaleCookie(uiLocale);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
      window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT));
    } catch {
      // Ignore storage errors
    }
    router.refresh();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Select language (current: ${selectedOption.nativeName})`}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-800"
      >
        <CountryFlag iso={getLanguageLocaleFlagIso(selectedOption.code)} />
        <span>{selectedOption.nativeName}</span>
        <ChevronDown className="size-3.5 text-gray-400" />
      </button>

      {open ? (
        <div className="absolute right-0 bottom-full z-40 mb-1.5 w-[min(12.5rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg">
          <div className="relative mb-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-gray-400" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label="Search languages"
              className="h-8 w-full rounded-lg border border-gray-200 bg-[#F9FAFB] pr-2 pl-8 text-xs text-gray-800 focus:border-[#335CFF] focus:bg-white focus:outline-none"
            />
          </div>
          <ul
            role="listbox"
            aria-label="Supported languages"
            className="max-h-56 overflow-y-auto py-0.5"
          >
            {filteredLanguages.length === 0 ? (
              <li className="px-3 py-2 text-xs text-gray-500">
                {t("noResults")}
              </li>
            ) : (
              filteredLanguages.map((lang) => {
                const isSelected = resolveUiLocale(lang.code) === selectedUiLocale;
                return (
                  <li key={lang.code} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(lang.code)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-gray-50 ${
                        isSelected
                          ? "bg-blue-50/70 font-semibold text-[#335CFF]"
                          : "text-gray-700"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <CountryFlag iso={getLanguageLocaleFlagIso(lang.code)} />
                        <span
                          className="min-w-0 truncate"
                          dir={isRtlLocale(resolveUiLocale(lang.code)) ? "rtl" : "ltr"}
                        >
                          {lang.nativeName}
                        </span>
                      </span>
                      {isSelected ? (
                        <Check className="size-3.5 shrink-0 text-[#335CFF]" />
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
