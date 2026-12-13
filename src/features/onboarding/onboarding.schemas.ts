import { z } from "zod";
import type {
  ResumeDocumentType,
  ResumeValidationResult,
} from "./onboarding.types";

export const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_RESUME_EXTENSIONS = [".pdf", ".docx", ".txt"] as const;

export const ALLOWED_RESUME_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
] as const;

const EXTENSION_TO_BADGE: Record<string, ResumeDocumentType> = {
  ".pdf": "PDF",
  ".docx": "DOCX",
  ".txt": "TXT",
};

const NON_PARSEABLE_MEDIA_EXTENSIONS = [
  ".mp4",
  ".mov",
  ".avi",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
];

/**
 * Formats byte lengths using readable KB/MB strings matching Avtive.pdf Page 33.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 KB";
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Produces a safe storage object filename stripped of traversal sequences.
 */
export function sanitizeStorageFilename(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? "resume";
  const match = baseName.toLowerCase().match(/\.(pdf|docx|txt)$/);
  const ext = match ? match[0] : ".pdf";
  const stem = baseName
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return `${stem || "resume"}${ext}`;
}

/**
 * Validates resume selection rules (PDF, DOCX, or TXT up to 10 MB; rejects MP4/images).
 */
export function validateResumeFile(
  file: { name: string; size: number; type: string } | null | undefined
): ResumeValidationResult {
  if (!file) {
    return { ok: false, error: "Please select a resume file to upload." };
  }

  const lowerName = file.name.trim().toLowerCase();
  const lowerMime = file.type.trim().toLowerCase();

  if (
    NON_PARSEABLE_MEDIA_EXTENSIONS.some((ext) => lowerName.endsWith(ext)) ||
    lowerMime.startsWith("video/") ||
    lowerMime.startsWith("image/")
  ) {
    return {
      ok: false,
      error:
        "Video and image files (such as MP4, JPG, or PNG) cannot be parsed as resumes. Upload a PDF, DOCX, or TXT file instead.",
    };
  }

  const matchedExt = ALLOWED_RESUME_EXTENSIONS.find((ext) =>
    lowerName.endsWith(ext)
  );
  const mimeAllowed = (ALLOWED_RESUME_MIME_TYPES as readonly string[]).includes(
    lowerMime
  );

  if (!matchedExt && !mimeAllowed) {
    return {
      ok: false,
      error: "Only PDF, DOCX, and TXT resume files are supported.",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: "The selected file is empty. Please choose another file.",
    };
  }

  if (file.size > MAX_RESUME_BYTES) {
    return {
      ok: false,
      error: "File exceeds the 10 MB maximum size limit.",
    };
  }

  const extensionLabel: ResumeDocumentType =
    (matchedExt && EXTENSION_TO_BADGE[matchedExt]) ||
    (lowerMime ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ? "DOCX"
      : lowerMime === "text/plain"
        ? "TXT"
        : "PDF");

  return {
    ok: true,
    file: {
      name: file.name,
      size: file.size,
      type: lowerMime || mimeForDocumentType(extensionLabel),
      extensionLabel,
    },
  };
}

export function mimeForDocumentType(docType: ResumeDocumentType): string {
  switch (docType) {
    case "PDF":
      return "application/pdf";
    case "DOCX":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "TXT":
      return "text/plain";
  }
}

/**
 * Verifies magic bytes and structure on the server to prevent spoofed file extensions.
 */
export function verifyServerResumeBuffer(
  buffer: Buffer,
  docType: ResumeDocumentType
): { valid: true } | { valid: false; error: string } {
  if (!buffer || buffer.byteLength === 0) {
    return { valid: false, error: "Uploaded file is empty." };
  }

  if (docType === "PDF") {
    const header = buffer.subarray(0, 1024).toString("latin1");
    if (!header.includes("%PDF-")) {
      return {
        valid: false,
        error: "Invalid PDF file signature. Please upload a valid PDF document.",
      };
    }
    return { valid: true };
  }

  if (docType === "DOCX") {
    const hasZipSignature =
      buffer.byteLength >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05);
    if (!hasZipSignature) {
      return {
        valid: false,
        error: "Invalid DOCX file signature. Please upload a valid Word (.docx) document.",
      };
    }
    return { valid: true };
  }

  // TXT validation: reject null bytes or binary payloads
  if (buffer.includes(0x00)) {
    return {
      valid: false,
      error: "File appears to contain binary data rather than UTF-8 text.",
    };
  }

  return { valid: true };
}

/**
 * Normalizes and validates a LinkedIn profile/company URL for Page 34 import modal.
 */
export function normalizeLinkedInUrl(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return "";
  }

  if (/^(www\.)?linkedin\.com\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

export const linkedinUrlSchema = z
  .string()
  .trim()
  .min(1, "Please enter your LinkedIn URL.")
  .transform(normalizeLinkedInUrl)
  .refine((value) => {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return false;
      }

      const host = parsed.hostname.toLowerCase();
      const isLinkedInHost =
        host === "linkedin.com" || host.endsWith(".linkedin.com");
      const hasProfilePath = parsed.pathname.replace(/\//g, "").length > 0;
      return isLinkedInHost && hasProfilePath;
    } catch {
      return false;
    }
  }, "Please enter a valid LinkedIn URL (for example, https://www.linkedin.com/in/your-name).");

/**
 * Validates and normalizes an optional external HTTP/HTTPS URL, rejecting dangerous schemes
 * such as `javascript:` or `data:` and requiring a valid hostname with a dot.
 */
export function normalizeSafeHttpUrl(rawValue: string): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".")) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const safeHttpUrlField = z
  .string()
  .trim()
  .max(250, "URL must be 250 characters or fewer")
  .refine(
    (v) => !v || normalizeSafeHttpUrl(v) !== null,
    "Please enter a valid http(s) website URL."
  )
  .transform((v) => (v ? (normalizeSafeHttpUrl(v) ?? "") : ""));

const safeRequiredLinkField = z
  .string()
  .trim()
  .min(1, "Link URL is required")
  .max(250, "Link URL must be 250 characters or fewer")
  .refine(
    (v) => normalizeSafeHttpUrl(v) !== null,
    "Please enter a valid http(s) URL (for example, https://example.com)."
  )
  .transform((v) => normalizeSafeHttpUrl(v) ?? v);

export const workDetailsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(120, "Title must be 120 characters or fewer"),
  organization: z
    .string()
    .trim()
    .min(1, "Organization is required")
    .max(120, "Organization must be 120 characters or fewer"),
});

export const reviewedOnboardingSchema = workDetailsSchema.extend({
  fullName: z.string().trim().max(100).optional(),
  email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v),
      "Please enter a valid email address."
    )
    .optional(),
  countryCode: z.string().trim().max(8).optional(),
  phone: z.string().trim().max(30).optional(),
  about: z.string().trim().max(200).optional(),
  websiteUrl: safeHttpUrlField.optional(),
  skills: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1).max(50),
        featured: z.boolean(),
      })
    )
    .max(20)
    .optional(),
  services: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  socialLinks: z
    .array(
      z.object({
        platform: z.string().trim().min(1).max(40),
        username: safeRequiredLinkField,
      })
    )
    .max(12)
    .optional(),
  portfolioLinks: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        platform: z.string().trim().min(1).max(50),
        username: safeRequiredLinkField,
      })
    )
    .max(10)
    .optional(),
});

export type WorkDetailsInput = z.infer<typeof workDetailsSchema>;
export type ReviewedOnboardingInput = z.infer<typeof reviewedOnboardingSchema>;
