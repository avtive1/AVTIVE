import mammoth from "mammoth";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import {
  extractLinks,
  extractText,
  extractTextItems,
  getDocumentProxy,
  type StructuredTextItem,
} from "unpdf";
export { parseLocationParts } from "@/lib/location/location-utils";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
  ParsedResumeData,
  ResumeDocumentType,
  ResumeExtractionMethod,
} from "./onboarding.types";
import { extractOcrTextFromPdfImages } from "./resume-ocr";

export const MAX_RESUME_PAGES = 15;

export type ResumeParseErrorCode =
  | "EMPTY_FILE"
  | "TOO_MANY_PAGES"
  | "SCANNED_PDF"
  | "OCR_FAILED"
  | "ENCRYPTED_PDF"
  | "UNREADABLE_FILE"
  | "NOT_A_RESUME"
  | "AMBIGUOUS_RESUME";

export const NOT_A_RESUME_ERROR_MESSAGE =
  "This document doesn't appear to be a resume or CV. Please upload your professional resume.";

export type ResumeDocumentAssessment = {
  isResume: boolean;
  status: "valid" | "not_resume" | "ambiguous";
  score: number;
  positiveSignals: string[];
  negativeSignals: string[];
  reason?: string;
};

export type ResumeExtractionResult = {
  text: string;
  method: ResumeExtractionMethod;
  pagesProcessed: number;
  totalPages: number;
  links: string[];
  warnings: string[];
};

export class ResumeParseError extends Error {
  readonly code: ResumeParseErrorCode;

  constructor(code: ResumeParseErrorCode, message: string) {
    super(message);
    this.name = "ResumeParseError";
    this.code = code;
  }
}

const SECTION_HEADING_STOPWORDS = new Set([
  "resume",
  "cv",
  "curriculum vitae",
  "profile",
  "about",
  "about me",
  "summary",
  "professional summary",
  "career summary",
  "objective",
  "career objective",
  "experience",
  "work experience",
  "professional experience",
  "employment",
  "employment history",
  "work history",
  "education",
  "academic background",
  "qualifications",
  "skills",
  "technical skills",
  "core competencies",
  "competencies",
  "services",
  "projects",
  "selected projects",
  "portfolio",
  "certifications",
  "awards",
  "languages",
  "references",
  "contact",
  "contact information",
  "personal information",
  "personal details",
  "details",
]);

const KNOWN_SOCIAL_HOSTS: { match: RegExp; platform: string }[] = [
  { match: /(?:^|\.)linkedin\.com$/i, platform: "linkedin" },
  { match: /(?:^|\.)github\.com$/i, platform: "github" },
  { match: /(?:^|\.)twitter\.com$/i, platform: "twitter" },
  { match: /(?:^|\.)x\.com$/i, platform: "twitter" },
  { match: /(?:^|\.)instagram\.com$/i, platform: "instagram" },
  { match: /(?:^|\.)facebook\.com$/i, platform: "facebook" },
  { match: /(?:^|\.)behance\.net$/i, platform: "behance" },
  { match: /(?:^|\.)dribbble\.com$/i, platform: "dribbble" },
  { match: /(?:^|\.)pinterest\.com$/i, platform: "pinterest" },
];

const PORTFOLIO_HOSTS = [
  "behance.net",
  "dribbble.com",
  "github.io",
  "figma.com",
  "notion.site",
  "read.cv",
];

const SCANNER_WATERMARK_PATTERN =
  /\b(?:scanned\s+(?:with|by)\s+camscanner|camscanner|created\s+with\s+(?:smallpdf|ilovepdf|pdfescape|sejda)|smallpdf|ilovepdf)\b/gi;

const KNOWN_COUNTRIES = new Set([
  "afghanistan",
  "argentina",
  "australia",
  "austria",
  "bahrain",
  "bangladesh",
  "belgium",
  "brazil",
  "canada",
  "chile",
  "china",
  "colombia",
  "czech republic",
  "czechia",
  "denmark",
  "egypt",
  "finland",
  "france",
  "germany",
  "ghana",
  "greece",
  "hong kong",
  "hungary",
  "india",
  "indonesia",
  "iran",
  "iraq",
  "ireland",
  "israel",
  "italy",
  "japan",
  "jordan",
  "kazakhstan",
  "kenya",
  "kuwait",
  "lebanon",
  "luxembourg",
  "malaysia",
  "mexico",
  "morocco",
  "nepal",
  "netherlands",
  "new zealand",
  "nigeria",
  "norway",
  "oman",
  "pakistan",
  "philippines",
  "poland",
  "portugal",
  "qatar",
  "romania",
  "russia",
  "saudi arabia",
  "ksa",
  "scotland",
  "singapore",
  "south africa",
  "south korea",
  "korea",
  "spain",
  "sri lanka",
  "sweden",
  "switzerland",
  "taiwan",
  "thailand",
  "turkey",
  "türkiye",
  "uae",
  "united arab emirates",
  "uk",
  "united kingdom",
  "great britain",
  "england",
  "usa",
  "us",
  "u.s.",
  "u.s.a.",
  "united states",
  "united states of america",
  "vietnam",
]);

const KNOWN_REGIONS_AND_STATES = new Set([
  // US states
  "al", "ak", "az", "ar", "ca", "co", "ct", "de", "fl", "ga", "hi", "id", "il",
  "in", "ia", "ks", "ky", "la", "me", "md", "ma", "mi", "mn", "ms", "mo", "mt",
  "ne", "nv", "nh", "nj", "nm", "ny", "nc", "nd", "oh", "ok", "or", "pa", "ri",
  "sc", "sd", "tn", "tx", "ut", "vt", "va", "wa", "wv", "wi", "wy", "dc",
  // CA provinces
  "ab", "bc", "mb", "nb", "nl", "ns", "nt", "nu", "on", "pe", "qc", "sk", "yt",
  // Common province/state full names
  "punjab", "sindh", "balochistan", "khyber pakhtunkhwa", "kpk", "ict",
  "california", "texas", "florida", "new york", "illinois", "washington",
  "massachusetts", "colorado", "georgia", "virginia", "ontario", "quebec",
  "british columbia", "alberta", "maharashtra", "karnataka", "delhi", "tamil nadu",
  "telangana", "gujarat", "dubai", "abu dhabi", "sharjah", "riyadh", "jeddah",
  "england", "scotland", "wales", "bavaria", "greater london",
]);

const KNOWN_MAJOR_CITIES = new Set([
  "islamabad", "lahore", "karachi", "rawalpindi", "faisalabad", "multan",
  "peshawar", "quetta", "sialkot", "gujranwala", "hyderabad", "dubai",
  "abu dhabi", "sharjah", "london", "manchester", "birmingham", "edinburgh",
  "new york", "san francisco", "los angeles", "chicago", "seattle", "austin",
  "boston", "miami", "denver", "toronto", "vancouver", "montreal", "ottawa",
  "berlin", "munich", "hamburg", "paris", "amsterdam", "zurich", "stockholm",
  "madrid", "barcelona", "milan", "rome", "dublin", "istanbul", "ankara",
  "riyadh", "jeddah", "doha", "manama", "muscat", "kuwait city", "singapore",
  "kuala lumpur", "mumbai", "bangalore", "bengaluru", "new delhi", "delhi",
  "pune", "chennai", "noida", "gurgaon", "gurugram", "dhaka", "colombo",
  "sydney", "melbourne", "brisbane", "auckland", "cairo", "amman", "nairobi",
  "lagos", "cape town", "johannesburg", "tokyo", "seoul", "jakarta", "manila",
  "bangkok", "hong kong",
]);

function groupItemsIntoLines(items: StructuredTextItem[]): string[] {
  const usable = items.filter((item) => item.str && item.str.trim().length > 0);
  if (usable.length === 0) return [];

  const sorted = [...usable].sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > 3.5) return dy;
    return a.x - b.x;
  });

  const rows: { y: number; items: StructuredTextItem[] }[] = [];
  for (const item of sorted) {
    const existing = rows.find((row) => Math.abs(row.y - item.y) <= 3.5);
    if (existing) {
      existing.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => {
      const ordered = [...row.items].sort((a, b) => a.x - b.x);
      let line = "";
      let prevEnd = ordered[0].x;
      for (const part of ordered) {
        const gap = part.x - prevEnd;
        if (line.length > 0) {
          line += gap > 14 ? " | " : gap > 1.5 && !line.endsWith(" ") && !part.str.startsWith(" ") ? " " : "";
        }
        line += part.str;
        prevEnd = Math.max(prevEnd, part.x + Math.max(0, part.width));
      }
      return line.replace(/\s+/g, " ").trim();
    })
    .filter(Boolean);
}

/**
 * Reconstructs readable line breaks and two-column reading order from PDF text items.
 * Detects a clear persistent vertical gutter between left and right columns so sidebar
 * contact info never merges horizontally into main experience lines.
 */
function reconstructPageLinesFromTextItems(items: StructuredTextItem[]): string[] {
  const usable = items.filter((item) => item.str && item.str.trim().length > 0);
  if (usable.length < 4) {
    return groupItemsIntoLines(usable);
  }

  const maxRight = Math.max(...usable.map((it) => it.x + Math.max(0, it.width)));
  const minLeft = Math.min(...usable.map((it) => it.x));
  const span = maxRight - minLeft;

  if (span > 260) {
    // Search for the widest clear horizontal gutter in the middle band (28%..58%)
    let bestSplit: number | null = null;
    let bestGutter = 0;

    for (let frac = 0.28; frac <= 0.58; frac += 0.02) {
      const splitX = minLeft + span * frac;
      const crossing = usable.filter(
        (it) => it.x < splitX - 2 && it.x + Math.max(0, it.width) > splitX + 2
      );
      if (crossing.length > 1) continue;

      const leftItems = usable.filter(
        (it) => it.x + Math.max(0, it.width) <= splitX + 2
      );
      const rightItems = usable.filter((it) => it.x >= splitX - 2);
      if (leftItems.length < 4 || rightItems.length < 4) continue;

      // Ensure both columns actually span multiple rows vertically (true column layout)
      const leftRows = new Set(leftItems.map((it) => Math.round(it.y / 6))).size;
      const rightRows = new Set(rightItems.map((it) => Math.round(it.y / 6))).size;
      if (leftRows < 3 || rightRows < 3) continue;

      const rightMinX = Math.min(...rightItems.map((it) => it.x));
      const leftMaxX = Math.max(...leftItems.map((it) => it.x + Math.max(0, it.width)));
      const gutter = rightMinX - leftMaxX;
      if (gutter >= 18 && gutter > bestGutter) {
        bestGutter = gutter;
        bestSplit = (leftMaxX + rightMinX) / 2;
      }
    }

    if (bestSplit !== null) {
      const leftCol = usable.filter((it) => it.x + Math.max(0, it.width) / 2 < bestSplit!);
      const rightCol = usable.filter((it) => it.x + Math.max(0, it.width) / 2 >= bestSplit!);
      return [
        ...groupItemsIntoLines(leftCol),
        ...groupItemsIntoLines(rightCol),
      ];
    }
  }

  return groupItemsIntoLines(usable);
}

