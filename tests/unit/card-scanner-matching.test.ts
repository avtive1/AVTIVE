import { describe, expect, it } from "vitest";
import {
  buildCardScanDedupeKey,
  extractAvtiveSlug,
  extractAvtiveSlugFromUrl,
  normalizeEmail,
  normalizeHandle,
  normalizePhone,
  normalizeWebsiteUrl,
  parseBusinessCardText,
} from "@/features/dashboard/card-scanner.helpers";

describe("Business Card Normalization Helpers", () => {
  it("normalizes and validates emails cleanly", () => {
    expect(normalizeEmail("  PERSON@Example.COM  ")).toBe("person@example.com");
    expect(normalizeEmail("Jane.Doe+work@sub.company.co.uk")).toBe(
      "jane.doe+work@sub.company.co.uk"
    );
    expect(normalizeEmail("")).toBeNull();
    expect(normalizeEmail("   ")).toBeNull();
    expect(normalizeEmail("not-an-email")).toBeNull();
    expect(normalizeEmail("user@domain")).toBeNull();
    expect(normalizeEmail("user @example.com")).toBeNull();
  });

  it("normalizes phone numbers while retaining country codes and never inventing one", () => {
    // Retains printed + country code and strips formatting characters
    expect(normalizePhone("+1 (415) 555-0192")).toBe("+14155550192");
    expect(normalizePhone("+971 50-777-8899")).toBe("+971507778899");
    expect(normalizePhone("0044 20 7946 0958")).toBe("+442079460958");

    // Joins separate country code when not printed in phone
    expect(normalizePhone("(415) 555-0192", "+1")).toBe("+14155550192");
    expect(normalizePhone("50 777 8899", "971")).toBe("+971507778899");
    expect(normalizePhone("20 7946 0958", "0044")).toBe("+442079460958");

    // Avoids duplicating country code when present in BOTH value and countryCode
    expect(normalizePhone("+1 415 555 0192", "+1")).toBe("+14155550192");
    expect(normalizePhone("14155550192", "+1")).toBe("+14155550192");
    expect(normalizePhone("971507778899", "+971")).toBe("+971507778899");

    // Never invents a missing country code
    expect(normalizePhone("(415) 555-0192")).toBe("4155550192");
    expect(normalizePhone("555-0192")).toBe("5550192");

    // Rejects invalid / too short / too long numbers
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("+123456789012345678")).toBeNull();
  });

  it("normalizes website URLs safely and rejects dangerous schemes", () => {
    expect(normalizeWebsiteUrl("example.com")).toBe("https://example.com");
    expect(normalizeWebsiteUrl("www.Acme-Studio.io/")).toBe(
      "https://www.acme-studio.io"
    );
    expect(normalizeWebsiteUrl("https://avtive.app/p/tariq-malik/")).toBe(
      "https://avtive.app/p/tariq-malik"
    );
    expect(normalizeWebsiteUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeWebsiteUrl("mailto:user@example.com")).toBeNull();
    expect(normalizeWebsiteUrl("not a url")).toBeNull();
  });

  it("normalizes handles and strictly separates Avtive slugs from third-party social handles", () => {
    // Explicit Avtive URLs & handles -> Avtive slug extracted
    expect(extractAvtiveSlugFromUrl("https://avtive.app/p/tariq-malik")).toBe(
      "tariq-malik"
    );
    expect(extractAvtiveSlugFromUrl("avtive.app/p/Tariq-Malik")).toBe(
      "tariq-malik"
    );
    expect(extractAvtiveSlugFromUrl("/p/tariq-malik")).toBe("tariq-malik");
    expect(
      extractAvtiveSlugFromUrl("https://cards.custom.test/p/tariq-malik", [
        "cards.custom.test",
      ])
    ).toBe("tariq-malik");

    expect(extractAvtiveSlug({ handle: "/p/tariq-malik" })).toBe("tariq-malik");
    expect(extractAvtiveSlug({ handle: "avtive:@tariq-malik" })).toBe(
      "tariq-malik"
    );
    expect(extractAvtiveSlug({ handle: "avtive:tariq-malik" })).toBe(
      "tariq-malik"
    );
    expect(extractAvtiveSlug({ handle: "avtive/tariq-malik" })).toBe(
      "tariq-malik"
    );
    expect(
      extractAvtiveSlug({ website: "https://avtive.app/p/tariq-malik" })
    ).toBe("tariq-malik");

    // Third-party social handles and ambiguous bare @handles MUST NOT become Avtive slugs
    expect(extractAvtiveSlug({ handle: "instagram:@tariq-malik" })).toBeNull();
    expect(extractAvtiveSlug({ handle: "ig:@tariq-malik" })).toBeNull();
    expect(extractAvtiveSlug({ handle: "linkedin:tariq-malik" })).toBeNull();
    expect(extractAvtiveSlug({ handle: "x:@tariq-malik" })).toBeNull();
    expect(extractAvtiveSlug({ handle: "github:@tariq-malik" })).toBeNull();
    expect(
      extractAvtiveSlug({ handle: "https://instagram.com/tariq-malik" })
    ).toBeNull();
    expect(
      extractAvtiveSlug({ handle: "https://linkedin.com/in/tariq-malik" })
    ).toBeNull();
    expect(
      extractAvtiveSlug({ website: "https://linkedin.com/in/tariq-malik" })
    ).toBeNull();
    expect(extractAvtiveSlug({ handle: "@tariq-malik" })).toBeNull();

    // normalizeHandle canonicalizes each format accurately
    expect(normalizeHandle("https://avtive.app/p/Tariq-Malik")).toBe(
      "/p/tariq-malik"
    );
    expect(normalizeHandle("avtive:@Tariq-Malik")).toBe("/p/tariq-malik");
    expect(normalizeHandle("IG: @StudioNorth")).toBe("instagram:@studionorth");
    expect(normalizeHandle("https://linkedin.com/in/farah-qureshi")).toBe(
      "linkedin:farah-qureshi"
    );
    expect(normalizeHandle("@DesignLead")).toBe("@designlead");
    expect(normalizeHandle("person@example.com")).toBeNull();
  });
});

