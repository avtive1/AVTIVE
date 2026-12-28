import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import es from "../../messages/es.json";
import ur from "../../messages/ur.json";
import { isRtlLocale, resolveUiLocale } from "@/i18n/config";
import { getUiTranslatedLanguageOptions } from "@/lib/validation/languages";
import { parseResumeText } from "@/features/onboarding/resume-parser";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...flattenKeys(value as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

describe("next-intl configuration & message catalog parity", () => {
  it("resolves supported locales and marks Urdu as RTL", () => {
    expect(resolveUiLocale("en-US")).toBe("en");
    expect(resolveUiLocale("en-GB")).toBe("en");
    expect(resolveUiLocale("ur-PK")).toBe("ur");
    expect(resolveUiLocale("ur")).toBe("ur");
    expect(resolveUiLocale("es-ES")).toBe("es");
    expect(resolveUiLocale("es-MX")).toBe("es");
    expect(resolveUiLocale("xx-unknown")).toBe("en");

    expect(isRtlLocale("ur")).toBe(true);
    expect(isRtlLocale("en")).toBe(false);
    expect(isRtlLocale("es")).toBe(false);
  });

  it("exposes ONLY genuinely translated UI languages in the UI selector list", () => {
    const uiLangs = getUiTranslatedLanguageOptions();
    expect(uiLangs.length).toBe(6);
    expect(uiLangs.every((l) => l.uiTranslated)).toBe(true);
    expect(uiLangs.map((l) => l.code).sort()).toEqual([
      "en-GB",
      "en-PK",
      "en-US",
      "es-ES",
      "es-MX",
      "ur-PK",
    ]);
  });

  it("maintains exact key parity across en, ur, and es message catalogs", () => {
    const enKeys = flattenKeys(en);
    const urKeys = flattenKeys(ur);
    const esKeys = flattenKeys(es);

    expect(urKeys).toEqual(enKeys);
    expect(esKeys).toEqual(enKeys);
  });
});

describe("OCR location & multi-layout extraction accuracy", () => {
  it("extracts labeled location/address cleanly without inventing missing fields", () => {
    const withLocation = `
Zainab Malik
Product Designer at CloudScale
Location: Lahore, Pakistan
zainab@cloudscale.io | +92 321 5550199
`;
    const parsedWithLoc = parseResumeText(withLocation).parsed;
    expect(parsedWithLoc.fullName).toBe("Zainab Malik");
    expect(parsedWithLoc.jobTitle).toBe("Product Designer");
    expect(parsedWithLoc.organization).toBe("CloudScale");
    expect(parsedWithLoc.location).toBe("Lahore, Pakistan");
    expect(parsedWithLoc.email).toBe("zainab@cloudscale.io");

    const withoutLocation = `
Hassan Raza
Backend Engineer at FinEdge
hassan@finedge.io
`;
    const parsedNoLoc = parseResumeText(withoutLocation).parsed;
    expect(parsedNoLoc.fullName).toBe("Hassan Raza");
    expect(parsedNoLoc.jobTitle).toBe("Backend Engineer");
    expect(parsedNoLoc.organization).toBe("FinEdge");
    expect(parsedNoLoc.location).toBeUndefined();
    expect(parsedNoLoc.phone).toBe("");
    expect(parsedNoLoc.about).toBe("");
  });
});