/**
 * Evaluates whether natively extracted PDF text is sufficient or whether OCR fallback
 * should run (catches empty scans, scanner watermarks, CID/glyph corruption, partial
 * text layers, and hybrid PDFs with incomplete core resume fields).
 */
export function assessNativePdfTextQuality(
  rawText: string,
  options?: {
    parsed?: ParsedResumeData;
    hasEmbeddedImages?: boolean;
  }
): {
  needsOcr: boolean;
  reason: string | null;
} {
  const withoutWatermarks = rawText
    .replace(SCANNER_WATERMARK_PATTERN, " ")
    .trim();
  const alnum = withoutWatermarks.replace(/[^a-zA-Z0-9]/g, "");

  if (alnum.length < 25) {
    return { needsOcr: true, reason: "insufficient_text" };
  }

  const replacementChars = (rawText.match(/\uFFFD/g) ?? []).length;
  if (replacementChars >= 4 || replacementChars / Math.max(1, rawText.length) > 0.04) {
    return { needsOcr: true, reason: "replacement_glyphs" };
  }

  const cidTokens = (rawText.match(/\(cid:\d+\)/gi) ?? []).length;
  if (cidTokens >= 3) {
    return { needsOcr: true, reason: "cid_encoding_corruption" };
  }

  const nonWs = withoutWatermarks.replace(/\s+/g, "");
  const weirdChars = withoutWatermarks.replace(/[a-zA-Z0-9\s.,;:!?@#$%&*()[\]{}'"`~_+=\-–—/\\|<>•▪◦·]/g, "");
  if (nonWs.length > 0 && weirdChars.length / nonWs.length > 0.18) {
    return { needsOcr: true, reason: "symbol_corruption" };
  }

  const words = withoutWatermarks.split(/\s+/).filter(Boolean);
  if (words.length >= 12) {
    const avgWordLen =
      words.reduce((sum, w) => sum + w.replace(/[^a-zA-Z0-9]/g, "").length, 0) /
      words.length;
    if (avgWordLen < 2.1) {
      return { needsOcr: true, reason: "fragmented_text" };
    }
  }

  // Sparse text that lacks both contact info and any resume section marker is likely
  // a scanned PDF carrying only a tiny header/footer text layer. Skip unnecessary OCR
  // when we positively know the PDF has zero embedded raster images.
  const hasEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(
    withoutWatermarks
  );
  const hasSection = RESUME_SECTION_DETECTORS.some((d) =>
    d.pattern.test(withoutWatermarks)
  );
  if (
    alnum.length < 80 &&
    !hasEmail &&
    !hasSection &&
    options?.hasEmbeddedImages !== false
  ) {
    return { needsOcr: true, reason: "sparse_unstructured_text" };
  }

  // Field-level completeness check catches hybrid PDFs where native text has a valid
  // heading/email or >25 chars but the actual role, company, location, or body are scanned.
  if (options?.parsed) {
    const p = options.parsed;
    const coreCount = [
      p.fullName,
      p.email,
      p.phone,
      p.location ?? "",
      p.jobTitle,
      p.organization,
    ].filter((v) => v.trim().length > 0).length;

    const missingRoleAndOrg = !p.jobTitle.trim() && !p.organization.trim();

    if (options.hasEmbeddedImages && coreCount < 4) {
      return { needsOcr: true, reason: "hybrid_incomplete_fields" };
    }

    if (
      options.hasEmbeddedImages !== false &&
      coreCount < 3 &&
      alnum.length < 220
    ) {
      return { needsOcr: true, reason: "incomplete_core_fields" };
    }

    if (options.hasEmbeddedImages && missingRoleAndOrg && p.skills.length === 0) {
      return { needsOcr: true, reason: "hybrid_missing_body" };
    }
  }

  return { needsOcr: false, reason: null };
}

function countCoreFields(parsed: ParsedResumeData): number {
  return [
    parsed.fullName,
    parsed.email,
    parsed.phone,
    parsed.location ?? "",
    parsed.jobTitle,
    parsed.organization,
  ].filter((v) => v.trim().length > 0).length;
}

function scoreParsedResumeCandidate(
  text: string,
  parsed: ParsedResumeData,
  method: ResumeExtractionMethod
): number {
  const coreFields = countCoreFields(parsed);
  const assessment = assessResumeDocument(text, parsed, method);
  const richBonus =
    (parsed.skills.length > 0 ? 3 : 0) +
    (parsed.about.trim() ? 2 : 0) +
    (parsed.services.length > 0 ? 1 : 0) +
    (parsed.socialLinks.length > 0 ? 1 : 0);
  const coreWeights =
    (parsed.fullName.trim() ? 10 : 0) +
    (parsed.email.trim() ? 12 : 0) +
    ((parsed.location ?? "").trim() ? 10 : 0) +
    (parsed.jobTitle.trim() ? 10 : 0) +
    (parsed.organization.trim() ? 10 : 0) +
    (parsed.phone.trim() ? 6 : 0);
  const validityBonus = assessment.isResume ? 20 : 0;
  return validityBonus + coreWeights + coreFields * 4 + richBonus + Math.min(8, assessment.score);
}

/**
 * Fast non-decoding check for embedded raster image XObjects in the first few pages
 * so hybrid PDFs (vector text + scanned images) trigger field-level OCR reliably.
 */
async function detectEmbeddedImagesInPdf(
  pdfProxy: Awaited<ReturnType<typeof getDocumentProxy>>,
  maxPagesToInspect: number
): Promise<boolean> {
  const pages = Math.max(0, Math.min(pdfProxy.numPages ?? 0, maxPagesToInspect));
  if (pages === 0) return false;
  // Standard PDF.js OPS codes for image painting: paintImageXObject=85, paintInlineImageXObject=86, paintImageMaskXObject=83
  const IMAGE_OPS = new Set([83, 85, 86, 87, 88]);
  for (let p = 1; p <= pages; p += 1) {
    try {
      const page = await pdfProxy.getPage(p);
      const opList = await page.getOperatorList();
      if (opList?.fnArray?.some((op: number) => IMAGE_OPS.has(op))) {
        return true;
      }
    } catch {
      // Non-fatal: continue without image hint
    }
  }
  return false;
}

function mergeTextWithoutDuplicates(primaryText: string, secondaryText: string): string {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const source of [primaryText, secondaryText]) {
    for (const rawLine of source.split(/\r?\n/)) {
      const cleaned = rawLine.replace(/\s+/g, " ").trim();
      if (!cleaned) continue;
      if (SCANNER_WATERMARK_PATTERN.test(cleaned)) {
        SCANNER_WATERMARK_PATTERN.lastIndex = 0;
        const stripped = cleaned.replace(SCANNER_WATERMARK_PATTERN, "").trim();
        if (stripped.length < 3) continue;
      }
      SCANNER_WATERMARK_PATTERN.lastIndex = 0;
      const key = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
    }
  }

  return out.join("\n").trim();
}

/**
 * Extracts raw plain text, hyperlinks, and self-hosted OCR fallback (when PDF text is missing,
 * sparse, watermark-only, or corrupted) locally with zero external AI calls.
 */
export async function extractResumeContentFromBuffer(
  buffer: Buffer,
  fileType: ResumeDocumentType
): Promise<ResumeExtractionResult> {
  if (!buffer || buffer.byteLength === 0) {
    throw new ResumeParseError(
      "EMPTY_FILE",
      "The uploaded resume file is empty."
    );
  }

  if (fileType === "TXT") {
    const decoded = buffer.toString("utf8").replace(/\u0000/g, "").trim();
    if (!decoded || decoded.replace(/\s+/g, "").length < 10) {
      throw new ResumeParseError(
        "EMPTY_FILE",
        "The uploaded text file contains no readable resume content."
      );
    }
    return {
      text: decoded,
      method: "txt",
      pagesProcessed: 1,
      totalPages: 1,
      links: [],
      warnings: [],
    };
  }

  if (fileType === "DOCX") {
    try {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value ?? "").trim();
      if (text.replace(/[^a-zA-Z0-9]/g, "").length < 15) {
        throw new ResumeParseError(
          "EMPTY_FILE",
          "No readable text was found inside this DOCX file."
        );
      }
      return {
        text,
        method: "docx",
        pagesProcessed: 1,
        totalPages: 1,
        links: [],
        warnings: [],
      };
    } catch (error) {
      if (error instanceof ResumeParseError) throw error;
      throw new ResumeParseError(
        "UNREADABLE_FILE",
        "Could not read this DOCX file. Make sure it is a valid, uncorrupted Word document."
      );
    }
  }

  // PDF extraction via unpdf (single document proxy + resilient fallback + layout-aware text + OCR)
  let pdfProxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    const isPasswordError = (err: unknown): boolean => {
      const message = err instanceof Error ? err.message.toLowerCase() : "";
      const name = err instanceof Error ? err.name.toLowerCase() : "";
      return (
        name.includes("password") ||
        message.includes("password") ||
        message.includes("encrypted")
      );
    };

    const isInvalidPdfError = (err: unknown): boolean => {
      const name = err instanceof Error ? err.name.toLowerCase() : "";
      return name.includes("invalidpdf");
    };

    const startedAt = Date.now();

    try {
      pdfProxy = await getDocumentProxy(new Uint8Array(buffer));
    } catch (primaryOpenErr) {
      if (isPasswordError(primaryOpenErr) || isInvalidPdfError(primaryOpenErr)) {
        throw primaryOpenErr;
      }
      // Retry with serverless-safe defaults when pdfjs-dist font/CMap/WASM assets
      // cannot be loaded in the deployment runtime (e.g., ENOENT or WASM init failure).
      console.warn("[resume-parser] retrying PDF open with serverless fallback", {
        errorName: primaryOpenErr instanceof Error ? primaryOpenErr.name : "UnknownError",
      });
      pdfProxy = await getDocumentProxy(new Uint8Array(buffer), {
        useSystemFonts: true,
        useWasm: false,
        disableFontFace: true,
        standardFontDataUrl: undefined,
        cMapUrl: undefined,
        wasmUrl: undefined,
      });
    }

    const totalPages = pdfProxy.numPages ?? 0;
    if (totalPages === 0) {
      throw new ResumeParseError(
        "EMPTY_FILE",
        "No readable pages were found inside this PDF."
      );
    }

    const pagesProcessed = Math.min(totalPages, MAX_RESUME_PAGES);
    const pageWindow = Array.from(
      { length: pagesProcessed },
      (_, idx) => idx + 1
    );
    let combined = "";

    // Prefer coordinate-aware extraction so two-column layouts and line breaks stay clean.
    try {
      const structured = await extractTextItems(pdfProxy, {
        pages: pageWindow,
      });
      const reconstructedPages = structured.items
        .map((pageItems) => reconstructPageLinesFromTextItems(pageItems).join("\n"))
        .filter(Boolean);
      combined = reconstructedPages.join("\n").trim();
    } catch (layoutErr) {
      console.warn("[resume-parser] extractTextItems failed; falling back to extractText", {
        errorName: layoutErr instanceof Error ? layoutErr.name : "UnknownError",
      });
    }

    if (!combined) {
      const fallback = await extractText(pdfProxy, {
        pages: pageWindow,
        mergePages: false,
      });
      combined = fallback.text.join("\n").trim();
    }

    const warnings: string[] = [];
    if (totalPages > MAX_RESUME_PAGES) {
      warnings.push(
        `This PDF has ${totalPages} pages. Only the first ${MAX_RESUME_PAGES} pages were processed.`
      );
    }

    const annotationLinks = await extractLinks(pdfProxy, {
      pages: pageWindow,
    })
      .then((res) =>
        res.links.flat().filter((url) => /^https?:\/\//i.test(url))
      )
      .catch(() => [] as string[]);

    const nativeParsedResult = parseResumeText(combined, { annotationLinks });
    const hasEmbeddedImages = await detectEmbeddedImagesInPdf(
      pdfProxy,
      Math.min(pagesProcessed, 3)
    );
    const quality = assessNativePdfTextQuality(combined, {
      parsed: nativeParsedResult.parsed,
      hasEmbeddedImages,
    });
    const alnumCount = combined.replace(/[^a-zA-Z0-9]/g, "").length;
    const softFallbackAllowed =
      alnumCount >= 25 &&
      (quality.reason === "sparse_unstructured_text" ||
        quality.reason === "incomplete_core_fields" ||
        quality.reason === "hybrid_incomplete_fields" ||
        quality.reason === "hybrid_missing_body");

    if (totalPages >= 1 && quality.needsOcr) {
      const ocrResult = await extractOcrTextFromPdfImages(buffer, pagesProcessed, {
        pdfProxy,
      });

      if (!ocrResult.ok) {
        if (softFallbackAllowed) {
          console.info("[resume-parser] extraction complete", {
            stage: "native_soft_fallback",
            method: "text",
            ocrReason: quality.reason,
            totalPages,
            pagesProcessed,
            nativeCharCount: combined.length,
            ocrCharCount: 0,
            hasEmbeddedImages,
            extractedFieldCount: nativeParsedResult.extractedFieldCount,
            durationMs: Date.now() - startedAt,
          });
          return {
            text: combined,
            method: "text",
            pagesProcessed,
            totalPages,
            links: annotationLinks,
            warnings,
          };
        }

        if (ocrResult.reason === "NO_RASTER_IMAGES") {
          throw new ResumeParseError("SCANNED_PDF", ocrResult.errorMessage);
        }
        throw new ResumeParseError("OCR_FAILED", ocrResult.errorMessage);
      }

      const ocrAlnumCount = ocrResult.text.replace(/[^a-zA-Z0-9]/g, "").length;
      if (ocrAlnumCount < 20) {
        if (softFallbackAllowed) {
          return {
            text: combined,
            method: "text",
            pagesProcessed,
            totalPages,
            links: annotationLinks,
            warnings,
          };
        }
        // Blank text-only PDFs (no embedded raster images) produce empty OCR text;
        // surface SCANNED_PDF so callers know the PDF contained no readable content.
        if (ocrResult.embeddedImageCount === 0) {
          throw new ResumeParseError(
            "SCANNED_PDF",
            "This PDF appears blank or does not contain readable text. Please upload a valid PDF/DOCX resume or enter your details manually."
          );
        }
        throw new ResumeParseError(
          "OCR_FAILED",
          "Local OCR could not extract readable text from the scanned PDF images. Please upload a clearer scan, a text-based PDF/DOCX, or enter your details manually."
        );
      }

      const canMergeNative =
        alnumCount >= 25 &&
        quality.reason !== "cid_encoding_corruption" &&
        quality.reason !== "replacement_glyphs" &&
        quality.reason !== "symbol_corruption" &&
        quality.reason !== "fragmented_text";

      const mergedText = canMergeNative
        ? mergeTextWithoutDuplicates(combined, ocrResult.text)
        : ocrResult.text;

      // Compare parsed quality across native-only, OCR-only, and merged text so
      // hybrid PDFs recover maximum accurate fields without corrupting clean native text.
      const ocrParsedResult = parseResumeText(ocrResult.text, { annotationLinks });
      const mergedParsedResult = canMergeNative
        ? parseResumeText(mergedText, { annotationLinks })
        : ocrParsedResult;

      const nativeScore = softFallbackAllowed
        ? scoreParsedResumeCandidate(combined, nativeParsedResult.parsed, "text")
        : -1;
      const ocrScore = scoreParsedResumeCandidate(
        ocrResult.text,
        ocrParsedResult.parsed,
        "ocr"
      );
      const mergedScore = scoreParsedResumeCandidate(
        mergedText,
        mergedParsedResult.parsed,
        "ocr"
      );

      if (
        softFallbackAllowed &&
        nativeScore > ocrScore &&
        nativeScore > mergedScore
      ) {
        console.info("[resume-parser] extraction complete", {
          stage: "native_preferred_over_ocr",
          method: "text",
          ocrReason: quality.reason,
          totalPages,
          pagesProcessed,
          nativeCharCount: combined.length,
          ocrCharCount: ocrResult.text.length,
          ocrConfidence: ocrResult.averageConfidence,
          embeddedImageCount: ocrResult.embeddedImageCount,
          renderedPagesCount: ocrResult.renderedPagesCount,
          renderedDimensions: ocrResult.diagnostics.renderedDimensions,
          extractedFieldCount: nativeParsedResult.extractedFieldCount,
          durationMs: Date.now() - startedAt,
        });
        return {
          text: combined,
          method: "text",
          pagesProcessed,
          totalPages,
          links: annotationLinks,
          warnings,
        };
      }

      const bestText =
        mergedScore >= ocrScore ? mergedText : ocrResult.text;
      const bestParsed =
        mergedScore >= ocrScore ? mergedParsedResult : ocrParsedResult;

      if (totalPages > ocrResult.pagesProcessed && totalPages <= MAX_RESUME_PAGES) {
        warnings.push(
          `Local OCR processed the first ${ocrResult.pagesProcessed} of ${totalPages} scanned pages to stay within processing limits.`
        );
      }

      warnings.push(
        `Scanned PDF detected: extracted text locally using on-device OCR across ${ocrResult.pagesProcessed} page${ocrResult.pagesProcessed === 1 ? "" : "s"}. Review all fields before saving.`
      );

      console.info("[resume-parser] extraction complete", {
        stage: "ocr_selected",
        method: "ocr",
        ocrReason: quality.reason,
        selectedSource: mergedScore >= ocrScore ? "merged" : "ocr_only",
        totalPages,
        pagesProcessed: ocrResult.pagesProcessed,
        nativeCharCount: combined.length,
        ocrCharCount: ocrResult.text.length,
        ocrConfidence: ocrResult.averageConfidence,
        embeddedImageCount: ocrResult.embeddedImageCount,
        renderedPagesCount: ocrResult.renderedPagesCount,
        renderedDimensions: ocrResult.diagnostics.renderedDimensions,
        extractedFieldCount: bestParsed.extractedFieldCount,
        durationMs: Date.now() - startedAt,
      });

      return {
        text: bestText,
        method: "ocr",
        pagesProcessed: ocrResult.pagesProcessed,
        totalPages,
        links: annotationLinks,
        warnings,
      };
    }

    if (alnumCount < 15) {
      throw new ResumeParseError(
        "EMPTY_FILE",
        "No readable text could be extracted from this PDF."
      );
    }

    console.info("[resume-parser] extraction complete", {
      stage: "native_text",
      method: "text",
      totalPages,
      pagesProcessed,
      nativeCharCount: combined.length,
      ocrCharCount: 0,
      hasEmbeddedImages,
      extractedFieldCount: nativeParsedResult.extractedFieldCount,
      durationMs: Date.now() - startedAt,
    });

    return {
      text: combined,
      method: "text",
      pagesProcessed,
      totalPages,
      links: annotationLinks,
      warnings,
    };
  } catch (error) {
    if (error instanceof ResumeParseError) throw error;

    const message = error instanceof Error ? error.message.toLowerCase() : "";
    const name = error instanceof Error ? error.name.toLowerCase() : "";

    if (
      name.includes("password") ||
      message.includes("password") ||
      message.includes("encrypted")
    ) {
      throw new ResumeParseError(
        "ENCRYPTED_PDF",
        "This PDF is password-protected and cannot be parsed. Upload an unlocked copy or enter your details manually."
      );
    }

    console.error("[resume-parser] PDF parse failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    throw new ResumeParseError(
      "UNREADABLE_FILE",
      "Could not parse this PDF file. Try another PDF/DOCX file or enter your details manually."
    );
  } finally {
    if (pdfProxy) {
      await pdfProxy.loadingTask.destroy().catch(() => {});
    }
  }
}

