"use client";

import { useEffect } from "react";
import { Globe } from "lucide-react";

/**
 * V1 website language indicator — English is the only supported interface language.
 * Country codes and flags remain available independently in phone and address selectors.
 */
export function LanguageSelector() {
  useEffect(() => {
    document.documentElement.lang = "en";
    document.documentElement.dir = "ltr";
    document.documentElement.dataset.textDir = "ltr";
  }, []);

  return (
    <div
      aria-label="Website language: English"
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-gray-600"
    >
      <Globe className="size-3.5 text-gray-400" aria-hidden="true" />
      <span>English</span>
    </div>
  );
}
