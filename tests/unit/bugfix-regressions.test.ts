import { describe, expect, it } from "vitest";
import { normalizeLanguageCode } from "@/features/cards/cards.schemas";
import { generateVCardString } from "@/features/cards/cards.types";
import { leadCaptureConfigSchema } from "@/features/leads/leads.schemas";
import {
  createDefaultLeadCaptureConfig,
  FOLLOW_UP_CTA_OPTIONS,
  renderFollowUpTemplate,
} from "@/features/leads/leads.types";
import { reviewedOnboardingSchema } from "@/features/onboarding/onboarding.schemas";
import {
  normalizeHttpUrl,
  normalizePortfolioUrl,
  sanitizeSlugInput,
  sanitizeSlugWhileTyping,
} from "@/features/profile/profile.schemas";
import { buildEmailSignatureHtml } from "@/features/sharing/canvas-exporters";
import { DEFAULT_SHARING_CONFIG } from "@/features/sharing/sharing.types";

describe("Codebase bugfix regressions", () => {
  it("blocks javascript:/data: XSS URLs in onboarding schemas while normalizing safe URLs", () => {
    const xssWebsite = reviewedOnboardingSchema.safeParse({
      title: "Product Designer",
      organization: "Avtive",
      websiteUrl: "javascript:alert(1)",
    });
    expect(xssWebsite.success).toBe(false);

    const xssSocial = reviewedOnboardingSchema.safeParse({
      title: "Product Designer",
      organization: "Avtive",
      socialLinks: [{ platform: "linkedin", username: "javascript:alert(1)" }],
    });
    expect(xssSocial.success).toBe(false);

    const xssPortfolio = reviewedOnboardingSchema.safeParse({
      title: "Product Designer",
      organization: "Avtive",
      portfolioLinks: [
        { id: "p-1", platform: "github", username: "data:text/html,<script>" },
      ],
    });
    expect(xssPortfolio.success).toBe(false);

    const valid = reviewedOnboardingSchema.safeParse({
      title: "Product Designer",
      organization: "Avtive",
      websiteUrl: "avtive.app",
      socialLinks: [{ platform: "linkedin", username: "linkedin.com/in/alex" }],
      portfolioLinks: [
        { id: "p-1", platform: "github", username: "github.com/alex" },
      ],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.websiteUrl).toBe("https://avtive.app/");
      expect(valid.data.socialLinks?.[0].username).toBe(
        "https://linkedin.com/in/alex"
      );
      expect(valid.data.portfolioLinks?.[0].username).toBe(
        "https://github.com/alex"
      );
    }
  });

  it("normalizes Postgres default language code 'en' to 'en-US'", () => {
    expect(normalizeLanguageCode("en")).toBe("en-US");
    expect(normalizeLanguageCode("en-gb")).toBe("en-GB");
    expect(normalizeLanguageCode("fr")).toBe("fr-FR");
    expect(normalizeLanguageCode("unknown-zz")).toBe("en-US");
    expect(normalizeLanguageCode(null)).toBe("en-US");
  });

  it("preserves hyphens while typing slugs and cleans edges on blur/save", () => {
    expect(sanitizeSlugWhileTyping("John-Doe-")).toBe("john-doe-");
    expect(sanitizeSlugWhileTyping("john--doe")).toBe("john-doe");
    expect(sanitizeSlugInput("John-Doe-")).toBe("john-doe");
    expect(sanitizeSlugInput("---")).toBe("");
  });

  it("normalizes portfolio URLs by platform and rejects unsafe schemes or domainless hosts", () => {
    expect(normalizePortfolioUrl("github.com", "octocat")).toBe(
      "https://github.com/octocat"
    );
    expect(normalizePortfolioUrl("github", "octocat")).toBe(
      "https://github.com/octocat"
    );
    expect(normalizePortfolioUrl("dribbble.com", "@studio")).toBe(
      "https://dribbble.com/studio"
    );
    expect(normalizePortfolioUrl("github.com", "javascript:alert(1)")).toBeNull();
    expect(normalizeHttpUrl("notadomain")).toBeNull();
    expect(normalizeHttpUrl("example.com/work")).toBe("https://example.com/work");
  });

  it("emits RFC 2426 N: field and strips CRLF injection in generated vCards", () => {
    const vcf = generateVCardString(
      {
        usernameSlug: "alex-rivera",
        isPublic: true,
        name: "Alex Rivera",
        title: "Staff Engineer",
        organization: "Avtive",
        location: "",
        about: "Builder",
        avatarUrl: null,
        coverUrl: null,
        vcardTheme: "basic-classic",
        contact: {
          email: "alex@avtive.app\r\nNOTE:Injected",
          countryCode: "+1",
          phone: "555-0100\nURL:https://evil.example",
          address: "",
          website: "https://avtive.app",
          additionalEmails: [],
          additionalPhones: [],
        },
        socialLinks: [],
        expertise: {
          services: [],
          skills: [],
          portfolioLinks: [],
          coverLetter: "",
        },
      },
      "https://avtive.app/p/alex-rivera\r\nX-EVIL:1"
    );

    expect(vcf).toContain("\r\nN:Rivera;Alex;;;\r\n");
    expect(vcf).not.toContain("\r\nNOTE:Injected");
    expect(vcf).not.toContain("\r\nX-EVIL:1");
  });

  it("strips unsafe href protocols from generated email signature HTML", () => {
    const html = buildEmailSignatureHtml(
      {
        usernameSlug: "alex-rivera",
        isPublic: true,
        name: "Alex Rivera",
        title: "Designer",
        organization: "Avtive",
        location: "",
        about: "",
        avatarUrl: null,
        coverUrl: null,
        vcardTheme: "basic-classic",
        contact: {
          email: "alex@avtive.app",
          countryCode: "+1",
          phone: "",
          address: "",
          website: "javascript:alert(1)",
          additionalEmails: [],
          additionalPhones: [],
        },
        socialLinks: [{ platform: "linkedin", username: "javascript:alert(2)" }],
        expertise: {
          services: [],
          skills: [],
          portfolioLinks: [],
          coverLetter: "",
        },
      },
      {
        ...DEFAULT_SHARING_CONFIG,
        sigLinkUrl: "javascript:alert(3)",
        sigFields: {
          ...DEFAULT_SHARING_CONFIG.sigFields,
          website: true,
          socialMedia: true,
        },
      },
      "https://avtive.app/p/alex-rivera"
    );

    expect(html.toLowerCase()).not.toContain("javascript:");
  });

  it("keeps renderFollowUpTemplate free of fake emails and protects Lead Capture Full Name", () => {
    expect(
      renderFollowUpTemplate("To: {{lead_email}}", {
        ownerName: "Alex",
        leadName: "Sam",
        leadEmail: "",
      })
    ).toBe("To: ");

    expect(FOLLOW_UP_CTA_OPTIONS).toContain("Send SMS");
    expect(FOLLOW_UP_CTA_OPTIONS).toContain("Message on LinkedIn");

    const cfg = createDefaultLeadCaptureConfig("Alex");
    const fullNameDisabled = {
      ...cfg,
      fields: cfg.fields.map((f) =>
        f.key === "full_name" ? { ...f, enabled: false } : f
      ),
    };
    expect(leadCaptureConfigSchema.safeParse(fullNameDisabled).success).toBe(false);
  });
});
