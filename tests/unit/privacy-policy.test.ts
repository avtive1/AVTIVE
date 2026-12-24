import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

describe("Privacy Policy page & footer integration", () => {
  it("implements /privacy-policy with all 13 required sections, verified contacts, and explicit metadata", () => {
    const pageSrc = fs.readFileSync(
      path.join(ROOT, "src/app/(marketing)/privacy-policy/page.tsx"),
      "utf8"
    );

    expect(pageSrc).toContain('title: "Privacy Policy | avtive"');
    expect(pageSrc).toContain("/privacy-policy");

    const requiredSections = [
      "1. Introduction",
      "2. Information We Collect",
      "3. How We Use Your Information",
      "4. Google Sign-In and Authentication",
      "5. Data Storage and Security",
      "6. Cookies and Session Management",
      "7. Third-Party Services",
      "8. Information Sharing",
      "9. Data Retention",
      "10. User Rights and Data Deletion",
      "11. Children",
      "12. Changes to This Privacy Policy",
      "13. Contact Information",
    ];
    for (const heading of requiredSections) {
      expect(pageSrc).toContain(heading);
    }

    // Reuses official footer/navbar & verified contact details from codebase
    expect(pageSrc).toContain("MarketingNavbar");
    expect(pageSrc).toContain("MarketingFooter");
    expect(pageSrc).toContain("info@avtive.app");
    expect(pageSrc).toContain("support@avtive.app");
    expect(pageSrc).toContain("+923223315222");
    expect(pageSrc).toContain("Avtive (Private) Limited");
    expect(pageSrc).toContain("avtive_session_mode");
    expect(pageSrc).toContain("avtive_locale");
  });

  it("links to /privacy-policy from the existing shared MarketingFooter", () => {
    const footerSrc = fs.readFileSync(
      path.join(ROOT, "src/features/marketing/components/MarketingFooter.tsx"),
      "utf8"
    );
    expect(footerSrc).toContain('href="/privacy-policy"');
    expect(footerSrc).toContain("Privacy Policy");
  });
});
