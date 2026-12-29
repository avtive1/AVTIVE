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
  it("keeps English as the only supported V1 UI locale", () => {
    expect(resolveUiLocale("en-US")).toBe("en");
    expect(resolveUiLocale("en-GB")).toBe("en");
    expect(resolveUiLocale("ur-PK")).toBe("en");
    expect(resolveUiLocale("es-ES")).toBe("en");
    expect(resolveUiLocale("xx-unknown")).toBe("en");

    expect(isRtlLocale("en")).toBe(false);
  });

  it("exposes ONLY English in the UI selector list without duplicate countries", () => {
    const uiLangs = getUiTranslatedLanguageOptions();
    expect(uiLangs.length).toBe(1);
    expect(uiLangs[0].label).toBe("English");
    expect(uiLangs[0].uiTranslated).toBe(true);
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
