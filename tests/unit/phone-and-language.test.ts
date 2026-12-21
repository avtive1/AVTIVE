import { describe, expect, it } from "vitest";
import {
  generalSettingsSchema,
  normalizeLanguageCode,
} from "@/features/cards/cards.schemas";
import {
  findLanguageOption,
  getAllLanguageOptions,
  getValidLanguageCodeSet,
} from "@/lib/validation/languages";
import {
  getAllCountryCallingOptions,
  splitSavedPhoneForEdit,
  stripDuplicateDialPrefix,
  validateAndNormalizePhone,
} from "@/lib/validation/phone";

describe("International Phone Validation & Full Country Dataset (libphonenumber-js)", () => {
  it("exposes 240+ ITU country calling codes with flags and dial codes", () => {
    const all = getAllCountryCallingOptions();
    expect(all.length).toBeGreaterThanOrEqual(240);

    const byIso = new Map(all.map((c) => [c.iso, c]));
    expect(byIso.get("US")?.dialCode).toBe("+1");
    expect(byIso.get("GB")?.dialCode).toBe("+44");
    expect(byIso.get("PK")?.dialCode).toBe("+92");
    expect(byIso.get("AE")?.dialCode).toBe("+971");
    expect(byIso.get("JP")?.dialCode).toBe("+81");
    expect(byIso.get("DE")?.dialCode).toBe("+49");
    expect(byIso.get("NG")?.dialCode).toBe("+234");
    expect(byIso.get("BR")?.dialCode).toBe("+55");
  });

  it("strips duplicated calling codes and normalizes international phone numbers accurately", () => {
    expect(stripDuplicateDialPrefix("+92 300 1234567", "+92")).toBe(
      "300 1234567"
    );
    expect(stripDuplicateDialPrefix("0044 7700 900123", "+44")).toBe(
      "7700 900123"
    );

    const pkDup = validateAndNormalizePhone({
      countryCode: "+92",
      phone: "+92 300 1234567",
    });
    expect(pkDup.valid).toBe(true);
    if (pkDup.valid && !pkDup.empty) {
      expect(pkDup.countryCode).toBe("+92");
      expect(pkDup.e164).toBe("+923001234567");
      expect(pkDup.international).not.toContain("+92 +92");
    }

    const ukNumber = validateAndNormalizePhone({
      countryCode: "+44",
      phone: "7700 900123",
    });
    expect(ukNumber.valid).toBe(true);
    if (ukNumber.valid && !ukNumber.empty) {
      expect(ukNumber.e164).toBe("+447700900123");
    }

    const usNumber = validateAndNormalizePhone({
      countryCode: "+1",
      phone: "(415) 555-0192",
    });
    expect(usNumber.valid).toBe(true);
    if (usNumber.valid && !usNumber.empty) {
      expect(usNumber.e164).toBe("+14155550192");
    }
  });

  it("rejects alphabetic, too-short, or out-of-range phone numbers", () => {
    expect(
      validateAndNormalizePhone({ countryCode: "+1", phone: "abc-123-4567" })
        .valid
    ).toBe(false);
    expect(
      validateAndNormalizePhone({ countryCode: "+1", phone: "123" }).valid
    ).toBe(false);
    expect(
      validateAndNormalizePhone({
        countryCode: "+1",
        phone: "12345678901234567890",
      }).valid
    ).toBe(false);
  });

  it("splits saved international numbers for editing without duplicating calling codes", () => {
    const split = splitSavedPhoneForEdit("+92 300 1234567");
    expect(split.iso).toBe("PK");
    expect(split.countryCode).toBe("+92");
    expect(split.nationalInput).toBe("3001234567");

    const splitLegacy = splitSavedPhoneForEdit("+44 7700 900123", "+44");
    expect(splitLegacy.countryCode).toBe("+44");
    expect(splitLegacy.nationalInput).toBe("7700900123");
  });
});

describe("ISO 639-1 Complete Language Registry & Settings Persistence", () => {
  it("provides 180+ ISO 639-1 languages and regional variants", () => {
    const langs = getAllLanguageOptions();
    expect(langs.length).toBeGreaterThanOrEqual(180);

    const validCodes = getValidLanguageCodeSet();
    expect(validCodes.has("en-US")).toBe(true);
    expect(validCodes.has("ur")).toBe(true);
    expect(validCodes.has("ar")).toBe(true);
    expect(validCodes.has("ja")).toBe(true);
    expect(validCodes.has("sw")).toBe(true);
    expect(validCodes.has("fr")).toBe(true);
    expect(validCodes.has("pt-BR")).toBe(true);
    expect(validCodes.has("xx-INVALID")).toBe(false);
    expect(validCodes.has("")).toBe(false);

    expect(findLanguageOption("ur").label.toLowerCase()).toContain("urdu");
    expect(normalizeLanguageCode("ja")).toBe("ja-JP");
    expect(normalizeLanguageCode("sw")).toBe("sw");
    expect(normalizeLanguageCode("xx-INVALID")).toBe("en-US");
  });

  it("validates ISO language codes in generalSettingsSchema", () => {
    const ok = generalSettingsSchema.safeParse({
      language: "ur",
      subscriptionTheme: "basic",
      vcardTheme: "basic-classic",
    });
    expect(ok.success).toBe(true);

    const bad = generalSettingsSchema.safeParse({
      language: "not-a-valid-language-code",
      subscriptionTheme: "basic",
      vcardTheme: "basic-classic",
    });
    expect(bad.success).toBe(false);
  });
});
