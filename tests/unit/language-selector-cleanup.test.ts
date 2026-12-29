import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveUiLocale } from "@/i18n/config";
import { getUiTranslatedLanguageOptions } from "@/lib/validation/languages";

const ROOT = process.cwd();

describe("English-only V1 language indicator & LTR layout", () => {
  it("exposes only English in getUiTranslatedLanguageOptions()", () => {
    const unique = getUiTranslatedLanguageOptions();
    expect(unique.length).toBe(1);
    expect(resolveUiLocale(unique[0].code)).toBe("en");
    expect(unique[0].nativeName).toBe("English");
  });

  it("renders a clean static English indicator with no region codes or duplicate countries", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/features/auth/components/LanguageSelector.tsx"),
      "utf8"
    );
    expect(src).toContain("<span>English</span>");
    expect(src).not.toContain("UR-PK");
    expect(src).not.toContain("EN-PK");
    expect(src).not.toContain("ES-MX");
  });

  it("keeps structural HTML direction strictly LTR", () => {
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