/**
 * Extracts raw plain text locally from PDF, DOCX, or TXT buffers with zero external AI calls.
 */
export async function extractTextFromResumeBuffer(
  buffer: Buffer,
  fileType: ResumeDocumentType
): Promise<string> {
  const result = await extractResumeContentFromBuffer(buffer, fileType);
  return result.text;
}

function cleanLine(value: string): string {
  return value
    .replace(/\b(?:Ul|U1|U\||U)\s*\/\s*(?:UX|JUX|IUX)\b/g, "UI/UX")
    .replace(/\bUI\s*\/\s*(?:Ul|U1|U\||JUX|IUX)\b/g, "UI/UX")
    .replace(/\s+/g, " ")
    .trim();
}

const INVALID_EMAIL_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "svg", "pdf", "docx", "doc", "txt", "zip",
]);

function isValidExtractedEmail(candidate: string): boolean {
  const clean = candidate.trim().toLowerCase();
  if (clean.length < 6 || clean.length > 160) return false;
  if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,15}$/.test(clean)) {
    return false;
  }
  const tld = clean.slice(clean.lastIndexOf(".") + 1);
  if (INVALID_EMAIL_EXTENSIONS.has(tld)) return false;
  const [local, domain] = clean.split("@");
  if (!local || !domain || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return false;
  }
  return true;
}

