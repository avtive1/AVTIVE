import { createWorker, OEM, type Worker } from "tesseract.js";
import { resolveLocalOcrAssets } from "@/features/onboarding/resume-ocr";

export type ExtractedBusinessCard = {
  name: string;
  title: string;
  company: string;
  email: string;
  phone: string;
  website: string;
  rawText: string;
};

export type CardOcrScanResult =
  | {
      ok: true;
      card: ExtractedBusinessCard;
    }
  | {
      ok: false;
      reason: "OCR_ASSETS_MISSING" | "OCR_TIMEOUT" | "OCR_EMPTY" | "OCR_ERROR";
      errorMessage: string;
    };

const CARD_OCR_TIMEOUT_MS = 20_000;

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_REGEX =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,5}/;
const WEBSITE_REGEX =
  /\b(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z]{2,})+(?:\/[^\s]*)?\b/i;

const TITLE_KEYWORDS =
  /\b(ceo|cto|cfo|coo|founder|co-founder|president|director|manager|engineer|developer|designer|architect|consultant|analyst|specialist|lead|head|vp|vice president|partner|associate|officer|coordinator|executive|strategist|sales|marketing|product)\b/i;

const COMPANY_SUFFIXES =
  /\b(inc\.?|llc\.?|ltd\.?|corp\.?|corporation|company|co\.?|studios?|labs?|technologies|tech|solutions|group|consulting|ventures|partners|agency|digital|systems|global|enterprise)\b/i;

/**
 * Conservatively parses structured business card contact fields from OCR text.
 * Never fabricates missing details; empty fields stay blank for user review.
 */
export function parseBusinessCardText(rawText: string): ExtractedBusinessCard {
  const normalizedLines = rawText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 2);

  const emailMatch = rawText.match(EMAIL_REGEX);
  const email = emailMatch ? emailMatch[0].toLowerCase() : "";

  let phone = "";
  for (const line of normalizedLines) {
    const cleaned = line.replace(EMAIL_REGEX, "");
    const match = cleaned.match(PHONE_REGEX);
    if (match) {
      const digits = match[0].replace(/\D/g, "");
      if (digits.length >= 7 && digits.length <= 15) {
        phone = match[0].trim();
        break;
      }
    }
  }

  let website = "";
  for (const line of normalizedLines) {
    const withoutEmail = line.replace(EMAIL_REGEX, "");
    const match = withoutEmail.match(WEBSITE_REGEX);
    if (match) {
      const candidate = match[0].trim();
      if (!candidate.includes("@")) {
        website = /^https?:\/\//i.test(candidate)
          ? candidate
          : `https://${candidate}`;
        break;
      }
    }
  }

  const nonContactLines = normalizedLines.filter((line) => {
    if (email && line.toLowerCase().includes(email)) return false;
    if (phone && line.includes(phone)) return false;
    if (
      website &&
      line.toLowerCase().includes(website.replace(/^https?:\/\//i, "").toLowerCase())
    ) {
      return false;
    }
    // Skip lines that are purely digits/punctuation or street addresses
    if (/^[\d\s\-()+.,/#]+$/.test(line)) return false;
    if (/\b(street|st\.|ave\.|avenue|road|rd\.|floor|suite|blvd|zip|box)\b/i.test(line)) {
      return false;
    }
    return true;
  });

  let name = "";
  let title = "";
  let company = "";

  // First pass: detect explicit job title & company suffix lines
  for (const line of nonContactLines) {
    if (!title && TITLE_KEYWORDS.test(line) && !COMPANY_SUFFIXES.test(line)) {
      title = line.slice(0, 100);
      continue;
    }
    if (!company && COMPANY_SUFFIXES.test(line)) {
      company = line.slice(0, 100);
      continue;
    }
  }

  // Detect person's name: prefer 2–4 alphabetic words near the top that aren't title/company
  for (const line of nonContactLines) {
    if (line === title || line === company) continue;
    const words = line.split(/\s+/);
    const looksLikePersonName =
      words.length >= 2 &&
      words.length <= 4 &&
      words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w)) &&
      !TITLE_KEYWORDS.test(line) &&
      !COMPANY_SUFFIXES.test(line);
    if (looksLikePersonName) {
      name = line.slice(0, 100);
      break;
    }
  }

  // Fallback for remaining lines if company or name is still unassigned
  for (const line of nonContactLines) {
    if (line === name || line === title || line === company) continue;
    if (!name && line.length <= 60 && /^[A-Za-z\s.'-]+$/.test(line)) {
      name = line;
    } else if (!company && line.length <= 80) {
      company = line;
    }
  }

  return {
    name,
    title,
    company,
    email,
    phone,
    website,
    rawText: rawText.trim(),
  };
}

/**
 * Generates a deterministic deduplication key for scanned business cards so
 * scanning the same card twice does not silently create duplicate connections.
 */
export function buildCardScanDedupeKey(input: {
  email?: string | null;
  phone?: string | null;
  name: string;
  company?: string | null;
}): string {
  const email = (input.email ?? "").trim().toLowerCase();
  if (email) return `card_scan:email:${email}`;

  const phoneDigits = (input.phone ?? "").replace(/\D/g, "");
  if (phoneDigits.length >= 7) return `card_scan:phone:${phoneDigits}`;

  const cleanName = input.name.trim().toLowerCase().replace(/\s+/g, " ");
  const cleanCompany = (input.company ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return `card_scan:name:${cleanName}|${cleanCompany}`;
}

/**
 * Runs local self-hosted tesseract.js OCR on an uploaded business card image buffer
 * (PNG, JPEG, or WebP) without sending contact card photos to external APIs.
 */
export async function scanBusinessCardImageBuffer(
  imageBuffer: Buffer,
  options?: { timeoutMs?: number }
): Promise<CardOcrScanResult> {
  const assets = resolveLocalOcrAssets();
  if (!assets) {
    return {
      ok: false,
      reason: "OCR_ASSETS_MISSING",
      errorMessage:
        "Local OCR engine assets are unavailable in this runtime. You can still enter the contact details manually below.",
    };
  }

  const timeoutMs = options?.timeoutMs ?? CARD_OCR_TIMEOUT_MS;
  let worker: Worker | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

  const runOcr = async (): Promise<string> => {
    worker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: assets.langPath,
      workerPath: assets.workerPath,
      gzip: true,
      cacheMethod: "none",
      logger: () => {},
    });
    const result = await worker.recognize(imageBuffer);
    return (result?.data?.text ?? "").trim();
  };

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => reject(new Error("OCR_TIMEOUT")), timeoutMs);
    });

    const rawText = await Promise.race([runOcr(), timeoutPromise]);
    if (!rawText || rawText.replace(/\s+/g, "").length < 3) {
      return {
        ok: false,
        reason: "OCR_EMPTY",
        errorMessage:
          "No readable text was detected on this image. Try a clearer, well-lit photo or enter the contact manually.",
      };
    }

    return {
      ok: true,
      card: parseBusinessCardText(rawText),
    };
  } catch (error) {
    if (error instanceof Error && error.message === "OCR_TIMEOUT") {
      return {
        ok: false,
        reason: "OCR_TIMEOUT",
        errorMessage:
          "Card scanning timed out. Please retry with a smaller or clearer image, or enter the contact manually.",
      };
    }

    return {
      ok: false,
      reason: "OCR_ERROR",
      errorMessage:
        "Could not read text from this image. Try another photo (JPG/PNG/WebP) or enter details manually.",
    };
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    if (worker) {
      await (worker as Worker).terminate().catch(() => {});
    }
  }
}
