import { z } from "zod";
import { validateAndNormalizePhone } from "@/lib/validation/phone";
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
  ".mkv",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".svg",
  ".heic",
  ".bmp",
];

const UNSUPPORTED_ARCHIVE_OR_OFFICE_EXTENSIONS = [
  ".zip",
  ".rar",
  ".7z",
  ".tar",
  ".gz",
  ".exe",
  ".msi",
  ".bat",
  ".sh",
  ".dll",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".doc",
  ".rtf",
  ".csv",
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

  if (
    UNSUPPORTED_ARCHIVE_OR_OFFICE_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext)
    )
  ) {
    return {
      ok: false,
      error:
        "This file type is not supported for resumes. Upload a single PDF, DOCX, or TXT resume (legacy .doc, spreadsheets, presentations, archives, and executables are not accepted).",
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
    // Verify OOXML Word structure inside the ZIP container so generic .zip, .pptx, or .xlsx
    // archives renamed to .docx are rejected before parsing.
    const asciiIndex = buffer.toString("latin1");
    const hasWordDocumentEntry =
      asciiIndex.includes("word/document.xml") ||
      asciiIndex.includes("word\\document.xml");
    const hasPresentationOrSpreadsheet =
      asciiIndex.includes("ppt/presentation.xml") ||
      asciiIndex.includes("xl/workbook.xml");

    if (!hasWordDocumentEntry || hasPresentationOrSpreadsheet) {
      return {
        valid: false,
        error:
          "This file is a ZIP archive or non-Word Office document rather than a valid DOCX resume. Please upload a PDF, DOCX, or TXT resume.",
      };
    }
    return { valid: true };
  }

  // TXT validation: reject null bytes or spoofed binary/executable/image/archive payloads
  if (buffer.includes(0x00)) {
    return {
      valid: false,
      error: "File appears to contain binary data rather than UTF-8 text.",
    };
  }

  const head4 = buffer.subarray(0, 8);
  const headAscii = head4.toString("latin1");
  const isSpoofedBinary =
    (buffer[0] === 0x4d && buffer[1] === 0x5a) || // MZ (Windows EXE/DLL)
    (buffer[0] === 0x7f && headAscii.startsWith("\x7fELF")) || // ELF binary
    (buffer[0] === 0x89 && headAscii.startsWith("\x89PNG")) || // PNG
    (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) || // JPEG
    headAscii.startsWith("GIF8") || // GIF
    (buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05)) || // ZIP
    headAscii.startsWith("%PDF-"); // PDF renamed to .txt

  if (isSpoofedBinary) {
    return {
      valid: false,
      error:
        "This file does not match plain text (.txt) content. Please upload a valid PDF, DOCX, or TXT resume.",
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

  const withProtocol = /^(www\.|[a-z]{2}\.)?linkedin\.com\//i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;

  try {
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();
    if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (
        (segments[0]?.toLowerCase() === "in" ||
          segments[0]?.toLowerCase() === "pub") &&
        segments[1]
      ) {
        const cleanSlug = decodeURIComponent(segments[1]).trim();
        if (cleanSlug) {
          return `https://www.linkedin.com/${segments[0].toLowerCase()}/${encodeURIComponent(cleanSlug)}`;
        }
      }
    }
  } catch {
    // Fall through to raw string for schema validation
  }

  return withProtocol;
}

export const linkedinUrlSchema = z
  .string()
  .trim()
  .min(1, "Please enter your LinkedIn profile URL.")
  .max(250, "LinkedIn URL must be 250 characters or fewer.")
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
      if (!isLinkedInHost) {
        return false;
      }

      const segments = parsed.pathname.split("/").filter(Boolean);
      const section = segments[0]?.toLowerCase();
      const slug = segments[1] ?? "";
      return (
        (section === "in" || section === "pub") &&
        slug.length >= 2 &&
        slug.length <= 120 &&
        /^[a-z0-9._%-]+$/i.test(slug)
      );
    } catch {
      return false;
    }
  }, "Please enter a valid LinkedIn profile URL (for example, https://www.linkedin.com/in/your-name).");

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

export const reviewedOnboardingSchema = workDetailsSchema
  .extend({
    fullName: z.string().trim().max(100, "Full name must be 100 characters or fewer.").optional(),
    email: z
      .string()
      .trim()
      .max(160, "Email must be 160 characters or fewer.")
      .refine(
        (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v),
        "Please enter a valid email address."
      )
      .optional(),
    countryCode: z.string().trim().max(8).optional(),
    phone: z.string().trim().max(30).optional(),
    location: z
      .string()
      .trim()
      .max(120, "Location must be 120 characters or fewer.")
      .optional(),
    about: z
      .string()
      .trim()
      .max(200, "About section must be 200 characters or fewer.")
      .optional(),
    websiteUrl: safeHttpUrlField.optional(),
    skills: z
      .array(
        z.object({
          id: z.string().trim().min(1),
          name: z.string().trim().min(1).max(50, "Skill name must be 50 characters or fewer."),
          featured: z.boolean(),
        })
      )
      .max(20, "You can save up to 20 skills.")
      .optional(),
    services: z
      .array(z.string().trim().min(1).max(60, "Service name must be 60 characters or fewer."))
      .max(12, "You can save up to 12 services.")
      .optional(),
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
  })
  .superRefine((data, ctx) => {
    if (data.phone && data.phone.trim()) {
      const phoneCheck = validateAndNormalizePhone({
        countryCode: data.countryCode,
        phone: data.phone,
      });
      if (!phoneCheck.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phone"],
          message: phoneCheck.message,
        });
      }
    }
  });

export type WorkDetailsInput = z.infer<typeof workDetailsSchema>;
export type ReviewedOnboardingInput = z.infer<typeof reviewedOnboardingSchema>;