function extractEmail(text: string): string {
  const stripped = text.replace(/\bmailto:\s*/gi, " ");

  // Pass 1: Standard clean email match
  const directMatches =
    stripped.match(/\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,15})\b/g) ?? [];
  for (const raw of directMatches) {
    const normalized = raw.replace(/^[.,;:]+|[.,;:]+$/g, "").toLowerCase();
    if (isValidExtractedEmail(normalized)) {
      return normalized;
    }
  }

  // Pass 2: Recover confident OCR spacing/punctuation errors (horizontal whitespace only)
  const ocrPattern =
    /\b([A-Za-z0-9._%+-]+)[ \t]*(?:@|\[at\]|\(at\))[ \t]*([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)[ \t]*[.,][ \t]*([A-Za-z]{2,12})\b/gi;
  let match: RegExpExecArray | null;
  while ((match = ocrPattern.exec(stripped)) !== null) {
    const candidate = `${match[1]}@${match[2]}.${match[3]}`.toLowerCase();
    if (isValidExtractedEmail(candidate)) {
      return candidate;
    }
  }

  return "";
}

function extractPhone(text: string): { countryCode: string; phone: string } {
  const candidates =
    text.match(
      /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])?\d{3,4}[\s.-]?\d{3,4}(?:[\s.-]?\d{2,4})?/g
    ) ?? [];

  for (const raw of candidates) {
    const trimmed = raw.trim();
    if (/^\d{4}\s*[-–]\s*\d{4}$/.test(trimmed)) continue;
    const digits = trimmed.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) continue;

    if (trimmed.startsWith("+")) {
      const parsed = parsePhoneNumberFromString(trimmed);
      if (parsed && parsed.isPossible() && parsed.countryCallingCode) {
        const countryCode = `+${parsed.countryCallingCode}`;
        const intl = parsed.formatInternational();
        const subscriber = intl.startsWith(countryCode)
          ? cleanLine(intl.slice(countryCode.length))
          : parsed.nationalNumber;
        return {
          countryCode,
          phone: subscriber,
        };
      }
      const ccMatch = trimmed.match(/^(\+\d{1,3})[\s.-]+(.+)$/);
      if (ccMatch) {
        return {
          countryCode: ccMatch[1],
          phone: cleanLine(ccMatch[2]),
        };
      }
    }

    return {
      countryCode: "",
      phone: cleanLine(trimmed),
    };
  }

  return { countryCode: "", phone: "" };
}

const NON_NAME_WORDS = new Set([
  "developer", "engineer", "designer", "manager", "director", "architect",
  "analyst", "consultant", "specialist", "coordinator", "administrator",
  "executive", "officer", "intern", "lead", "senior", "junior", "staff",
  "principal", "software", "web", "mobile", "frontend", "backend",
  "fullstack", "stack", "mern", "mean", "lamp", "devops", "cloud", "data",
  "product", "project", "marketing", "sales", "business", "digital",
  "creative", "technical", "full", "front", "back", "end", "qa", "ui", "ux",
  "ai", "ml", "react", "node", "python", "java", "resume", "curriculum",
  "vitae", "profile", "summary", "portfolio", "contact", "experience",
  "education", "skills", "projects", "references", "objective", "certifications",
  "personal", "information", "details", "candidate", "name", "email", "phone",
  "location", "address", "city", "country", "designation", "position", "role",
  "title", "company", "organization", "employer", "website", "linkedin", "github",
  "university", "college", "school", "institute", "academy", "department",
  "faculty", "campus", "hospital", "foundation", "trust", "bank", "group",
  "street", "road", "avenue", "ave", "blvd", "sector", "block", "phase", "floor",
  "islamabad", "karachi", "lahore", "rawalpindi", "faisalabad", "multan",
  "peshawar", "quetta", "pakistan", "india", "london", "dubai", "uae", "uk",
  "usa", "canada", "germany", "france", "australia", "remote", "hybrid", "onsite",
  "new", "york", "san", "francisco", "los", "angeles", "toronto", "singapore",
  "limited", "solutions", "technologies", "technology", "services", "systems",
  "studio", "agency", "labs", "inc", "llc", "ltd", "pvt", "private", "corp",
  "corporation", "enterprises", "global", "international", "digital", "media",
  "consulting", "partners", "ventures", "networks", "holdings", "founded",
  "founder", "co-founder", "ceo", "cto", "cfo", "coo", "president", "vp",
  "head", "associate", "assistant", "analyst", "scientist", "researcher",
  "graphic", "writer", "editor", "recruiter", "accountant", "doctor", "nurse",
]);

const WATERMARK_HOST_PATTERNS = [
  /camscanner\.com$/i,
  /smallpdf\.com$/i,
  /ilovepdf\.com$/i,
  /pdfescape\.com$/i,
  /sejda\.com$/i,
  /w3\.org$/i,
  /adobe\.com$/i,
];

