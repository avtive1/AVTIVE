import { z } from "zod";
import type { ResumeValidationResult } from "./onboarding.types";

export const MAX_RESUME_BYTES = 50 * 1024 * 1024;

export const ALLOWED_RESUME_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".pdf",
  ".mp4",
] as const;

export const ALLOWED_RESUME_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
  "video/mp4",
] as const;

const EXTENSION_TO_BADGE: Record<string, string> = {
  ".jpg": "IMG",
  ".jpeg": "IMG",
  ".png": "PNG",
  ".pdf": "PDF",
  ".mp4": "MP4",
};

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
 * Validates resume/media selection against Page 23 rules (JPEG, PNG, PDF, MP4 <= 50 MB).
 */
export function validateResumeFile(
  file: { name: string; size: number; type: string } | null | undefined
): ResumeValidationResult {
  if (!file) {
    return { ok: false, error: "Please select a file to continue." };
  }

  const lowerName = file.name.trim().toLowerCase();
  const matchedExt = ALLOWED_RESUME_EXTENSIONS.find((ext) =>
    lowerName.endsWith(ext)
  );
  const mimeAllowed = (ALLOWED_RESUME_MIME_TYPES as readonly string[]).includes(
    file.type.toLowerCase()
  );

  if (!matchedExt && !mimeAllowed) {
    return {
      ok: false,
      error: "Only JPEG, PNG, PDF, and MP4 files are supported.",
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
      error: "File exceeds the 50 MB maximum size limit.",
    };
  }

  const extensionLabel =
    (matchedExt && EXTENSION_TO_BADGE[matchedExt]) ||
    (file.type === "application/pdf"
      ? "PDF"
      : file.type === "video/mp4"
        ? "MP4"
        : "IMG");

  return {
    ok: true,
    file: {
      name: file.name,
      size: file.size,
      type: file.type,
      extensionLabel,
    },
  };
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

export const workDetailsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(120, "Title must be 120 characters or fewer"),
  organization: z
    .string()
    .trim()
    .min(1, "Organization is required")
    .max(160, "Organization must be 160 characters or fewer"),
});

export type WorkDetailsInput = z.infer<typeof workDetailsSchema>;
