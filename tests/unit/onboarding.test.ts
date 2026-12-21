import { describe, expect, it } from "vitest";
import {
  formatFileSize,
  linkedinUrlSchema,
  MAX_RESUME_BYTES,
  normalizeLinkedInUrl,
  reviewedOnboardingSchema,
  sanitizeStorageFilename,
  validateResumeFile,
  verifyServerResumeBuffer,
  workDetailsSchema,
} from "@/features/onboarding/onboarding.schemas";

describe("Onboarding schemas and resume upload security validators", () => {
  it("accepts PDF, DOCX, and TXT resumes within the 10 MB limit", () => {
    const pdf = validateResumeFile({
      name: "my-cv.pdf",
      size: 120 * 1024,
      type: "application/pdf",
    });

    expect(pdf).toEqual({
      ok: true,
      file: {
        name: "my-cv.pdf",
        size: 120 * 1024,
        type: "application/pdf",
        extensionLabel: "PDF",
      },
    });

    expect(
      validateResumeFile({
        name: "resume.docx",
        size: 64 * 1024,
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }).ok
    ).toBe(true);

    expect(
      validateResumeFile({
        name: "resume.txt",
        size: 2048,
        type: "text/plain",
      }).ok
    ).toBe(true);
  });

  it("rejects MP4, image, empty, unsupported, and oversized resume files", () => {
    expect(
      validateResumeFile({
        name: "intro.mp4",
        size: 1024 * 1024,
        type: "video/mp4",
      })
    ).toMatchObject({ ok: false });

    expect(
      validateResumeFile({
        name: "scan.png",
        size: 1024,
        type: "image/png",
      }).ok
    ).toBe(false);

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
        name: "huge.pdf",
        size: MAX_RESUME_BYTES + 1,
        type: "application/pdf",
      }).ok
    ).toBe(false);
  });

  it("sanitizes storage filenames against traversal and invalid characters", () => {
    expect(sanitizeStorageFilename("../../My Resume (Final)!.PDF")).toBe(
      "my-resume-final.pdf"
    );
    expect(sanitizeStorageFilename("..\\..\\evil.docx")).toBe("evil.docx");
  });

  it("enforces server-side magic byte signatures on uploaded buffers", () => {
    expect(
      verifyServerResumeBuffer(Buffer.from("%PDF-1.4\n..."), "PDF").valid
    ).toBe(true);
    expect(
      verifyServerResumeBuffer(Buffer.from("MZ not a pdf"), "PDF").valid
    ).toBe(false);

    expect(
      verifyServerResumeBuffer(
        Buffer.concat([
          Buffer.from([0x50, 0x4b, 0x03, 0x04]),
          Buffer.from("word/document.xml"),
        ]),
        "DOCX"
      ).valid
    ).toBe(true);
    // Reject bare ZIP, PPTX, and XLSX archives renamed to .docx
    expect(
      verifyServerResumeBuffer(Buffer.from([0x50, 0x4b, 0x03, 0x04]), "DOCX").valid
    ).toBe(false);
    expect(
      verifyServerResumeBuffer(
        Buffer.concat([
          Buffer.from([0x50, 0x4b, 0x03, 0x04]),
          Buffer.from("ppt/presentation.xml"),
        ]),
        "DOCX"
      ).valid
    ).toBe(false);
    expect(
      verifyServerResumeBuffer(
        Buffer.concat([
          Buffer.from([0x50, 0x4b, 0x03, 0x04]),
          Buffer.from("xl/workbook.xml"),
        ]),
        "DOCX"
      ).valid
    ).toBe(false);
    expect(
      verifyServerResumeBuffer(Buffer.from("plain text fake docx"), "DOCX").valid
    ).toBe(false);

    expect(
      verifyServerResumeBuffer(Buffer.from("Alice\nFounder"), "TXT").valid
    ).toBe(true);
    expect(
      verifyServerResumeBuffer(Buffer.from([0x41, 0x00, 0x42]), "TXT").valid
    ).toBe(false);
    expect(
      verifyServerResumeBuffer(Buffer.from("MZ executable spoofed"), "TXT").valid
    ).toBe(false);
  });

  it("formats readable KB/MB sizes", () => {
    expect(formatFileSize(60 * 1024)).toBe("60 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("normalizes and validates LinkedIn profile URLs", () => {
    expect(normalizeLinkedInUrl("linkedin.com/in/syed-raza")).toBe(
      "https://www.linkedin.com/in/syed-raza"
    );

    expect(
      linkedinUrlSchema.safeParse("https://www.linkedin.com/in/syed").success
    ).toBe(true);
    expect(linkedinUrlSchema.safeParse("linkedin.com/in/syed").success).toBe(
      true
    );
    expect(
      linkedinUrlSchema.safeParse("https://www.linkedin.com/feed/").success
    ).toBe(false);
    expect(
      linkedinUrlSchema.safeParse("https://www.linkedin.com/jobs").success
    ).toBe(false);
    expect(
      linkedinUrlSchema.safeParse("https://example.com/in/syed").success
    ).toBe(false);
    expect(linkedinUrlSchema.safeParse("javascript:alert(1)").success).toBe(
      false
    );
    expect(linkedinUrlSchema.safeParse("https://linkedin.com/").success).toBe(
      false
    );
  });

  it("validates workDetailsSchema and reviewedOnboardingSchema", () => {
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

    expect(
      reviewedOnboardingSchema.safeParse({
        title: "Product Lead",
        organization: "Avtive",
        fullName: "Jane Doe",
        email: "jane@avtive.app",
        skills: [{ id: "s1", name: "TypeScript", featured: true }],
        services: ["UI Architecture"],
      }).success
    ).toBe(true);
  });
});