function looksLikeUrlOrDomain(value: string): boolean {
  const s = cleanLine(value);
  if (!s) return false;
  if (/https?:\/\//i.test(s) || /\bwww\./i.test(s)) return true;
  if (
    /\b(?:linkedin|github|gitlab|bitbucket|twitter|x|instagram|facebook|behance|dribbble|netlify|vercel|herokuapp|wordpress|blogspot|medium|camscanner)\.(?:com|net|org|io|app|dev|co)\b/i.test(
      s
    )
  ) {
    return true;
  }
  if (/\b[a-z0-9-]+\.(?:com|net|org|io|app|dev|me|ai|co|xyz|site|online|edu|gov)\b/i.test(s)) {
    return true;
  }
  return false;
}

function isWatermarkUrl(host: string): boolean {
  return WATERMARK_HOST_PATTERNS.some((re) => re.test(host));
}

function normalizePersonNameCase(rawName: string): string {
  const cleaned = cleanLine(rawName);
  const lettersOnly = cleaned.replace(/[^a-zA-Z]/g, "");
  if (!lettersOnly) return cleaned;

  const isAllUpper = lettersOnly === lettersOnly.toUpperCase();
  const isAllLower = lettersOnly === lettersOnly.toLowerCase();

  if (!isAllUpper && !isAllLower) {
    return cleaned;
  }

  return cleaned
    .split(" ")
    .map((word) =>
      word
        .split(/(['’\-])/)
        .map((part) => {
          if (part === "'" || part === "’" || part === "-") return part;
          if (/^[A-Za-z]\.$/.test(part)) return part.toUpperCase();
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        })
        .join("")
    )
    .join(" ");
}

function isValidNameCandidate(raw: string): boolean {
  const cleaned = cleanLine(raw);
  if (!cleaned || cleaned.length < 4 || cleaned.length > 65) return false;
  if (/[0-9@/:|,;()\[\]{}]/.test(cleaned)) return false;
  if (looksLikeUrlOrDomain(cleaned)) return false;
  if (SECTION_HEADING_STOPWORDS.has(cleaned.toLowerCase())) return false;
  if (looksLikeLocation(cleaned)) return false;
  if (EDUCATION_DEGREE_PATTERN.test(cleaned)) return false;

  const words = cleaned.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;
  if (
    words.some((w) => NON_NAME_WORDS.has(w.toLowerCase().replace(/\.$/, "")))
  ) {
    return false;
  }

  return words.every((word) => {
    // Middle initial (e.g. "A." or "J.")
    if (/^[A-Za-z]\.$/.test(word)) return true;
    // Alphabetic words with optional hyphen or apostrophe (supports Title, UPPER, and lower case)
    return /^[A-Za-z][A-Za-z'’-]{0,24}$/.test(word) && word.replace(/['’-]/g, "").length >= 2;
  });
}

function looksLikeLabelLine(line: string): boolean {
  return /^(?:name|full\s+name|candidate\s+name|personal\s+info(?:rmation)?|email|e-?mail|contact\s+email|phone|mobile|tel|telephone|cell|location|current\s+location|address|city|country|based\s+in|located\s+in|residence|website|web|site|portfolio|linkedin|github|designation|position|job\s+title|title|current\s+role|professional\s+title|role|occupation|company|organization|employer|firm)\s*[:\-–]/i.test(
    cleanLine(line)
  );
}

const NON_LOCATION_WORDS = new Set([
  "developer", "engineer", "designer", "manager", "director", "architect",
  "analyst", "consultant", "specialist", "coordinator", "software", "product",
  "project", "marketing", "founder", "co-founder", "bachelor", "master", "phd",
  "b.s", "m.s", "university", "college", "school", "institute", "experience",
  "skills", "technologies", "solutions", "services", "systems", "inc", "llc",
  "ltd", "corp", "studio", "agency", "labs", "summary", "profile", "objective",
]);

function looksLikeLocation(raw: string): boolean {
  const cleaned = cleanLine(raw)
    .replace(/^(?:based\s+in|located\s+in|living\s+in|residing\s+in)\s+/i, "")
    .replace(/[.;]+$/g, "")
    .trim();
  if (!cleaned || cleaned.length < 4 || cleaned.length > 75) return false;
  if (cleaned.includes("@") || looksLikeUrlOrDomain(cleaned)) return false;
  if (/\d{4,}/.test(cleaned)) return false; // Exclude phone numbers / zip-heavy street blocks
  if (looksLikeLabelLine(cleaned)) return false;

  const lower = cleaned.toLowerCase();
  if (NON_LOCATION_WORDS.has(lower)) return false;

  const parts = cleaned.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return false;

  // Reject if any segment contains job title / company / degree keywords
  for (const part of parts) {
    const words = part.toLowerCase().split(/\s+/);
    if (words.some((w) => NON_LOCATION_WORDS.has(w))) return false;
    if (/[|•()]/.test(part)) return false;
    if (part.length < 2 || part.length > 35) return false;
    if (!/^[A-Za-z][A-Za-z.\s'’-]*$/.test(part)) return false;
  }

  const last = parts[parts.length - 1].toLowerCase().replace(/\.$/, "");
  const lastRaw = parts[parts.length - 1].toLowerCase();
  const first = parts[0].toLowerCase();
  const middle = parts.length === 3 ? parts[1].toLowerCase() : "";

  if (KNOWN_COUNTRIES.has(lastRaw) || KNOWN_COUNTRIES.has(last)) {
    return true;
  }
  if (parts.length === 2 && KNOWN_REGIONS_AND_STATES.has(lastRaw)) {
    // Allow "San Francisco, CA" / "Lahore, Punjab"
    return (
      /^[A-Z]{2}$/.test(parts[1]) ||
      KNOWN_MAJOR_CITIES.has(first) ||
      KNOWN_REGIONS_AND_STATES.has(last)
    );
  }
  if (
    parts.length === 3 &&
    (KNOWN_REGIONS_AND_STATES.has(middle) || KNOWN_COUNTRIES.has(last))
  ) {
    return true;
  }
  if (KNOWN_MAJOR_CITIES.has(first)) {
    return parts.every((p) => /^[A-Z]/.test(p) || p.length <= 3);
  }

  return false;
}

function extractLabeledValue(
  lines: string[],
  labels: string[],
  maxLines = 40
): string {
  const pattern = new RegExp(
    `^(?:${labels.join("|")})\\s*[:\\-–]\\s*(.+)$`,
    "i"
  );
  for (const line of lines.slice(0, maxLines)) {
    const match = line.match(pattern);
    if (match && cleanLine(match[1]).length > 1) {
      return cleanLine(match[1]);
    }
  }
  return "";
}

function extractFullName(lines: string[], headerLines: string[]): string {
  // 1. Explicit name labels
  const labeled = extractLabeledValue(lines, [
    "full\\s+name",
    "candidate\\s+name",
    "name",
  ]);
  if (labeled) {
    // Handle trailing pipe metadata like "Name: Sarah Ahmed | UI/UX Designer"
    const firstSeg = cleanLine(labeled.split(/\s*(?:\||•)\s*/)[0] ?? labeled);
    if (isValidNameCandidate(firstSeg)) {
      return normalizePersonNameCase(firstSeg);
    }
    if (firstSeg.length >= 2 && firstSeg.length <= 65 && !/[0-9@/:]/.test(firstSeg) && !looksLikeUrlOrDomain(firstSeg)) {
      return normalizePersonNameCase(firstSeg);
    }
  }

  // 2. Line immediately after a "Personal Information" header
  for (let i = 0; i < Math.min(lines.length - 1, 15); i += 1) {
    if (/^personal\s+(?:information|details)\s*[:\-]?$/i.test(lines[i])) {
      const next = cleanLine(lines[i + 1]);
      if (isValidNameCandidate(next)) {
        return normalizePersonNameCase(next);
      }
    }
  }

  // 3. Unlabeled header lines (including pipe/bullet/tab-separated headers)
  for (const line of headerLines.slice(0, 8)) {
    if (looksLikeLabelLine(line) || line.includes("@") || looksLikeUrlOrDomain(line)) {
      continue;
    }
    if (isValidNameCandidate(line)) {
      return normalizePersonNameCase(line);
    }
    const segments = line.split(/\s*(?:\||•|\t)\s*/).map(cleanLine).filter(Boolean);
    if (segments.length >= 2 && isValidNameCandidate(segments[0])) {
      return normalizePersonNameCase(segments[0]);
    }
  }

  return "";
}

function extractLocation(lines: string[], headerLines: string[]): string {
  // Only inspect header & top lines so work-experience / university locations are never
  // mistaken for the candidate's personal residence.
  const searchPool = headerLines.length > 0 ? headerLines.slice(0, 14) : lines.slice(0, 14);
  const topLines = lines.slice(0, 20);

  // 1. Explicit location labels
  const labeled = extractLabeledValue(
    topLines,
    [
      "current\\s+location",
      "location",
      "city",
      "residence",
      "based\\s+in",
      "located\\s+in",
    ],
    20
  );
  if (labeled) {
    const firstSeg = cleanLine(labeled.split(/\s*(?:\||•)\s*/)[0] ?? labeled);
    if (firstSeg && !firstSeg.includes("@") && !looksLikeUrlOrDomain(firstSeg)) {
      return firstSeg.replace(/[.;]+$/g, "").trim();
    }
  }

  // 2. Unlabeled "Based in <City, Country>" / "Located in <City, Country>"
  for (const line of searchPool) {
    const phraseMatch = line.match(
      /\b(?:based\s+in|located\s+in|living\s+in)\s+([A-Za-z][A-Za-z.\s'’-]+,\s*[A-Za-z][A-Za-z.\s,'’-]+?)(?:\s*(?:\||•|;|\.(?:\s|$))|$)/i
    );
    if (phraseMatch) {
      const candidate = cleanLine(phraseMatch[1]);
      if (looksLikeLocation(candidate)) {
        return candidate;
      }
    }
  }

  // 3. Unlabeled standalone or pipe/bullet-separated header location tokens
  for (const line of searchPool) {
    if (looksLikeLabelLine(line)) continue;
    const segments = line
      .split(/\s*(?:\||•|·|\t|\s{2,})\s*/)
      .map(cleanLine)
      .filter(Boolean);
    for (const seg of segments) {
      if (looksLikeLocation(seg)) {
        return seg.replace(/[.;]+$/g, "").trim();
      }
    }
  }

  // 4. Fallback explicit "Address:" label only if it looks like a city/state/country (not a full street-only line)
  const labeledAddress = extractLabeledValue(topLines, ["address"], 20);
  if (labeledAddress && looksLikeLocation(labeledAddress)) {
    return labeledAddress.replace(/[.;]+$/g, "").trim();
  }

  return "";
}

function splitRoleAndOrganization(line: string): {
  jobTitle: string;
  organization: string;
} {
  const cleaned = cleanLine(line)
    .replace(
      /\s*[\(\[]?\s*(?:present|current|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}\s*[-–—]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}|present|current)|\d{4}\s*[-–—]\s*(?:\d{4}|present|current))\s*[\)\]]?/gi,
      ""
    )
    .replace(/[\s,–—-]+$/, "")
    .trim();

  if (!cleaned || cleaned.length > 120) {
    return { jobTitle: "", organization: "" };
  }

  // Never parse labeled metadata, location strings, education degrees, URLs, or contact bars
  if (
    looksLikeLabelLine(cleaned) ||
    looksLikeLocation(cleaned) ||
    EDUCATION_DEGREE_PATTERN.test(cleaned) ||
    looksLikeUrlOrDomain(cleaned) ||
    cleaned.includes("@")
  ) {
    return { jobTitle: "", organization: "" };
  }

  // Case 1: "<Title> at <Organization>" or "<Title> @ <Organization>"
  const atMatch = cleaned.match(/^(.{2,65}?)\s+(?:at|@)\s+(.{2,80})$/i);
  if (atMatch) {
    const left = cleanLine(atMatch[1]);
    const right = cleanLine(atMatch[2]);
    if (
      !looksLikeUrlOrDomain(left) &&
      !looksLikeUrlOrDomain(right) &&
      !looksLikeLocation(right) &&
      !EDUCATION_DEGREE_PATTERN.test(left)
    ) {
      return { jobTitle: left, organization: right };
    }
  }

  // Case 2: "<Title> | <Organization>" or "<Title> — <Organization>" or "<Title> • <Organization>"
  const strongSepMatch = cleaned.match(/^(.{2,65}?)\s*(?:\||—|–|•)\s*(.{2,80})$/);
  if (strongSepMatch) {
    const left = cleanLine(strongSepMatch[1]);
    const right = cleanLine(strongSepMatch[2]);
    if (
      left &&
      right &&
      !left.includes("@") &&
      !right.includes("@") &&
      !looksLikeUrlOrDomain(left) &&
      !looksLikeUrlOrDomain(right) &&
      !looksLikeLocation(left) &&
      !looksLikeLocation(right) &&
      !EDUCATION_DEGREE_PATTERN.test(left) &&
      !/^[A-Z]{2}$/.test(right) &&
      !/^\+?\d/.test(right) &&
      !/^(?:remote|hybrid|onsite|on-site|paid\s+internship|full[- ]?time|part[- ]?time|contract|freelance)$/i.test(
        right
      )
    ) {
      // Avoid confusing "Sarah Ahmed | Senior UI/UX Designer" with role | org
      if (isValidNameCandidate(left) && ROLE_TITLE_PATTERN.test(right)) {
        return { jobTitle: right, organization: "" };
      }
      if (ROLE_TITLE_PATTERN.test(right) && !ROLE_TITLE_PATTERN.test(left)) {
        return { jobTitle: right, organization: left };
      }
      return { jobTitle: left, organization: right };
    }
  }

  // Case 3: Comma-separated "<Title>, <Organization>" ONLY when left matches a real role title
  // and right is clearly not a location, state, country, or date.
  const commaMatch = cleaned.match(/^(.{3,60}?),\s+(.{2,75})$/);
  if (commaMatch) {
    const left = cleanLine(commaMatch[1]);
    const right = cleanLine(commaMatch[2]);
    const rightLower = right.toLowerCase().replace(/\.$/, "");
    if (
      ROLE_TITLE_PATTERN.test(left) &&
      !KNOWN_COUNTRIES.has(rightLower) &&
      !KNOWN_REGIONS_AND_STATES.has(rightLower) &&
      !KNOWN_MAJOR_CITIES.has(rightLower) &&
      !looksLikeLocation(right) &&
      !EDUCATION_DEGREE_PATTERN.test(left) &&
      !EDUCATION_DEGREE_PATTERN.test(right) &&
      !/^\+?\d/.test(right) &&
      !/^(?:remote|hybrid|onsite|on-site|full[- ]?time|part[- ]?time)$/i.test(right) &&
      right.split(" ").length <= 6
    ) {
      return { jobTitle: left, organization: right };
    }
  }

  return { jobTitle: "", organization: "" };
}

type SectionBuckets = Record<string, string[]>;

function groupLinesBySection(lines: string[]): SectionBuckets {
  const sections: SectionBuckets = {};
  let current = "_header";
  sections[current] = [];

  for (const line of lines) {
    const normalizedHeading = line
      .toLowerCase()
      .replace(/[:\-–—_]+$/g, "")
      .trim();

    let matchedSection: string | null = null;
    if (/^(?:summary|about|about me|professional summary|career summary|profile|objective|career objective)$/.test(normalizedHeading)) {
      matchedSection = "about";
    } else if (/^(?:skills|technical skills|core competencies|competencies|key skills|technologies|tech stack)$/.test(normalizedHeading)) {
      matchedSection = "skills";
    } else if (/^(?:services|offerings|consulting services|specialties)$/.test(normalizedHeading)) {
      matchedSection = "services";
    } else if (/^(?:experience|work experience|professional experience|employment|employment history|work history|career history)$/.test(normalizedHeading)) {
      matchedSection = "experience";
    } else if (/^(?:portfolio|projects|selected projects|professional projects)$/.test(normalizedHeading)) {
      matchedSection = "portfolio";
    } else if (/^(?:education|academic background|qualifications|academic qualifications)$/.test(normalizedHeading)) {
      matchedSection = "education";
    } else if (/^(?:certifications|licenses & certifications|awards|languages|references)$/.test(normalizedHeading)) {
      matchedSection = "other";
    }

    if (matchedSection && line.length <= 42) {
      current = matchedSection;
      if (!sections[current]) sections[current] = [];
      continue;
    }

    const inlineSectionMatch = line.match(
      /^(skills|technical skills|core competencies|competencies|key skills|services|offerings|summary|about|about me|professional summary|education|academic background|certifications|experience)\s*[:\-]\s*(.+)$/i
    );
    if (inlineSectionMatch) {
      const label = inlineSectionMatch[1].toLowerCase();
      if (/skills|competencies/.test(label)) current = "skills";
      else if (/services|offerings/.test(label)) current = "services";
      else if (/education|academic/.test(label)) current = "education";
      else if (/certifications/.test(label)) current = "other";
      else if (/experience/.test(label)) current = "experience";
      else current = "about";
      if (!sections[current]) sections[current] = [];
      sections[current].push(inlineSectionMatch[2]);
      continue;
    }

    sections[current].push(line);
  }

  return sections;
}

function splitRespectingParens(input: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "(") {
      depth += 1;
      current += ch;
    } else if (ch === ")" && depth > 0) {
      depth -= 1;
      current += ch;
    } else if (depth === 0 && (ch === "," || ch === "|" || ch === ";" || ch === "/")) {
      if (ch === "/" && /^[a-z0-9]{2,5}$/i.test(current.trim().split(/\s+/).pop() || "")) {
        const nextWord = input.slice(i + 1).match(/^\s*([a-z0-9]{2,5})\b/i)?.[1] ?? "";
        if (nextWord) {
          current += ch;
          continue;
        }
      }
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseListTokens(lines: string[], maxItems: number, maxLength: number): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const stripped = line.replace(/^[\u2022•\-*▪◦]+\s*/, "");
    const withoutCategory = stripped.includes(":")
      ? stripped.slice(stripped.indexOf(":") + 1)
      : stripped;
    const parts = splitRespectingParens(withoutCategory);

    for (const part of parts) {
      let cleaned = cleanLine(part);
      const parenMatch = cleaned.match(/^([^(]{2,35}?)\s*\([^)]{10,}\)$/);
      if (parenMatch) {
        cleaned = cleanLine(parenMatch[1]);
      }
      if ((cleaned.includes("(") && !cleaned.includes(")")) || (!cleaned.includes("(") && cleaned.includes(")"))) {
        cleaned = cleanLine(cleaned.replace(/[()]/g, ""));
      }
      if (
        cleaned.length >= 2 &&
        cleaned.length <= maxLength &&
        !/^https?:\/\//i.test(cleaned) &&
        !looksLikeUrlOrDomain(cleaned) &&
        !cleaned.includes("@") &&
        !/^(?:and|or|including|with|using|etc\.?)$/i.test(cleaned)
      ) {
        const key = cleaned.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          results.push(cleaned);
          if (results.length >= maxItems) return results;
        }
      }
    }
  }

  return results;
}

