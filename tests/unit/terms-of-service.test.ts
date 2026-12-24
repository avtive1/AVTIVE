import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

describe("Terms of Service page & footer integration", () => {
  it("implements /terms-of-service with all required sections, metadata, and verified contacts", () => {
    const pageSrc = fs.readFileSync(
      path.join(ROOT, "src/app/(marketing)/terms-of-service/page.tsx"),
      "utf8"
    );

    expect(pageSrc).toContain('title: "Terms of Service | avtive"');
    expect(pageSrc).toContain("/terms-of-service");

    const requiredSections = [
      "1. Acceptance of Terms",
      "2. Description of Service",
      "3. Account Registration",
      "4. Google Sign-In",
      "5. User Responsibilities",
      "6. Acceptable Use",
      "7. User-Generated Content",
      "8. Workspaces and Public Sharing",
      "9. Third-Party Services",
      "10. Service Availability",
      "11. Account Suspension and Termination",
      "12. Disclaimers and Limitations of Liability",
      "13. Governing Law",
      "14. Changes to These Terms",
      "15. Contact Information",
    ];
    for (const heading of requiredSections) {
      expect(pageSrc).toContain(heading);
    }

    expect(pageSrc).toContain("MarketingNavbar");
    expect(pageSrc).toContain("MarketingFooter");
    expect(pageSrc).toContain('href="/privacy-policy"');
    expect(pageSrc).toContain("info@avtive.app");
    expect(pageSrc).toContain("support@avtive.app");
    expect(pageSrc).toContain("+923223315222");
    expect(pageSrc).toContain("Avtive (Private) Limited");
  });

  it("links to /terms-of-service alongside /privacy-policy in the existing MarketingFooter", () => {
    const footerSrc = fs.readFileSync(
      path.join(ROOT, "src/features/marketing/components/MarketingFooter.tsx"),
      "utf8"
    );
    expect(footerSrc).toContain('href="/privacy-policy"');
    expect(footerSrc).toContain('href="/terms-of-service"');
    expect(footerSrc).toContain("Terms of Service");
  });
});
