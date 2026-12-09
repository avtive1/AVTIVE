import { describe, expect, it } from "vitest";
import {
  formatFileSize,
  linkedinUrlSchema,
  MAX_RESUME_BYTES,
  normalizeLinkedInUrl,
  validateResumeFile,
  workDetailsSchema,
} from "@/features/onboarding/onboarding.schemas";

describe("Onboarding schemas and validators", () => {
  it("accepts supported resume formats within 50 MB limit", () => {
    const valid = validateResumeFile({
      name: "my-cv.pdf",
      size: 120 * 1024,
      type: "application/pdf",
    });

    expect(valid).toEqual({
      ok: true,
      file: {
        name: "my-cv.pdf",
        size: 120 * 1024,
        type: "application/pdf",
        extensionLabel: "PDF",
      },
    });
  });

  it("rejects unsupported formats, empty files, and oversized files", () => {
    expect(
      validateResumeFile({
        name: "script.exe",
        size: 1024,
        type: "application/octet-stream",
      }).ok
    ).toBe(false);

    expect(
      validateResumeFile({
        name: "empty.pdf",
        size: 0,
        type: "application/pdf",
      }).ok
    ).toBe(false);

    expect(
      validateResumeFile({
        name: "huge.mp4",
        size: MAX_RESUME_BYTES + 1,
        type: "video/mp4",
      }).ok
    ).toBe(false);
  });

  it("formats readable KB/MB sizes", () => {
    expect(formatFileSize(60 * 1024)).toBe("60 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("normalizes and validates LinkedIn profile URLs", () => {
    expect(normalizeLinkedInUrl("linkedin.com/in/syed-raza")).toBe(
      "https://linkedin.com/in/syed-raza"
    );

    expect(linkedinUrlSchema.safeParse("https://www.linkedin.com/in/syed").success).toBe(
      true
    );
    expect(linkedinUrlSchema.safeParse("linkedin.com/in/syed").success).toBe(true);
    expect(linkedinUrlSchema.safeParse("https://example.com/in/syed").success).toBe(
      false
    );
    expect(linkedinUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(linkedinUrlSchema.safeParse("https://linkedin.com/").success).toBe(false);
  });

  it("requires both title and organization in workDetailsSchema", () => {
    expect(
      workDetailsSchema.safeParse({
        title: "Founder",
        organization: "Avtive",
      }).success
    ).toBe(true);

    expect(
      workDetailsSchema.safeParse({
        title: "   ",
        organization: "Avtive",
      }).success
    ).toBe(false);
  });
});