function extractUrls(
  text: string,
  annotationLinks: string[] = []
): {
  socialLinks: ExtractedSocialLink[];
  portfolioLinks: ExtractedPortfolioLink[];
  websiteUrl: string;
} {
  const inlineMatches =
    text.match(
      /(?:https?:\/\/[^\s<>()]+|(?:www\.)?(?:linkedin\.com|github\.com|behance\.net|dribbble\.com|x\.com|twitter\.com|instagram\.com)\/[^\s<>()]+)/gi
    ) ?? [];
  const rawMatches = [...inlineMatches, ...annotationLinks];

  const socialMap = new Map<string, string>();
  const portfolioLinks: ExtractedPortfolioLink[] = [];
  const portfolioSeen = new Set<string>();
  let websiteUrl = "";

  for (const raw of rawMatches) {
    const cleanedRaw = raw.replace(/[.,;)\]]+$/g, "");
    const normalized = /^https?:\/\//i.test(cleanedRaw)
      ? cleanedRaw
      : `https://${cleanedRaw}`;

    try {
      const parsed = new URL(normalized);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      const pathClean = parsed.pathname.replace(/^\/+|\/+$/g, "");

      const socialMatch = KNOWN_SOCIAL_HOSTS.find((entry) =>
        entry.match.test(host)
      );

      if (socialMatch) {
        if (!socialMap.has(socialMatch.platform) && pathClean.length > 0) {
          socialMap.set(socialMatch.platform, normalized);
        }

        if (
          PORTFOLIO_HOSTS.some((ph) => host === ph || host.endsWith(`.${ph}`)) &&
          !portfolioSeen.has(normalized.toLowerCase())
        ) {
          portfolioSeen.add(normalized.toLowerCase());
          portfolioLinks.push({
            id: `portfolio-${portfolioLinks.length + 1}`,
            platform: host,
            username: normalized,
          });
        }
        continue;
      }

      if (
        PORTFOLIO_HOSTS.some((ph) => host === ph || host.endsWith(`.${ph}`)) &&
        !portfolioSeen.has(normalized.toLowerCase())
      ) {
        portfolioSeen.add(normalized.toLowerCase());
        portfolioLinks.push({
          id: `portfolio-${portfolioLinks.length + 1}`,
          platform: host,
          username: normalized,
        });
        continue;
      }

      if (isWatermarkUrl(host)) {
        continue;
      }

      if (!websiteUrl && !host.includes("localhost")) {
        websiteUrl = normalized;
      }
    } catch {
      // Ignore malformed URLs conservatively.
    }
  }

  return {
    socialLinks: Array.from(socialMap.entries()).map(([platform, username]) => ({
      platform,
      username,
    })),
    portfolioLinks,
    websiteUrl,
  };
}

function looksLikeOrganizationLine(line: string): boolean {
  const cleaned = cleanLine(line)
    .replace(
      /\s*[\(\[]?\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}\s*[-–—]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}|present|current)|\d{4}\s*[-–—]\s*(?:\d{4}|present|current))\s*[\)\]]?/gi,
      ""
    )
    .replace(/[•\-*▪◦]+$/g, "")
    .trim();

  if (!cleaned || cleaned.length < 2 || cleaned.length > 75) return false;
  if (/^[\u2022•\-*▪◦]/.test(line)) return false;
  if (cleaned.includes("@") || looksLikeUrlOrDomain(cleaned)) return false;
  if (looksLikeLabelLine(cleaned) || looksLikeLocation(cleaned)) return false;
  if (EDUCATION_DEGREE_PATTERN.test(cleaned)) return false;
  if (SECTION_HEADING_STOPWORDS.has(cleaned.toLowerCase())) return false;
  if (/[.!?]$/.test(cleaned) && cleaned.split(" ").length > 5) return false;
  if (cleaned.split(" ").length > 7) return false;
  return true;
}

function stripDatesFromLine(line: string): string {
  return cleanLine(
    line.replace(
      /\s*[\(\[]?\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*)?\d{4}\s*[-–—]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}|present|current)\s*[\)\]]?/gi,
      ""
    )
  ).replace(/[\s,–—-]+$/, "").trim();
}

/**
 * Conservatively extracts structured profile and company fields from raw resume text
 * without inventing missing data or using external AI services.
 */
