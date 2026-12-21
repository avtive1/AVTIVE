"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Globe } from "lucide-react";

const LANGUAGES = [
  { code: "ENG", label: "English (US)" },
  { code: "ENG-UK", label: "English (UK)" },
];

export function LanguageSelector() {
  const [selected, setSelected] = useState(LANGUAGES[0].code);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
      >
        <Globe className="size-3.5 text-gray-400" />
        <span>{selected}</span>
        <ChevronDown className="size-3.5 text-gray-400" />
      </button>

      {open ? (
        <ul
          role="listbox"
          className="absolute right-0 bottom-full z-20 mb-1 min-w-[140px] rounded-lg border border-gray-200 bg-white py-1 shadow-md"
        >
          {LANGUAGES.map((lang) => (
            <li key={lang.code} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={selected === lang.code}
                onClick={() => {
                  setSelected(lang.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-gray-50 ${
                  selected === lang.code
                    ? "font-semibold text-[#335CFF]"
                    : "text-gray-700"
                }`}
              >
                <span>{lang.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
