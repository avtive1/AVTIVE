"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, Globe, Search } from "lucide-react";
import {
  findLanguageOption,
  getAllLanguageOptions,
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
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return raw ? normalizeIsoLanguageCode(raw) : "en-US";
  } catch {
    return "en-US";
  }
}

function getServerLanguage(): string {
  return "en-US";
}

/**
 * Standardized searchable ISO 639-1 / BCP-47 language selector for auth/entry views.
 * Uses the exact same registry as General Settings and persists selection in localStorage.
 */
export function LanguageSelector() {
  const selectedCode = useSyncExternalStore(
    subscribeLanguage,
    readStoredLanguage,
    getServerLanguage
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const allLanguages = useMemo(() => getAllLanguageOptions(), []);
  const selectedOption = useMemo(
    () => findLanguageOption(selectedCode),
    [selectedCode]
  );

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allLanguages.slice(0, 40);
    return allLanguages
      .filter(
        (lang) =>
          lang.label.toLowerCase().includes(q) ||
          lang.nativeName.toLowerCase().includes(q) ||
          lang.code.toLowerCase().includes(q) ||
          lang.regionTag.toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [allLanguages, query]);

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
    document.documentElement.lang = selectedCode.split("-")[0] || "en";
  }, [selectedCode]);

  const handleSelect = (code: string) => {
    const normalized = normalizeIsoLanguageCode(code);
    setOpen(false);
    setQuery("");
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
      window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Select language (current: ${selectedOption.label})`}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
      >
        <Globe className="size-3.5 text-gray-400" />
        <span>{selectedOption.regionTag}</span>
        <ChevronDown className="size-3.5 text-gray-400" />
      </button>

      {open ? (
        <div className="absolute right-0 bottom-full z-40 mb-1.5 w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg">
          <div className="relative mb-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-gray-400" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language or code..."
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
                No matching languages.
              </li>
            ) : (
              filteredLanguages.map((lang) => {
                const isSelected = lang.code === selectedOption.code;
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
                      <span className="min-w-0 truncate">
                        {lang.label}
                        {lang.nativeName !== lang.label ? (
                          <span className="ml-1 text-[10px] text-gray-400">
                            ({lang.nativeName})
                          </span>
                        ) : null}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-gray-400">
                        <span>{lang.code}</span>
                        {isSelected ? (
                          <Check className="size-3 text-[#335CFF]" />
                        ) : null}
                      </span>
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
