import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveUiLocale } from "@/i18n/config";
import { getUiTranslatedLanguageOptions } from "@/lib/validation/languages";

const ROOT = process.cwd();

describe("Language selector cleanup & Urdu LTR structural layout", () => {
  it("deduplicates getUiTranslatedLanguageOptions() into exactly English, اردو, and Español", () => {
    const seen = new Set<string>();
    const unique = getUiTranslatedLanguageOptions().filter((lang) => {
      const ui = resolveUiLocale(lang.code);
      if (seen.has(ui)) return false;
      seen.add(ui);
      return true;
    });
    expect(unique.map((l) => l.nativeName)).toEqual([
      "English",
      "Español",
      "اردو",
    ]);
  });

  it("displays only clean native names without regionTag, ISO codes, or parenthetical duplicates", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/LanguageSelector.tsx"),
      "utf8"
    );
    expect(src).toContain("getUiTranslatedLanguageOptions()");
    expect(src).toContain("{selectedOption.nativeName}");
    expect(src).toContain("{lang.nativeName}");
    expect(src).not.toContain("selectedOption.regionTag");
    expect(src).not.toContain("({lang.nativeName})");
    expect(src).not.toContain("<span>{lang.code}</span>");
  });

  it("keeps structural HTML direction strictly LTR even when Urdu is active", () => {
    const layoutSrc = fs.readFileSync(
      path.join(ROOT, "src/app/layout.tsx"),
      "utf8"
    );
    const selectorSrc = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/LanguageSelector.tsx"),
      "utf8"
    );
    const cssSrc = fs.readFileSync(
      path.join(ROOT, "src/app/globals.css"),
      "utf8"
    );

    expect(layoutSrc).toContain('dir="ltr"');
    expect(layoutSrc).toContain("data-text-dir={textDir}");
    expect(selectorSrc).toContain('document.documentElement.dir = "ltr"');
    expect(selectorSrc).toContain("document.documentElement.dataset.textDir");
    expect(cssSrc).toContain('html[data-text-dir="rtl"]');
    expect(cssSrc).toContain("unicode-bidi: plaintext");
  });
});