export function parseResumeText(
  rawText: string,
  options?: { annotationLinks?: string[] }
): {
  parsed: ParsedResumeData;
  extractedFieldCount: number;
  warnings: string[];
} {
  const lines = rawText
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);

  const warnings: string[] = [];
  const sections = groupLinesBySection(lines);
  const headerLines = sections._header ?? lines.slice(0, 10);

  const fullName = extractFullName(lines, headerLines);
  const email = extractEmail(rawText);
  const { countryCode, phone } = extractPhone(
    headerLines.concat(lines.slice(0, 12)).join(" \n ")
  );
  const location = extractLocation(lines, headerLines);

  let jobTitle = extractLabeledValue(lines, [
    "job\\s+title",
    "professional\\s+title",
    "current\\s+role",
    "current\\s+position",
    "current\\s+designation",
    "job\\s+designation",
    "designation",
    "professional\\s+role",
    "job\\s+role",
    "title",
    "role",
    "position",
    "occupation",
    "headline",
  ]);
  if (
    looksLikeUrlOrDomain(jobTitle) ||
    jobTitle.includes("@") ||
    looksLikeLocation(jobTitle) ||
    EDUCATION_DEGREE_PATTERN.test(jobTitle)
  ) {
    jobTitle = "";
  }

  let organization = extractLabeledValue(lines, [
    "current\\s+organization",
    "current\\s+company",
    "organization",
    "company",
    "employer",
    "firm",
    "workplace",
  ]);
  if (
    looksLikeUrlOrDomain(organization) ||
    organization.includes("@") ||
    looksLikeLocation(organization)
  ) {
    organization = "";
  }

  // Handle "Senior Software Engineer | ABC Technologies" inside labeled title/designation
  if (jobTitle && !organization) {
    const splitLabeled = splitRoleAndOrganization(jobTitle);
    if (splitLabeled.jobTitle && splitLabeled.organization) {
      jobTitle = splitLabeled.jobTitle;
      organization = splitLabeled.organization;
    }
  }

  // Priority 1: Split role + organization in header lines, then most recent experience lines
  if (!jobTitle || !organization) {
    const candidateLines = [
      ...headerLines.slice(0, 12),
      ...(sections.experience ?? []).slice(0, 8),
    ];

    for (const line of candidateLines) {
      if (line === fullName) continue;
      if (looksLikeLabelLine(line) || line.includes("@") || looksLikeUrlOrDomain(line)) continue;
      if (looksLikeLocation(line) || EDUCATION_DEGREE_PATTERN.test(line)) continue;
      const split = splitRoleAndOrganization(line);
      if (split.jobTitle && !jobTitle) jobTitle = split.jobTitle;
      if (split.organization && !organization) organization = split.organization;
      if (jobTitle && organization) break;
    }
  }

  // Priority 2: Dedicated role-line match from header or top (most recent) experience lines
  if (!jobTitle || !organization) {
    const roleSearchLines = [
      ...headerLines.slice(0, 10),
      ...(sections.experience ?? []).slice(0, 6),
    ];
    for (let i = 0; i < roleSearchLines.length; i += 1) {
      const line = roleSearchLines[i];
      if (line === fullName) continue;
      if (looksLikeLabelLine(line) || line.includes("@") || looksLikeUrlOrDomain(line)) continue;
      if (looksLikeLocation(line) || EDUCATION_DEGREE_PATTERN.test(line)) continue;
      if (/^[\u2022•\-*▪◦]/.test(line)) continue;
      const strippedDates = stripDatesFromLine(line);
      if (
        strippedDates.length >= 3 &&
        strippedDates.length <= 68 &&
        ROLE_TITLE_PATTERN.test(strippedDates) &&
        !SECTION_HEADING_STOPWORDS.has(strippedDates.toLowerCase()) &&
        strippedDates.split(" ").length <= 7
      ) {
        if (!jobTitle) jobTitle = strippedDates;
        // Look at the immediately following line in experience block for organization name
        if (!organization && i + 1 < roleSearchLines.length) {
          const next = roleSearchLines[i + 1];
          const nextClean = stripDatesFromLine(next);
          if (
            next !== fullName &&
            looksLikeOrganizationLine(next) &&
            !ROLE_TITLE_PATTERN.test(nextClean)
          ) {
            organization = nextClean;
          }
        }
        if (jobTitle && organization) break;
      }
    }
  }

  // Priority 3: Conservative headline immediately below fullName (guards against locations, phones, labels)
  if (!jobTitle && fullName) {
    const nameIdx = headerLines.findIndex(
      (line) => normalizePersonNameCase(line.split(/\s*(?:\||•)\s*/)[0] ?? "") === fullName
    );
    if (nameIdx >= 0 && nameIdx + 1 < headerLines.length) {
      const nextLine = headerLines[nameIdx + 1];
      const nextSeg = cleanLine(nextLine.split(/\s*(?:\||•)\s*/)[0] ?? nextLine);
      if (
        nextSeg.length >= 3 &&
        nextSeg.length <= 70 &&
        !nextSeg.includes("@") &&
        !looksLikeLabelLine(nextSeg) &&
        !looksLikeUrlOrDomain(nextSeg) &&
        !looksLikeLocation(nextSeg) &&
        !EDUCATION_DEGREE_PATTERN.test(nextSeg) &&
        !/\d{3,}/.test(nextSeg) &&
        !SECTION_HEADING_STOPWORDS.has(nextSeg.toLowerCase()) &&
        nextSeg.split(" ").length <= 7
      ) {
        jobTitle = nextSeg;
      }
    }
  }

  let about = "";
  if (sections.about && sections.about.length > 0) {
    const rawAbout = cleanLine(sections.about.slice(0, 5).join(" "));
    if (rawAbout.length > 200) {
      about = `${rawAbout.slice(0, 197).trimEnd()}...`;
      warnings.push(
        "Summary was shortened to 200 characters to fit digital card profile limits."
      );
    } else {
      about = rawAbout;
    }
  }

  const skillTokens = sections.skills
    ? parseListTokens(sections.skills, 15, 40)
    : [];
  const skills: ExtractedSkillItem[] = skillTokens.map((name, index) => ({
    id: `resume-skill-${index + 1}`,
    name,
    featured: index < 5,
  }));

  const services = sections.services
    ? parseListTokens(sections.services, 10, 50)
    : [];

  const { socialLinks, portfolioLinks, websiteUrl: urlFallback } = extractUrls(
    rawText,
    options?.annotationLinks
  );
  const labeledWebsite = extractLabeledValue(lines, ["website", "web", "site"]);
  let websiteUrl = urlFallback;
  if (labeledWebsite) {
    const normalizedSite = /^https?:\/\//i.test(labeledWebsite)
      ? labeledWebsite
      : `https://${labeledWebsite}`;
    try {
      const parsedSite = new URL(normalizedSite);
      if (!isWatermarkUrl(parsedSite.hostname.toLowerCase().replace(/^www\./, ""))) {
        websiteUrl = normalizedSite;
      }
    } catch {
      // Keep urlFallback if labeled website is malformed
    }
  }

  const experienceHighlights = (sections.experience ?? [])
    .map((line) => line.replace(/^[\u2022•\-*▪◦]+\s*/, "").trim())
    .filter((line) => line.length >= 6 && line.length <= 160)
    .slice(0, 4);

  const educationHighlights = (sections.education ?? [])
    .map((line) => line.replace(/^[\u2022•\-*▪◦]+\s*/, "").trim())
    .filter((line) => line.length >= 6 && line.length <= 160)
    .slice(0, 3);

  const parsed: ParsedResumeData = {
    fullName,
    email,
    countryCode,
    phone,
    jobTitle,
    organization,
    about,
    websiteUrl,
    ...(location ? { location } : {}),
    skills,
    services,
    socialLinks,
    portfolioLinks,
    experienceHighlights,
    educationHighlights,
  };

  const extractedFieldCount =
    [
      fullName,
      email,
      phone,
      jobTitle,
      organization,
      about,
      websiteUrl,
      location,
    ].filter(Boolean).length +
    (skills.length > 0 ? 1 : 0) +
    (services.length > 0 ? 1 : 0) +
    (socialLinks.length > 0 ? 1 : 0) +
    (portfolioLinks.length > 0 ? 1 : 0);

  if (extractedFieldCount === 0) {
    warnings.push(
      "No profile fields could be extracted with high confidence from this document. Enter your details manually below."
    );
  }

  return { parsed, extractedFieldCount, warnings };
}

const RESUME_SECTION_DETECTORS: { id: string; pattern: RegExp }[] = [
  {
    id: "experience_section",
    pattern:
      /(?:^|\n)\s*(?:work\s+experience|professional\s+experience|employment\s+history|employment|work\s+history|career\s+history|experience)\s*[:\-–—]?\s*(?:\n|$)/i,
  },
  {
    id: "education_section",
    pattern:
      /(?:^|\n)\s*(?:education|academic\s+background|qualifications|academic\s+qualifications)\s*[:\-–—]?\s*(?:\n|$)/i,
  },
  {
    id: "skills_section",
    pattern:
      /(?:^|\n)\s*(?:technical\s+skills|core\s+competencies|key\s+skills|skills|competencies|technologies|tech\s+stack)\s*[:\-–—]?/i,
  },
  {
    id: "summary_section",
    pattern:
      /(?:^|\n)\s*(?:professional\s+summary|career\s+summary|profile\s+summary|about\s+me|summary|objective|career\s+objective)\s*[:\-–—]?/i,
  },
  {
    id: "projects_or_certs_section",
    pattern:
      /(?:^|\n)\s*(?:professional\s+projects|selected\s+projects|projects|certifications|licenses\s*&?\s*certifications|services|portfolio)\s*[:\-–—]?/i,
  },
];

