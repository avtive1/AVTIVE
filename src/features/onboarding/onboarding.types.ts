import type { AccountType } from "@/features/auth/auth.types";

export type OnboardingStep = 1 | 2 | 3 | 4;

export type OnboardingProfileState = {
  userId: string;
  email: string;
  fullName: string;
  firstName: string;
  initial: string;
  avatarUrl: string | null;
  accountType: AccountType;
  title: string;
  organization: string;
  location: string;
  about: string;
  contactEmail: string;
  countryCode: string;
  phone: string;
  websiteUrl: string;
  linkedinUrl: string;
  selectedTheme: string;
  skills: ExtractedSkillItem[];
  services: string[];
  socialLinks: ExtractedSocialLink[];
  portfolioLinks: ExtractedPortfolioLink[];
  onboardingCompleted: boolean;
  teamPromptCompleted?: boolean;
  serverDraft: PendingResumeDraft | null;
};

export type ResumeDocumentType = "PDF" | "DOCX" | "TXT";

export type ResumeExtractionMethod = "text" | "ocr" | "docx" | "txt";

export type ValidatedResumeFile = {
  name: string;
  size: number;
  type: string;
  extensionLabel: ResumeDocumentType;
};

export type ResumeValidationResult =
  | { ok: true; file: ValidatedResumeFile }
  | { ok: false; error: string };

export type ExtractedSkillItem = {
  id: string;
  name: string;
  featured: boolean;
};

export type ExtractedSocialLink = {
  platform: string;
  username: string;
};

export type ExtractedPortfolioLink = {
  id: string;
  platform: string;
  username: string;
};

export type ParsedResumeData = {
  fullName: string;
  email: string;
  countryCode: string;
  phone: string;
  jobTitle: string;
  organization: string;
  about: string;
  websiteUrl: string;
  location?: string;
  skills: ExtractedSkillItem[];
  services: string[];
  socialLinks: ExtractedSocialLink[];
  portfolioLinks: ExtractedPortfolioLink[];
  experienceHighlights?: string[];
  educationHighlights?: string[];
};

export type ResumeStorageStatus = {
  uploaded: boolean;
  bucket: "resumes";
  path: string | null;
  error?: string;
};

export type ResumeUploadApiResponse =
  | {
      ok: true;
      fileName: string;
      fileSize: number;
      fileType: ResumeDocumentType;
      extractionMethod?: ResumeExtractionMethod;
      pagesProcessed?: number;
      totalPages?: number;
      storage: ResumeStorageStatus;
      parsed: ParsedResumeData;
      extractedFieldCount: number;
      missingFields?: string[];
      warnings: string[];
    }
  | {
      ok: false;
      code:
        | "UNAUTHORIZED"
        | "FORBIDDEN"
        | "CONFIGURATION_ERROR"
        | "UNSUPPORTED_FILE"
        | "EMPTY_FILE"
        | "FILE_TOO_LARGE"
        | "TOO_MANY_PAGES"
        | "SCANNED_PDF"
        | "OCR_FAILED"
        | "ENCRYPTED_PDF"
        | "UNREADABLE_FILE"
        | "NOT_A_RESUME"
        | "AMBIGUOUS_RESUME"
        | "PARSE_FAILED";
      error: string;
      storage?: ResumeStorageStatus;
    };

export type OnboardingDraftSource = "resume" | "linkedin" | "manual";

export type PendingResumeDraft = {
  userId: string;
  source?: OnboardingDraftSource;
  fileName: string;
  fileSize?: number;
  fileType: ResumeDocumentType;
  extractionMethod?: ResumeExtractionMethod;
  storagePath: string | null;
  warnings: string[];
  missingFields?: string[];
  selectedTheme?: string;
  parsed: ParsedResumeData;
  edited?: Partial<ParsedResumeData>;
  createdAt: string;
  updatedAt?: string;
};

export type OnboardingActionResult =
  | { ok: true; redirectTo: string; notice?: string }
  | { ok: false; fieldErrors?: Record<string, string>; formError: string };
