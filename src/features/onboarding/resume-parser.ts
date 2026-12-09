import mammoth from "mammoth";
import { extractText } from "unpdf";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
  ParsedResumeData,
  ResumeDocumentType,
} from "./onboarding.types";

export type ResumeParseErrorCode =
  | "EMPTY_FILE"
  | "SCANNED_PDF"
  | "ENCRYPTED_PDF"
  | "UNREADABLE_FILE";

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
 * Extracts raw plain text locally from PDF, DOCX, or TXT buffers with zero external AI calls.
 */
export async function extractTextFromResumeBuffer(
  buffer: Buffer,
  fileType: ResumeDocumentType
): Promise<string> {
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
    return decoded;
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
      return text;
    } catch (error) {
      if (error instanceof ResumeParseError) throw error;
      throw new ResumeParseError(
        "UNREADABLE_FILE",
        "Could not read this DOCX file. Make sure it is a valid, uncorrupted Word document."
      );
    }
  }

  // PDF extraction via unpdf
  try {
    const { totalPages, text } = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const combined = (typeof text === "string" ? text : "").trim();
    const alnumCount = combined.replace(/[^a-zA-Z0-9]/g, "").length;

    if (totalPages >= 1 && alnumCount < 25) {
      throw new ResumeParseError(
        "SCANNED_PDF",
        "This PDF appears to be scanned or image-based without selectable text. Automated OCR is not enabled—please upload a text-based PDF/DOCX or enter your details manually."
      );
    }

    if (alnumCount < 15) {
      throw new ResumeParseError(
        "EMPTY_FILE",
        "No readable text could be extracted from this PDF."
      );
    }

    return combined;
  } catch (error) {
    if (error instanceof ResumeParseError) throw error;

    const message = error instanceof Error ? error.message.toLowerCase() : "";
    const name = error instanceof Error ? error.name.toLowerCase() : "";

    if (name.includes("password") || message.includes("password")) {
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

    const ccMatch = trimmed.match(/^(\+\d{1,3})[\s.-]+(.+)$/);
    if (ccMatch) {
      return {
        countryCode: ccMatch[1],
        phone: cleanLine(ccMatch[2]),
      };
    }

    return {
      countryCode: "",
      phone: cleanLine(trimmed),
    };
  }

  return { countryCode: "", phone: "" };
}

function looksLikePersonName(line: string): boolean {
  const cleaned = cleanLine(line);
  if (!cleaned || cleaned.length < 4 || cleaned.length > 60) return false;
  if (/[0-9@/:|]/.test(cleaned)) return false;
  if (SECTION_HEADING_STOPWORDS.has(cleaned.toLowerCase())) return false;

  const words = cleaned.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;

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
    .replace(/\b(?:present|current|\d{4}\s*[-–—]\s*(?:\d{4}|present|current))\b/gi, "")
    .trim();

  if (!cleaned || cleaned.length > 120) {
    return { jobTitle: "", organization: "" };
  }

  // Case 1: "<Title> at <Organization>" or "<Title> @ <Organization>"
  const atMatch = cleaned.match(/^(.{2,60}?)\s+(?:at|@)\s+(.{2,80})$/i);
  if (atMatch) {
    return {
      jobTitle: cleanLine(atMatch[1]),
      organization: cleanLine(atMatch[2]),
    };
  }

  // Case 2: "<Title> | <Organization>" or "<Title> — <Organization>" or "<Title>, <Organization>"
  const sepMatch = cleaned.match(/^(.{2,60}?)\s*(?:\||—|–|•|,)\s*(.{2,80})$/);
  if (sepMatch) {
    const left = cleanLine(sepMatch[1]);
    const right = cleanLine(sepMatch[2]);
    // Ignore contact lines or city/state locations with two uppercase letters
    if (
      left &&
      right &&
      !left.includes("@") &&
      !right.includes("@") &&
      !/^[A-Z]{2}$/.test(right) &&
      !/^\+?\d/.test(right)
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
    } else if (/^(?:education|certifications|awards|languages)$/.test(normalizedHeading)) {
      matchedSection = "other";
    }

    if (matchedSection && line.length <= 40) {
      current = matchedSection;
      if (!sections[current]) sections[current] = [];
      continue;
    }

    sections[current].push(line);
  }

  return sections;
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
    const parts = withoutCategory.split(/[,|;/]+/);

    for (const part of parts) {
      const cleaned = cleanLine(part);
      if (
        cleaned.length >= 2 &&
        cleaned.length <= maxLength &&
        !/^https?:\/\//i.test(cleaned) &&
        !cleaned.includes("@")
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

function extractUrls(text: string): {
  socialLinks: ExtractedSocialLink[];
  portfolioLinks: ExtractedPortfolioLink[];
  websiteUrl: string;
} {
  const rawMatches =
    text.match(
      /(?:https?:\/\/[^\s<>()]+|(?:www\.)?(?:linkedin\.com|github\.com|behance\.net|dribbble\.com|x\.com|twitter\.com|instagram\.com)\/[^\s<>()]+)/gi
    ) ?? [];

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
export function parseResumeText(rawText: string): {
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
    "role",
    "position",
    "headline",
  ]);
  let organization = extractLabeledValue(lines, [
    "organization",
    "company",
    "employer",
  ]);

  if (!jobTitle || !organization) {
    const candidateLines = [
      ...headerLines.slice(0, 8),
      ...(sections.experience ?? []).slice(0, 6),
    ];

    for (const line of candidateLines) {
      if (line === fullName) continue;
      if (line.includes("@") || /^https?:\/\//i.test(line)) continue;
      const split = splitRoleAndOrganization(line);
      if (split.jobTitle && !jobTitle) jobTitle = split.jobTitle;
      if (split.organization && !organization) {
        organization = split.organization;
      }
      if (jobTitle && organization) break;
    }
  }

  // Fallback conservative headline under fullName (title only, no invented org)
  if (!jobTitle && fullName) {
    const nameIdx = headerLines.indexOf(fullName);
    if (nameIdx >= 0 && nameIdx + 1 < headerLines.length) {
      const nextLine = headerLines[nameIdx + 1];
      if (
        nextLine.length >= 3 &&
        nextLine.length <= 70 &&
        !nextLine.includes("@") &&
        !/^https?:\/\//i.test(nextLine) &&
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

  const { socialLinks, portfolioLinks, websiteUrl: urlFallback } = extractUrls(rawText);
  const labeledWebsite = extractLabeledValue(lines, ["website", "web", "site"]);
  let websiteUrl = urlFallback;
  if (labeledWebsite) {
    const normalizedSite = /^https?:\/\//i.test(labeledWebsite)
      ? labeledWebsite
      : `https://${labeledWebsite}`;
    try {
      new URL(normalizedSite);
      websiteUrl = normalizedSite;
    } catch {
      // Keep urlFallback if labeled website is malformed
    }
  }

  const parsed: ParsedResumeData = {
    fullName,
    email,
    countryCode,
    phone,
    jobTitle,
    organization,
    about,
    websiteUrl,
    skills,
    services,
    socialLinks,
    portfolioLinks,
  };

  const extractedFieldCount = [
    fullName,
    email,
    phone,
    jobTitle,
    organization,
    about,
    websiteUrl,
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