const ROLE_TITLE_PATTERN =
  /\b(?:software\s+engineer|software\s+architect|solutions?\s+architect|systems?\s+architect|product\s+manager|product\s+director|product\s+designer|ui\s*\/\s*ux\s+designer|ux\s+designer|ui\s+designer|graphic\s+designer|web\s+designer|brand\s+designer|data\s+scientist|data\s+analyst|data\s+engineer|machine\s+learning\s+engineer|ml\s+engineer|ai\s+engineer|marketing\s+manager|digital\s+marketing\s+specialist|project\s+manager|program\s+manager|scrum\s+master|account\s+executive|business\s+analyst|business\s+developer|business\s+development(?:\s+manager|\s+executive)?|full[\s-]?stack(?:\s+developer|\s+engineer)?|mern\s+stack(?:\s+developer|\s+engineer)?|mean\s+stack(?:\s+developer|\s+engineer)?|front[\s-]?end(?:\s+developer|\s+engineer)?|back[\s-]?end(?:\s+developer|\s+engineer)?|mobile(?:\s+app)?\s+developer|android\s+developer|ios\s+developer|flutter\s+developer|react\s+developer|node\.?js\s+developer|python\s+developer|java\s+developer|devops(?:\s+engineer)?|cloud\s+engineer|qa\s+engineer|quality\s+assurance(?:\s+engineer|\s+analyst)?|test\s+engineer|senior\s+designer|staff\s+designer|principal\s+engineer|engineering\s+manager|creative\s+director|technical\s+lead|tech\s+lead|team\s+lead|operations\s+manager|hr\s+manager|sales\s+manager|co[\s-]?founder|founder|chief\s+(?:executive|technology|operating|financial|product|marketing)\s+officer|ceo|cto|coo|cfo|vp\s+of|head\s+of|consultant|developer|engineer|designer|director|manager|specialist|coordinator|architect|analyst|strategist|researcher|producer|recruiter|accountant|attorney|lawyer|physician|doctor|nurse|pharmacist|instructor|lecturer|professor|writer|copywriter|editor)\b/i;

const CAREER_ACTION_VERBS =
  /\b(?:spearheaded|architected|engineered|developed|designed|implemented|managed|mentored|launched|delivered|optimized|collaborated|automated|scaled|led|built|coordinated|analyzed)\b/gi;

const EDUCATION_DEGREE_PATTERN =
  /\b(?:b\.?s\.?c?\.?|b\.?a\.?|b\.?eng\.?|m\.?s\.?c?\.?|m\.?a\.?|m\.?b\.?a\.?|ph\.?d\.?|bachelor(?:'s)?\s+of|master(?:'s)?\s+of|associate\s+degree|university|institute\s+of\s+technology|college\s+of|certified\s+[a-z]+)\b/i;

const CAREER_DATE_RANGE_PATTERN =
  /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*[-–—to]+\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:(?:19|20)\d{2}|present|current|now)\b/i;

const INVOICE_MARKERS = [
  /\binvoice\s*(?:#|no\.?|number|date|id)\b/i,
  /\bbill\s+to\b/i,
  /\bship\s+to\b/i,
  /\bsubtotal\b/i,
  /\b(?:total|amount|balance)\s+due\b/i,
  /\bpurchase\s+order\b/i,
  /\bpayment\s+terms\b/i,
  /\bremit\s+to\b/i,
  /\bunit\s+price\b/i,
  /\btax\s*(?:id|rate|amount)\b/i,
  /\breceipt\s*(?:#|no\.?|number)\b/i,
];

const ASSIGNMENT_MARKERS = [
  /\bassignment\s*(?:#|\d+|submission)\b/i,
  /\bhomework\s*(?:#|\d+)?\b/i,
  /\bcourse\s*(?:code|title|name|id)?\s*[:\-]/i,
  /\b(?:instructor|professor|lecturer)\s*[:\-]/i,
  /\bstudent\s*(?:id|number|name)\s*[:\-]/i,
  /\bdue\s+date\s*[:\-]/i,
  /\bsubmission\s+guidelines\b/i,
  /\bgrading\s+rubric\b/i,
  /\b(?:question|problem|exercise)\s+1\s*[:.)]/i,
  /\banswer\s+the\s+following\b/i,
  /\bworks\s+cited\b/i,
];

const REPORT_OR_BROCHURE_MARKERS = [
  /\btable\s+of\s+contents\b/i,
  /\bexecutive\s+summary\b/i,
  /\b(?:quarterly|annual|financial|monthly|market)\s+(?:report|review|analysis|outlook)\b/i,
  /\b(?:revenue\s+growth|fiscal\s+year|operating\s+margin|net\s+income|profit\s+and\s+loss)\b/i,
  /\b(?:q1|q2|q3|q4)\s+20\d{2}\b/i,
  /\b(?:slide\s+1|meeting\s+agenda|product\s+catalog|pricing\s+tier|user\s+manual|installation\s+guide|release\s+notes|company\s+brochure)\b/i,
  /\bprepared\s+for\s*[:\-]/i,
];

const LEGAL_CONTRACT_MARKERS = [
  /\bterms\s+and\s+conditions\b/i,
  /\bhereinafter\b/i,
  /\bwhereas\b/i,
  /\bnon-disclosure\s+agreement\b/i,
  /\bindemnif(?:y|ication)\b/i,
  /\bgoverning\s+law\b/i,
  /\bwitnesseth\b/i,
  /\bprivacy\s+policy\b/i,
];

/**
 * Multi-signal semantic resume classifier. Evaluates independent career/profile signals
 * against non-resume document patterns (invoices, reports, assignments, legal contracts,
 * random text) without relying on filename or single keywords like "CV".
 */
export function assessResumeDocument(
  rawText: string,
  parsed: ParsedResumeData,
  extractionMethod: ResumeExtractionMethod = "text"
): ResumeDocumentAssessment {
  const normalizedText = rawText.replace(/\r\n/g, "\n").trim();
  const wordCount = normalizedText
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w)).length;

  const positiveSignals: string[] = [];
  const negativeSignals: string[] = [];
  let positiveScore = 0;
  let negativePenalty = 0;
  let distinctPositiveCategories = 0;

  if (parsed.fullName.trim()) {
    positiveSignals.push("personal_name");
    positiveScore += 2;
    distinctPositiveCategories += 1;
  }

  const hasContactSignal = Boolean(
    parsed.email ||
      parsed.phone ||
      parsed.socialLinks.some((link) =>
        ["linkedin", "github", "behance", "dribbble"].includes(link.platform)
      )
  );
  if (hasContactSignal) {
    positiveSignals.push("contact_or_social");
    positiveScore += 2;
    distinctPositiveCategories += 1;
  }

  const hasRoleOrSummary = Boolean(
    parsed.jobTitle ||
      parsed.organization ||
      parsed.about ||
      ROLE_TITLE_PATTERN.test(normalizedText)
  );
  if (hasRoleOrSummary) {
    positiveSignals.push("professional_role_or_summary");
    positiveScore += 2;
    distinctPositiveCategories += 1;
  }

  const matchedSections = RESUME_SECTION_DETECTORS.filter((d) =>
    d.pattern.test(normalizedText)
  );
  const hasStructuredSkillsOrServices =
    parsed.skills.length >= 2 || parsed.services.length >= 1;
  if (matchedSections.length > 0 || hasStructuredSkillsOrServices) {
    const sectionCount = Math.max(
      matchedSections.length,
      hasStructuredSkillsOrServices ? 1 : 0
    );
    positiveSignals.push(
      ...matchedSections.map((s) => s.id),
      ...(matchedSections.length === 0 && hasStructuredSkillsOrServices
        ? ["extracted_skills_or_services"]
        : [])
    );
    positiveScore += Math.min(6, sectionCount * 3);
    distinctPositiveCategories += 1;
  }

  const verbMatches = new Set(
    (normalizedText.match(CAREER_ACTION_VERBS) ?? []).map((v) =>
      v.toLowerCase()
    )
  );
  const hasDateRange = CAREER_DATE_RANGE_PATTERN.test(normalizedText);
  if (hasDateRange || verbMatches.size >= 2) {
    positiveSignals.push(
      hasDateRange ? "employment_date_ranges" : "career_action_verbs"
    );
    positiveScore += 2;
    distinctPositiveCategories += 1;
  }

  if (EDUCATION_DEGREE_PATTERN.test(normalizedText)) {
    positiveSignals.push("education_or_qualifications");
    positiveScore += 2;
    distinctPositiveCategories += 1;
  }

  const invoiceHits = INVOICE_MARKERS.filter((r) => r.test(normalizedText)).length;
  if (invoiceHits >= 2) {
    negativeSignals.push("invoice_or_receipt");
    negativePenalty += 7;
  }

  const assignmentHits = ASSIGNMENT_MARKERS.filter((r) =>
    r.test(normalizedText)
  ).length;
  if (assignmentHits >= 2) {
    negativeSignals.push("academic_assignment");
    negativePenalty += 6;
  }

  const reportHits = REPORT_OR_BROCHURE_MARKERS.filter((r) =>
    r.test(normalizedText)
  ).length;
  if (reportHits >= 2) {
    negativeSignals.push("report_or_brochure");
    negativePenalty += 5;
  }

  const legalHits = LEGAL_CONTRACT_MARKERS.filter((r) =>
    r.test(normalizedText)
  ).length;
  if (legalHits >= 2) {
    negativeSignals.push("legal_or_policy_document");
    negativePenalty += 6;
  }

  const score = positiveScore - negativePenalty;

  if (
    negativePenalty >= 5 &&
    (matchedSections.length < 2 || score < 4 || distinctPositiveCategories < 3)
  ) {
    return {
      isResume: false,
      status: "not_resume",
      score,
      positiveSignals,
      negativeSignals,
      reason: NOT_A_RESUME_ERROR_MESSAGE,
    };
  }

  if (distinctPositiveCategories < 2 || score < 4) {
    if (
      extractionMethod === "ocr" &&
      negativePenalty === 0 &&
      wordCount < 12 &&
      positiveScore > 0
    ) {
      return {
        isResume: false,
        status: "ambiguous",
        score,
        positiveSignals,
        negativeSignals,
        reason:
          "OCR readability was too low to confirm resume details. Please upload a clearer scan, a text-based PDF/DOCX resume, or enter your details manually.",
      };
    }

    return {
      isResume: false,
      status: "not_resume",
      score,
      positiveSignals,
      negativeSignals,
      reason: NOT_A_RESUME_ERROR_MESSAGE,
    };
  }

  return {
    isResume: true,
    status: "valid",
    score,
    positiveSignals,
    negativeSignals,
  };
}
