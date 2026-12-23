import { describe, expect, it } from "vitest";
import { parseResumeText } from "@/features/onboarding/resume-parser";
import { calculateProfileCompletion } from "@/features/dashboard/dashboard.utils";

describe("Required Changes — OCR extraction accuracy & 100% profile completion gate", () => {
  it("correctly extracts name, role, organization, contact, social links, and skills without URL/watermark bleed (PDF pages 9–10 regression)", () => {
    const sampleOcrResume = `
Aleena Nawab
MERN Stack Developer
portfoliowebsite30.netlify.app | github.com/aleenanawab | linkedin.com/in/aleena-nawab-69128b3aa
aleenaprofile@gmail.com | +92 371 7888837
https://lv3.camscanner.com/user/download

Professional Summary
MERN Stack Developer with 1+ year of hands-on internship experience building full-stack applications with React.js, Node.js, Express.js, and MongoDB.

Work Experience
MERN Stack Developer Intern | Uptech Sol Limited
Jan 2026 - Jun 2026

Technical Skills
React.js, Next.js, JavaScript (ES6+), TypeScript, Node.js, MongoDB (schema design, aggregation pipelines, query optimization), Git, GitHub
`;

    const { parsed } = parseResumeText(sampleOcrResume);

    expect(parsed.fullName).toBe("Aleena Nawab");
    expect(parsed.jobTitle).not.toContain("netlify.app");
    expect(parsed.jobTitle).not.toContain("github.com");
    expect(parsed.jobTitle.toLowerCase()).toContain("mern stack developer");
    expect(parsed.organization).not.toContain("github.com");
    expect(parsed.organization).not.toContain("linkedin.com");
    expect(parsed.organization).toContain("Uptech Sol Limited");
    expect(parsed.email).toBe("aleenaprofile@gmail.com");
    expect(parsed.phone).toBeTruthy();
    expect(parsed.websiteUrl).not.toContain("camscanner.com");
    expect(parsed.socialLinks.some((l) => l.platform === "github")).toBe(true);
    expect(parsed.socialLinks.some((l) => l.platform === "linkedin")).toBe(true);

    const skillNames = parsed.skills.map((s) => s.name);
    expect(skillNames).toContain("React.js");
    expect(skillNames).toContain("MongoDB");
    expect(skillNames.some((s) => s.includes("MongoDB (schema design"))).toBe(false);
    expect(skillNames.some((s) => s.includes("query optimization)"))).toBe(false);
  });

  it("never places role headlines into fullName or URLs into title/organization when person name is missing", () => {
    const sample = `
MERN Stack Developer
portfoliowebsite30.netlify.app | github.com/sample | linkedin.com/in/sample
test@example.com
`;
    const { parsed } = parseResumeText(sample);
    expect(parsed.fullName).toBe("");
    expect(parsed.jobTitle.toLowerCase()).toContain("mern stack developer");
    expect(parsed.organization).toBe("");
  });

  it("supports Designation / Current Position / Occupation labels for role extraction", () => {
    const sample = `
Sara Ahmed
Designation: Senior Product Designer
Company: Avtive Labs
sara@avtive.app
`;
    const { parsed } = parseResumeText(sample);
    expect(parsed.fullName).toBe("Sara Ahmed");
    expect(parsed.jobTitle).toBe("Senior Product Designer");
    expect(parsed.organization).toBe("Avtive Labs");
  });

  it("keeps profile completion strictly below 100% until every tracked field is present", () => {
    expect(
      calculateProfileCompletion({
        fullName: "",
        title: "",
        organization: "",
        about: "",
        avatarUrl: null,
        linksCount: 0,
        contactConfigured: false,
        skillsCount: 0,
      })
    ).toBe(0);

    expect(
      calculateProfileCompletion({
        fullName: "Aleena Nawab",
        title: "Developer",
        organization: "Avtive",
        about: "Builder",
        avatarUrl: "https://example.com/a.png",
        linksCount: 1,
        contactConfigured: true,
        skillsCount: 0, // missing skills -> must NOT be 100%
      })
    ).toBeLessThan(100);

    expect(
      calculateProfileCompletion({
        fullName: "Aleena Nawab",
        title: "Developer",
        organization: "Avtive",
        about: "Builder",
        avatarUrl: "https://example.com/a.png",
        linksCount: 1,
        contactConfigured: true,
        skillsCount: 3,
      })
    ).toBe(100);
  });
});