describe("Extended Business Card OCR Parser", () => {
  it("extracts structured fields from a stacked layout with explicit Avtive profile URL", () => {
    const rawText = [
      "Tariq Malik",
      "Principal Product Architect",
      "Crescent Labs Inc.",
      "Email: TARIQ.MALIK@CRESCENT.IO",
      "Tel: +971 50 777 8899",
      "Web: crescent.io",
      "avtive.app/p/tariq-malik",
    ].join("\n");

    const parsed = parseBusinessCardText(rawText);
    expect(parsed.name).toBe("Tariq Malik");
    expect(parsed.title).toBe("Principal Product Architect");
    expect(parsed.company).toBe("Crescent Labs Inc.");
    expect(parsed.email).toBe("tariq.malik@crescent.io");
    expect(parsed.phone).toBe("+971 50 777 8899");
    expect(parsed.website).toBe("https://crescent.io");
    expect(parsed.handle).toBe("/p/tariq-malik");
    expect(parsed.rawText).toBe(rawText);
  });

  it("handles inline multi-field lines, multiple spaces, comma name/title, and bare @handle", () => {
    const rawText = [
      "Elena Rostova,  Operations Director",
      "Meridian Ventures LLC  |  meridian.co",
      "E: ELENA@MERIDIAN.CO   •   M: +1 (415) 555-0192",
      "@elenarostova",
    ].join("\n");

    const parsed = parseBusinessCardText(rawText);
    expect(parsed.name).toBe("Elena Rostova");
    expect(parsed.title).toBe("Operations Director");
    expect(parsed.company).toBe("Meridian Ventures LLC");
    expect(parsed.email).toBe("elena@meridian.co");
    expect(parsed.phone).toBe("+1 (415) 555-0192");
    expect(parsed.website).toBe("https://meridian.co");
    expect(parsed.handle).toBe("@elenarostova");
    // Bare @handle extracted for display/saving, NOT treated as Avtive slug
    expect(extractAvtiveSlug({ handle: parsed.handle, website: parsed.website })).toBeNull();
  });

  it("extracts relative /p/username Avtive paths cleanly", () => {
    const rawText = [
      "Samira Khan",
      "Marketing Lead",
      "Pulse Studio",
      "/p/samira-khan",
    ].join("\n");

    const parsed = parseBusinessCardText(rawText);
    expect(parsed.name).toBe("Samira Khan");
    expect(parsed.title).toBe("Marketing Lead");
    expect(parsed.company).toBe("Pulse Studio");
    expect(parsed.handle).toBe("/p/samira-khan");
    expect(extractAvtiveSlug({ handle: parsed.handle })).toBe("samira-khan");
  });

  it("keeps third-party Instagram and LinkedIn handles scoped to their platform", () => {
    const rawText = [
      "Bilal Ahmed",
      "Creative Consultant",
      "Atelier Group",
      "Instagram: https://instagram.com/bilal.creates",
      "bilal@atelier.example",
    ].join("\n");

    const parsed = parseBusinessCardText(rawText);
    expect(parsed.name).toBe("Bilal Ahmed");
    expect(parsed.email).toBe("bilal@atelier.example");
    expect(parsed.handle).toBe("instagram:@bilal.creates");
    expect(extractAvtiveSlug({ handle: parsed.handle })).toBeNull();

    const labeledRaw = [
      "Nadia Karim",
      "Founder",
      "LinkedIn: nadia-karim",
    ].join("\n");
    const parsedLabeled = parseBusinessCardText(labeledRaw);
    expect(parsedLabeled.handle).toBe("linkedin:@nadia-karim");
    expect(extractAvtiveSlug({ handle: parsedLabeled.handle })).toBeNull();
  });

  it("classifies job titles containing words like Solutions or Systems separately from company names", () => {
    const rawText = [
      "Tariq Malik",
      "Solutions Architect",
      "Crescent Cloud LLC",
      "tariq.malik@crescent.io",
    ].join("\n");

    const parsed = parseBusinessCardText(rawText);
    expect(parsed.name).toBe("Tariq Malik");
    expect(parsed.title).toBe("Solutions Architect");
    expect(parsed.company).toBe("Crescent Cloud LLC");
  });

  it("leaves missing fields empty without fabricating any values", () => {
    const sparse = parseBusinessCardText("Hina Siddiqui\n+44 20 7946 0958");
    expect(sparse.name).toBe("Hina Siddiqui");
    expect(sparse.phone).toBe("+44 20 7946 0958");
    expect(sparse.title).toBe("");
    expect(sparse.company).toBe("");
    expect(sparse.email).toBe("");
    expect(sparse.website).toBe("");
    expect(sparse.handle).toBe("");
  });
});

