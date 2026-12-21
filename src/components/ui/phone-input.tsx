"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { Input } from "@/components/ui/input";
import {
  findCountryOptionByDialCode,
  getAllCountryCallingOptions,
  stripDuplicateDialPrefix,
  type CountryCallingOption,
} from "@/lib/validation/phone";

type PhoneInputProps = {
  id?: string;
  countryCode: string;
  phone: string;
  onChange: (next: {
    countryCode: string;
    phone: string;
    iso: CountryCode;
  }) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  ariaLabel?: string;
  size?: "md" | "lg";
  className?: string;
};

/**
 * Searchable international phone number input backed by `libphonenumber-js`.
 * Displays country flag, country name, and calling code; automatically prevents
 * duplicate calling codes when pasting or editing saved international numbers.
 */
export function PhoneInput({
  id,
  countryCode,
  phone,
  onChange,
  placeholder = "Phone number",
  disabled = false,
  error,
  ariaLabel = "Phone number",
  size = "lg",
  className = "",
}: PhoneInputProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIso, setSelectedIso] = useState<CountryCode | undefined>(
    undefined
  );

  const allOptions = useMemo(() => getAllCountryCallingOptions(), []);
  const selectedOption = useMemo(
    () => findCountryOptionByDialCode(countryCode || "+1", selectedIso),
    [countryCode, selectedIso]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allOptions;
    const digitsOnly = q.replace(/\D/g, "");
    return allOptions.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.iso.toLowerCase().includes(q) ||
        opt.dialCode.includes(q) ||
        (digitsOnly.length > 0 && opt.dialCode.replace("+", "").startsWith(digitsOnly))
    );
  }, [allOptions, query]);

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

  const handleSelectCountry = (opt: CountryCallingOption) => {
    setSelectedIso(opt.iso);
    setOpen(false);
    setQuery("");
    const cleanedNational = stripDuplicateDialPrefix(phone, opt.dialCode);
    onChange({
      countryCode: opt.dialCode,
      phone: cleanedNational,
      iso: opt.iso,
    });
  };

  const handlePhoneTextChange = (raw: string) => {
    const trimmed = raw.trim();
    // If user pastes a full international number (e.g. "+44 7700 900123"), auto-detect country code
    if (trimmed.startsWith("+") && trimmed.replace(/\D/g, "").length >= 7) {
      const parsed = parsePhoneNumberFromString(trimmed);
      if (parsed && parsed.countryCallingCode) {
        const nextDial = `+${parsed.countryCallingCode}`;
        const opt = findCountryOptionByDialCode(nextDial, parsed.country);
        setSelectedIso(parsed.country ?? opt.iso);
        onChange({
          countryCode: nextDial,
          phone: parsed.nationalNumber,
          iso: parsed.country ?? opt.iso,
        });
        return;
      }
    }

    const sanitized = stripDuplicateDialPrefix(raw, selectedOption.dialCode);
    onChange({
      countryCode: selectedOption.dialCode,
      phone: sanitized.slice(0, 25),
      iso: selectedOption.iso,
    });
  };

  const heightClass = size === "md" ? "h-10" : "h-11";

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={`Country calling code ${selectedOption.name} ${selectedOption.dialCode}`}
          className={`inline-flex ${heightClass} shrink-0 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-800 transition-colors hover:border-gray-300 focus:border-[#335CFF] focus:outline-none disabled:opacity-60`}
        >
          <span aria-hidden="true" className="text-sm leading-none">
            {selectedOption.flag}
          </span>
          <span className="tabular-nums">{selectedOption.dialCode}</span>
          <ChevronDown className="size-3.5 text-gray-400" />
        </button>

        <Input
          id={id}
          type="tel"
          autoComplete="tel-national"
          aria-label={ariaLabel}
          aria-invalid={Boolean(error)}
          disabled={disabled}
          maxLength={25}
          value={phone}
          onChange={(e) => handlePhoneTextChange(e.target.value)}
          placeholder={placeholder}
          className={`${heightClass} min-w-0 flex-1 rounded-xl border-gray-200 bg-white text-sm`}
        />
      </div>

      {open ? (
        <div className="absolute left-0 z-40 mt-1.5 w-full min-w-[260px] max-w-[360px] rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              ref={searchInputRef}
              aria-label="Search country or calling code"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country or +code..."
              className="h-9 rounded-lg border-gray-200 pl-8 text-xs"
            />
          </div>

          <ul
            role="listbox"
            aria-label="Country calling codes"
            className="max-h-56 space-y-0.5 overflow-y-auto"
          >
            {filteredOptions.map((opt) => {
              const isSelected = opt.iso === selectedOption.iso;
              return (
                <li key={opt.iso} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectCountry(opt)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-blue-50 font-semibold text-[#335CFF]"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden="true" className="text-sm leading-none">
                        {opt.flag}
                      </span>
                      <span className="truncate">{opt.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-gray-500">
                      <span>{opt.dialCode}</span>
                      {isSelected ? (
                        <Check className="size-3.5 text-[#335CFF]" />
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
            {filteredOptions.length === 0 ? (
              <li
                role="presentation"
                className="px-3 py-3 text-center text-xs text-gray-400"
              >
                No matching countries found.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
