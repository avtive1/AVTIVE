import mammoth from "mammoth";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { extractLinks, extractText } from "unpdf";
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
  "objective",
  "experience",
  "work experience",
  "employment",
  "education",
  "skills",
  "technical skills",
  "core competencies",
  "services",
  "projects",
  "portfolio",
  "certifications",
  "contact",
  "contact information",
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

/**
 * Extracts raw plain text, hyperlinks, and self-hosted OCR fallback (when PDF text is missing)
 * locally with zero external AI calls.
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

  // PDF extraction via unpdf (capped multi-page text + annotation links + local OCR fallback)
  try {
    const pageWindow = Array.from(
      { length: MAX_RESUME_PAGES },
      (_, idx) => idx + 1
    );
    const { totalPages, text: pageTexts } = await extractText(
      new Uint8Array(buffer),
      { pages: pageWindow, mergePages: false }
    );

    if (totalPages === 0) {
      throw new ResumeParseError(
        "EMPTY_FILE",
        "No readable pages were found inside this PDF."
      );
    }

    const pagesProcessed = Math.min(totalPages, MAX_RESUME_PAGES);
    const warnings: string[] = [];
    if (totalPages > MAX_RESUME_PAGES) {
      warnings.push(
        `This PDF has ${totalPages} pages. Only the first ${MAX_RESUME_PAGES} pages were processed.`
      );
    }

    const combined = pageTexts.join("\n").trim();
    const alnumCount = combined.replace(/[^a-zA-Z0-9]/g, "").length;

    const annotationLinks = await extractLinks(new Uint8Array(buffer), {
      pages: pageWindow,
    })
      .then((res) =>
        res.links
          .flat()
          .filter((url) => /^https?:\/\//i.test(url))
      )
      .catch(() => [] as string[]);

    if (totalPages >= 1 && alnumCount < 25) {
      const ocrResult = await extractOcrTextFromPdfImages(buffer, pagesProcessed);

      if (!ocrResult.ok) {
        if (ocrResult.reason === "NO_RASTER_IMAGES") {
          throw new ResumeParseError("SCANNED_PDF", ocrResult.errorMessage);
        }
        throw new ResumeParseError("OCR_FAILED", ocrResult.errorMessage);
      }

      const ocrAlnumCount = ocrResult.text.replace(/[^a-zA-Z0-9]/g, "").length;
      if (ocrAlnumCount < 20) {
        throw new ResumeParseError(
          "OCR_FAILED",
          "Local OCR could not extract readable text from the scanned PDF images. Please upload a clearer scan, a text-based PDF/DOCX, or enter your details manually."
        );
      }

      if (totalPages > ocrResult.pagesProcessed && totalPages <= MAX_RESUME_PAGES) {
        warnings.push(
          `Local OCR processed the first ${ocrResult.pagesProcessed} of ${totalPages} scanned pages to stay within processing limits.`
        );
      }

      warnings.push(
        `Scanned PDF detected: extracted text locally using on-device OCR across ${ocrResult.pagesProcessed} page${ocrResult.pagesProcessed === 1 ? "" : "s"}. Review all fields before saving.`
      );

      return {
        text: ocrResult.text,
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

    throw new ResumeParseError(
      "UNREADABLE_FILE",
      "Could not parse this PDF file. Try another PDF/DOCX file or enter your details manually."
    );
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
  return value.replace(/\s+/g, " ").trim();
}

function extractEmail(text: string): string {
  const match = text.match(
    /\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/
  );
  return match ? match[1].toLowerCase() : "";
}

function extractPhone(text: string): { countryCode: string; phone: string } {
  // Match phone numbers while avoiding 4-digit year ranges like 2020 - 2024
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
  "developer",
  "engineer",
  "designer",
  "manager",
  "director",
  "architect",
  "analyst",
  "consultant",
  "specialist",
  "coordinator",
  "administrator",
  "executive",
  "officer",
  "intern",
  "lead",
  "senior",
  "junior",
  "staff",
  "principal",
  "software",
  "web",
  "mobile",
  "frontend",
  "backend",
  "fullstack",
  "stack",
  "mern",
  "mean",
  "lamp",
  "devops",
  "cloud",
  "data",
  "product",
  "project",
  "marketing",
  "sales",
  "business",
  "digital",
  "creative",
  "technical",
  "full",
  "front",
  "back",
  "end",
  "qa",
  "ui",
  "ux",
  "ai",
  "ml",
  "react",
  "node",
  "python",
  "java",
  "resume",
  "curriculum",
  "vitae",
  "profile",
  "summary",
  "portfolio",
  "contact",
  "experience",
  "education",
  "skills",
  "projects",
  "islamabad",
  "karachi",
  "lahore",
  "pakistan",
  "london",
  "dubai",
  "remote",
  "limited",
  "solutions",
  "technologies",
  "services",
  "systems",
  "studio",
  "agency",
  "labs",
  "inc",
  "llc",
  "ltd",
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
  if (/\b[a-z0-9-]+\.(?:com|net|org|io|app|dev|me|ai|co|xyz|site|online)\b/i.test(s)) {
    return true;
  }
  return false;
}

function isWatermarkUrl(host: string): boolean {
  return WATERMARK_HOST_PATTERNS.some((re) => re.test(host));
}

function looksLikePersonName(line: string): boolean {
  const cleaned = cleanLine(line);
  if (!cleaned || cleaned.length < 4 || cleaned.length > 60) return false;
  if (/[0-9@/:|,.]/.test(cleaned)) return false;
  if (looksLikeUrlOrDomain(cleaned)) return false;
  if (SECTION_HEADING_STOPWORDS.has(cleaned.toLowerCase())) return false;

  const words = cleaned.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;
  if (words.some((w) => NON_NAME_WORDS.has(w.toLowerCase()))) return false;

  return words.every((word) => /^[A-Z][a-zA-Z'’-]{1,24}$/.test(word));
}

function extractLabeledValue(lines: string[], labels: string[]): string {
  const pattern = new RegExp(
    `^(?:${labels.join("|")})\\s*[:\\-]\\s*(.+)$`,
    "i"
  );
  for (const line of lines.slice(0, 35)) {
    const match = line.match(pattern);
    if (match && cleanLine(match[1]).length > 1) {
      return cleanLine(match[1]);
    }
  }
  return "";
}

function splitRoleAndOrganization(line: string): {
  jobTitle: string;
  organization: string;
} {
  const cleaned = cleanLine(line)
    .replace(/\b(?:present|current|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}\s*[-–—]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}|present|current)|\d{4}\s*[-–—]\s*(?:\d{4}|present|current))\b/gi, "")
    .trim();

  if (!cleaned || cleaned.length > 120) {
    return { jobTitle: "", organization: "" };
  }

  // Never parse URL/contact bars (e.g. "portfolio.netlify.app | github.com/user | linkedin.com/in/user")
  if (looksLikeUrlOrDomain(cleaned) || cleaned.includes("@")) {
    return { jobTitle: "", organization: "" };
  }

  // Case 1: "<Title> at <Organization>" or "<Title> @ <Organization>"
  const atMatch = cleaned.match(/^(.{2,60}?)\s+(?:at|@)\s+(.{2,80})$/i);
  if (atMatch) {
    const left = cleanLine(atMatch[1]);
    const right = cleanLine(atMatch[2]);
    if (!looksLikeUrlOrDomain(left) && !looksLikeUrlOrDomain(right)) {
      return { jobTitle: left, organization: right };
    }
  }

  // Case 2: "<Title> | <Organization>" or "<Title> — <Organization>" or "<Title>, <Organization>"
  const sepMatch = cleaned.match(/^(.{2,60}?)\s*(?:\||—|–|•|,)\s*(.{2,80})$/);
  if (sepMatch) {
    const left = cleanLine(sepMatch[1]);
    const right = cleanLine(sepMatch[2]);
    if (
      left &&
      right &&
      !left.includes("@") &&
      !right.includes("@") &&
      !looksLikeUrlOrDomain(left) &&
      !looksLikeUrlOrDomain(right) &&
      !/^[A-Z]{2}$/.test(right) &&
      !/^\+?\d/.test(right) &&
      !/^(?:remote|hybrid|onsite|on-site|paid\s+internship|full[- ]?time|part[- ]?time)$/i.test(right)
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
    if (/^(?:summary|about|about me|professional summary|profile|objective)$/.test(normalizedHeading)) {
      matchedSection = "about";
    } else if (/^(?:skills|technical skills|core competencies|competencies|technologies|tech stack)$/.test(normalizedHeading)) {
      matchedSection = "skills";
    } else if (/^(?:services|offerings|consulting services|specialties)$/.test(normalizedHeading)) {
      matchedSection = "services";
    } else if (/^(?:experience|work experience|employment|work history)$/.test(normalizedHeading)) {
      matchedSection = "experience";
    } else if (/^(?:portfolio|projects|selected projects)$/.test(normalizedHeading)) {
      matchedSection = "portfolio";
    } else if (/^(?:education|academic background|qualifications|academic qualifications)$/.test(normalizedHeading)) {
      matchedSection = "education";
    } else if (/^(?:certifications|awards|languages)$/.test(normalizedHeading)) {
      matchedSection = "other";
    }

    if (matchedSection && line.length <= 40) {
      current = matchedSection;
      if (!sections[current]) sections[current] = [];
      continue;
    }

    const inlineSectionMatch = line.match(
      /^(skills|technical skills|core competencies|competencies|services|offerings|summary|about|about me|professional summary)\s*[:\-]\s*(.+)$/i
    );
    if (inlineSectionMatch) {
      const label = inlineSectionMatch[1].toLowerCase();
      if (/skills|competencies/.test(label)) current = "skills";
      else if (/services|offerings/.test(label)) current = "services";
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
      // Preserve slashes in short pairs like "UI/UX" or "HTML/CSS"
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
    // Handle label prefixes like "Languages: TypeScript, Python"
    const withoutCategory = stripped.includes(":")
      ? stripped.slice(stripped.indexOf(":") + 1)
      : stripped;
    const parts = splitRespectingParens(withoutCategory);

    for (const part of parts) {
      let cleaned = cleanLine(part);
      // Trim verbose parenthetical lists down to the core skill name (e.g. "MongoDB (schema design, ...)" -> "MongoDB")
      const parenMatch = cleaned.match(/^([^(]{2,35}?)\s*\([^)]{10,}\)$/);
      if (parenMatch) {
        cleaned = cleanLine(parenMatch[1]);
      }
      // Strip stray unmatched parens from OCR line breaks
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
          // Store clean normalized URL/handle consistently with SocialLinks form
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

  let fullName = extractLabeledValue(lines, ["name", "full name"]);
  if (!fullName) {
    for (const line of headerLines.slice(0, 6)) {
      if (looksLikePersonName(line)) {
        fullName = line;
        break;
      }
    }
  }

  const email = extractEmail(rawText);
  const { countryCode, phone } = extractPhone(
    headerLines.concat(lines.slice(0, 12)).join(" \n ")
  );

  let jobTitle = extractLabeledValue(lines, [
    "title",
    "job title",
    "current position",
    "professional role",
    "job role",
    "role",
    "designation",
    "position",
    "occupation",
    "headline",
  ]);
  if (looksLikeUrlOrDomain(jobTitle) || jobTitle.includes("@")) {
    jobTitle = "";
  }
  let organization = extractLabeledValue(lines, [
    "organization",
    "company",
    "employer",
  ]);
  if (looksLikeUrlOrDomain(organization) || organization.includes("@")) {
    organization = "";
  }

  if (!jobTitle || !organization) {
    const candidateLines = [
      ...headerLines.slice(0, 10),
      ...(sections.experience ?? []).slice(0, 6),
    ];

    for (const line of candidateLines) {
      if (line === fullName) continue;
      if (line.includes("@") || looksLikeUrlOrDomain(line)) continue;
      const split = splitRoleAndOrganization(line);
      if (split.jobTitle && !jobTitle) jobTitle = split.jobTitle;
      if (split.organization && !organization) {
        organization = split.organization;
      }
      if (jobTitle && organization) break;
    }
  }

  // Dedicated role-line fallback from header or top of experience (never puts company or URL in role)
  if (!jobTitle) {
    const roleCandidates = [
      ...headerLines.slice(0, 8),
      ...(sections.experience ?? []).slice(0, 4),
    ];
    for (const line of roleCandidates) {
      if (line === fullName) continue;
      if (line.includes("@") || looksLikeUrlOrDomain(line)) continue;
      const strippedDates = cleanLine(
        line.replace(
          /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*)?\d{4}\s*[-–—]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{4}|present|current)\b/gi,
          ""
        )
      );
      if (
        strippedDates.length >= 3 &&
        strippedDates.length <= 65 &&
        ROLE_TITLE_PATTERN.test(strippedDates) &&
        !SECTION_HEADING_STOPWORDS.has(strippedDates.toLowerCase())
      ) {
        jobTitle = strippedDates;
        break;
      }
    }
  }

  // Fallback conservative headline under fullName (title only, no invented org, no URLs)
  if (!jobTitle && fullName) {
    const nameIdx = headerLines.indexOf(fullName);
    if (nameIdx >= 0 && nameIdx + 1 < headerLines.length) {
      const nextLine = headerLines[nameIdx + 1];
      if (
        nextLine.length >= 3 &&
        nextLine.length <= 70 &&
        !nextLine.includes("@") &&
        !looksLikeUrlOrDomain(nextLine) &&
        !/\d{3,}/.test(nextLine) &&
        !SECTION_HEADING_STOPWORDS.has(nextLine.toLowerCase())
      ) {
        jobTitle = nextLine;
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
  const location = extractLabeledValue(lines, [
    "location",
    "address",
    "city",
    "based in",
    "residence",
  ]);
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

  const extractedFieldCount = [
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
  /\b(?:software\s+engineer|product\s+manager|product\s+director|product\s+designer|ux\s+designer|ui\s+designer|data\s+scientist|data\s+analyst|marketing\s+manager|project\s+manager|account\s+executive|business\s+analyst|systems\s+architect|solutions\s+architect|full[\s-]?stack|front[\s-]?end|back[\s-]?end|devops|senior\s+designer|staff\s+designer|principal\s+engineer|engineering\s+manager|creative\s+director|founder|co-founder|consultant|developer|engineer|designer|director|specialist|coordinator|architect)\b/i;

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

  // 1. Personal identity signal
  if (parsed.fullName.trim()) {
    positiveSignals.push("personal_name");
    positiveScore += 2;
    distinctPositiveCategories += 1;
  }

  // 2. Contact or professional social profile signal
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

  // 3. Professional title, organization, or summary signal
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

  // 4. Standard resume section headings (independent career structure)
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

  // 5. Career history date ranges or action verbs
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

  // 6. Education / qualifications signal
  if (EDUCATION_DEGREE_PATTERN.test(normalizedText)) {
    positiveSignals.push("education_or_qualifications");
    positiveScore += 2;
    distinctPositiveCategories += 1;
  }

  // Negative non-resume document detection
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

  // Strongly non-resume document types (invoices, assignments, contracts, business reports)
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

  // Require at least 2 independent positive resume categories AND score >= 4
  if (distinctPositiveCategories < 2 || score < 4) {
    // Distinguish low-readability OCR scans from clean non-resume documents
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