describe("Card Scan Duplicate Prevention Keys", () => {
  it("prioritizes normalized email > phone > reliable handle > name+company", () => {
    // 1. Email wins over phone/handle/name and ignores casing/whitespace
    expect(
      buildCardScanDedupeKey({
        name: "Tariq Malik",
        email: "  TARIQ@Example.COM ",
        phone: "+971 50 777 8899",
        handle: "/p/tariq-malik",
        company: "Crescent Labs",
      })
    ).toBe("card_scan:email:tariq@example.com");

    // 2. Phone wins when email missing and produces identical key across formatting
    const keyA = buildCardScanDedupeKey({
      name: "Tariq Malik",
      phone: "+1 (415) 555-0192",
      handle: "@tariq",
    });
    const keyB = buildCardScanDedupeKey({
      name: "Tariq M.",
      phone: "415.555.0192",
      countryCode: "+1",
      handle: "@different",
    });
    expect(keyA).toBe("card_scan:phone:14155550192");
    expect(keyB).toBe(keyA);

    // 3. Reliable handle wins when email & phone are missing
    expect(
      buildCardScanDedupeKey({
        name: "Samira Khan",
        handle: "  IG: @Samira.Design ",
        company: "Pulse Studio",
      })
    ).toBe("card_scan:handle:instagram:@samira.design");

    // 4. Name + company fallback when no email, phone, or reliable handle exists
    expect(
      buildCardScanDedupeKey({
        name: "  Omar   Farooq ",
        company: "  Atlas   Labs ",
      })
    ).toBe("card_scan:name:omar farooq|atlas labs");
  });
});
