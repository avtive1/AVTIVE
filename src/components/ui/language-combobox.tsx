"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  findLanguageOption,
  getAllLanguageOptions,
  getUiTranslatedLanguageOptions,
  type LanguageOption,
} from "@/lib/validation/languages";

type LanguageComboboxProps = {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  className?: string;
  onlyTranslated?: boolean;
};

/**
 * Searchable standardized ISO 639-1 / BCP-47 language selector with accessible
 * listbox markup (`role="listbox"` + `<li role="presentation">` + `<button role="option">`).
 */
export function LanguageCombobox({
  id = "language-selector-trigger",
  value,
  onChange,
  disabled = false,
  className = "",
  onlyTranslated = false,
}: LanguageComboboxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const allLanguages = useMemo(
    () => (onlyTranslated ? getUiTranslatedLanguageOptions() : getAllLanguageOptions()),
    [onlyTranslated]
  );
  const selectedLanguage = useMemo(() => findLanguageOption(value), [value]);

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allLanguages;
    return allLanguages.filter(
      (entry) =>
        entry.label.toLowerCase().includes(q) ||
        entry.nativeName.toLowerCase().includes(q) ||
        entry.code.toLowerCase().includes(q) ||
        entry.regionTag.toLowerCase().includes(q)
    );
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
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const handleSelect = (entry: LanguageOption) => {
    onChange(entry.code);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-900 transition-colors hover:border-gray-300 focus:border-[#335CFF] focus:outline-none disabled:opacity-60"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-5 shrink-0 items-center rounded bg-blue-50 px-1.5 text-[10px] font-bold text-[#335CFF]">
            {selectedLanguage.regionTag}
          </span>
          <span className="truncate font-medium">
            {selectedLanguage.label}
          </span>
          {selectedLanguage.nativeName !== selectedLanguage.label ? (
            <span className="hidden truncate text-xs text-gray-400 sm:inline">
              ({selectedLanguage.nativeName})
            </span>
          ) : null}
        </span>
        <ChevronDown className="size-4 shrink-0 text-gray-400" />
      </button>

      {open ? (
        <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              ref={searchInputRef}
              aria-label="Search languages"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language name or ISO code..."
              className="h-9 rounded-lg border-gray-200 pl-8 text-xs"
            />
          </div>

          <ul
            role="listbox"
            aria-label="Available languages"
            className="max-h-60 space-y-0.5 overflow-y-auto"
          >
            {filteredLanguages.map((entry) => {
              const selected = entry.code === selectedLanguage.code;
              return (
                <li key={entry.code} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => handleSelect(entry)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? "bg-blue-50 font-semibold text-[#335CFF]"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="inline-flex min-w-10 shrink-0 justify-center rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">
                        {entry.regionTag}
                      </span>
                      <span className="break-words">{entry.label}</span>
                      {entry.nativeName !== entry.label ? (
                        <span className="break-words text-gray-400">
                          ({entry.nativeName})
                        </span>
                      ) : null}
                    </span>
                    {selected ? (
                      <Check className="size-3.5 shrink-0 text-[#335CFF]" />
                    ) : null}
                  </button>
                </li>
              );
            })}
            {filteredLanguages.length === 0 ? (
              <li
                role="presentation"
                className="px-3 py-3 text-center text-xs text-gray-400"
              >
                No matching languages found.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
