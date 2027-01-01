"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  CloudUpload,
  FileCheck2,
  GraduationCap,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { SkillsPicker } from "@/components/ui/skills-picker";
import { formatFileSize, validateResumeFile } from "../onboarding.schemas";
import type {
  ExtractedPortfolioLink,
  ExtractedSkillItem,
  ExtractedSocialLink,
  ParsedResumeData,
  ResumeExtractionMethod,
  ResumeUploadApiResponse,
  ValidatedResumeFile,
} from "../onboarding.types";
import {
  clearPendingResumeDraft,
  savePendingResumeDraft,
} from "../resume-draft";
import { OnboardingModalShell } from "./OnboardingModalShell";

type ResumeUploadModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  nextPath?: string;
};

type UploadStage =
  | "idle"
  | "file_selected"
  | "uploading"
  | "reading"
  | "extracting"
  | "completed"
  | "missing_info"
  | "error";

const RETRYABLE_ERROR_CODES = new Set<string>([
  "OCR_FAILED",
  "PARSE_FAILED",
  "CONFIGURATION_ERROR",
  "NETWORK_ERROR",
]);

function formatExtractionMethod(method?: ResumeExtractionMethod): string {
  switch (method) {
    case "ocr":
      return "OCR";
    case "docx":
      return "DOCX";
    case "txt":
      return "TXT";
    default:
      return "PDF";
  }
}

function summarizeMissingFields(
  parsed: ParsedResumeData,
  apiMissing?: string[]
): string[] {
  const missing: string[] = [];
  if (!parsed.fullName.trim()) missing.push("Full Name");
  if (!parsed.jobTitle.trim()) missing.push("Job Title");
  if (!parsed.organization.trim()) missing.push("Organization");
  if (!parsed.email.trim()) missing.push("Email");
  if (!parsed.phone.trim()) missing.push("Phone");
  if (!parsed.location?.trim()) missing.push("Location");
  if (!parsed.about.trim()) missing.push("About");
  if (parsed.skills.length === 0) missing.push("Skills");
  if (missing.length === 0 && Array.isArray(apiMissing)) {
    return apiMissing;
  }
  return missing;
}

function FieldStatusBadge({
  originalValue,
  currentValue,
}: {
  originalValue: string;
  currentValue: string;
}) {
  const hasOriginal = Boolean(originalValue.trim());
  const hasCurrent = Boolean(currentValue.trim());
  const isEdited = hasOriginal && currentValue.trim() !== originalValue.trim();

  if (isEdited) {
    return (
      <span className="inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-[#335CFF]">
        Edited
      </span>
    );
  }
  if (hasOriginal && hasCurrent) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
        Extracted ✓
      </span>
    );
  }
  if (!hasCurrent) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
        Missing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-[#335CFF]">
      Added
    </span>
  );
}

/**
 * Resume upload and automatic Indeed-style editable OCR extraction review modal.
 * - Shows explicit OCR processing stages without timer-based auto-navigation.
 * - Automatically opens an expanded editable review popup after extraction completes,
 *   covering every parser-supported field with Extracted / Missing / Edited badges.
 * - Provides Confirm & Continue, Edit Later (preserves draft), and Replace Resume
 *   (with explicit overwrite warning before discarding edits).
 * - Manually edited values always take priority over raw OCR output in `draft.edited`.
 */
export function ResumeUploadModal({
  open,
  onOpenChange,
  userId,
  nextPath = "",
}: ResumeUploadModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const extractPhaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
      xhrRef.current = null;
      inFlightRef.current = false;
      if (extractPhaseTimerRef.current) {
        clearTimeout(extractPhaseTimerRef.current);
        extractPhaseTimerRef.current = null;
      }
    };
  }, []);

  const [rawFile, setRawFile] = useState<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<ValidatedResumeFile | null>(
    null
  );
  const [stage, setStage] = useState<UploadStage>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [errorCode, setErrorCode] = useState<string>("");
  const [result, setResult] = useState<
    Extract<ResumeUploadApiResponse, { ok: true }> | null
  >(null);

  // Full editable review state across all parser-supported fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+1");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [organization, setOrganization] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [about, setAbout] = useState("");
  const [skills, setSkills] = useState<ExtractedSkillItem[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [newService, setNewService] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [otherSocialLinks, setOtherSocialLinks] = useState<ExtractedSocialLink[]>([]);
  const [newSocialPlatform, setNewSocialPlatform] = useState("github");
  const [newSocialUrl, setNewSocialUrl] = useState("");
  const [portfolioLinks, setPortfolioLinks] = useState<ExtractedPortfolioLink[]>([]);
  const [newPortfolioUrl, setNewPortfolioUrl] = useState("");
  const [experienceHighlights, setExperienceHighlights] = useState<string[]>([]);
  const [educationHighlights, setEducationHighlights] = useState<string[]>([]);
  const [newExperience, setNewExperience] = useState("");
  const [newEducation, setNewEducation] = useState("");

  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [continuing, setContinuing] = useState(false);

  const hydrateReviewFields = (parsed: ParsedResumeData) => {
    setFullName(parsed.fullName ?? "");
    setEmail(parsed.email ?? "");
    setCountryCode(parsed.countryCode || "+1");
    setPhone(parsed.phone ?? "");
    setLocation(parsed.location ?? "");
    setJobTitle(parsed.jobTitle ?? "");
    setOrganization(parsed.organization ?? "");
    setWebsiteUrl(parsed.websiteUrl ?? "");
    setAbout(parsed.about ?? "");
    setSkills(Array.isArray(parsed.skills) ? parsed.skills : []);
    setServices(Array.isArray(parsed.services) ? parsed.services : []);
    const allSocials = Array.isArray(parsed.socialLinks) ? parsed.socialLinks : [];
    const li = allSocials.find((s) => s.platform.toLowerCase() === "linkedin");
    setLinkedinUrl(li?.username ?? "");
    setOtherSocialLinks(
      allSocials.filter((s) => s.platform.toLowerCase() !== "linkedin")
    );
    setPortfolioLinks(
      Array.isArray(parsed.portfolioLinks) ? parsed.portfolioLinks : []
    );
    setExperienceHighlights(
      Array.isArray(parsed.experienceHighlights) ? parsed.experienceHighlights : []
    );
    setEducationHighlights(
      Array.isArray(parsed.educationHighlights) ? parsed.educationHighlights : []
    );
    setConfirmReplaceOpen(false);
  };

  const buildReviewedData = (): ParsedResumeData => {
    const mergedSocialLinks: ExtractedSocialLink[] = [];
    if (linkedinUrl.trim()) {
      mergedSocialLinks.push({
        platform: "linkedin",
        username: linkedinUrl.trim(),
      });
    }
    for (const item of otherSocialLinks) {
      if (item.platform.trim() && item.username.trim()) {
        mergedSocialLinks.push({
          platform: item.platform.trim().toLowerCase(),
          username: item.username.trim(),
        });
      }
    }

    const cleanedPortfolio = portfolioLinks
      .map((item) => ({ ...item, username: item.username.trim() }))
      .filter((item) => Boolean(item.username));

    return {
      fullName: fullName.trim(),
      email: email.trim(),
      countryCode: countryCode || "+1",
      phone: phone.trim(),
      location: location.trim(),
      jobTitle: jobTitle.trim(),
      organization: organization.trim(),
      about: about.trim(),
      websiteUrl: websiteUrl.trim(),
      skills: skills.slice(0, 20),
      services: services.map((s) => s.trim()).filter(Boolean).slice(0, 12),
      socialLinks: mergedSocialLinks.slice(0, 12),
      portfolioLinks: cleanedPortfolio.slice(0, 10),
      experienceHighlights: experienceHighlights
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8),
      educationHighlights: educationHighlights
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6),
    };
  };

  const persistDraftSnapshot = (reviewed: ParsedResumeData) => {
    if (!result || !selectedFile) return;
    const missing = summarizeMissingFields(reviewed);
    const nowIso = new Date().toISOString();

    savePendingResumeDraft({
      userId,
      source: "resume",
      fileName: selectedFile.name,
      fileSize: selectedFile.size,
      fileType: result.fileType,
      extractionMethod: result.extractionMethod,
      storagePath: result.storage.path,
      warnings: result.warnings,
      missingFields: missing,
      parsed: result.parsed,
      edited: reviewed,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (typeof fetch === "function") {
      void fetch("/api/onboarding/draft", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "resume",
          editedFields: reviewed,
        }),
      }).catch(() => {});
    }
  };

  const buildNextUrl = (basePath: string, sourceParam: string) => {
    const params = new URLSearchParams();
    params.set("source", sourceParam);
    if (nextPath) params.set("next", nextPath);
    return `${basePath}?${params.toString()}`;
  };

  const handleConfirmAndContinue = () => {
    if (continuing) return;
    setContinuing(true);
    const reviewed = buildReviewedData();
    persistDraftSnapshot(reviewed);
    onOpenChange(false);
    router.push(buildNextUrl("/onboarding/style", "resume"));
  };

  const handleEditLater = () => {
    const reviewed = buildReviewedData();
    persistDraftSnapshot(reviewed);
    onOpenChange(false);
  };

  const cancelInFlight = () => {
    xhrRef.current?.abort();
    xhrRef.current = null;
    inFlightRef.current = false;
    if (extractPhaseTimerRef.current) {
      clearTimeout(extractPhaseTimerRef.current);
      extractPhaseTimerRef.current = null;
    }
    setStage("idle");
    setUploadProgress(0);
  };

  const uploadAndParseFile = async (file: File, meta: ValidatedResumeFile) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setStage("uploading");
    setUploadProgress(0);
    setErrorMessage("");
    setErrorCode("");
    setResult(null);
    setConfirmReplaceOpen(false);

    try {
      const response = await new Promise<ResumeUploadApiResponse>(
        (resolve, reject) => {
          xhrRef.current?.abort();
          const xhr = new XMLHttpRequest();
          xhrRef.current = xhr;
          xhr.timeout = 65_000;
          const formData = new FormData();
          formData.append("file", file);

          xhr.upload.addEventListener("progress", (event) => {
            if (event.lengthComputable && event.total > 0) {
              const pct = Math.min(
                98,
                Math.round((event.loaded / event.total) * 100)
              );
              setUploadProgress(pct);
            }
          });

          xhr.upload.addEventListener("load", () => {
            setUploadProgress(100);
            setStage("reading");
            if (extractPhaseTimerRef.current) {
              clearTimeout(extractPhaseTimerRef.current);
            }
            extractPhaseTimerRef.current = setTimeout(() => {
              setStage((prev) => (prev === "reading" ? "extracting" : prev));
            }, 900);
          });

          xhr.addEventListener("load", () => {
            xhrRef.current = null;
            if (extractPhaseTimerRef.current) {
              clearTimeout(extractPhaseTimerRef.current);
              extractPhaseTimerRef.current = null;
            }
            try {
              const json = JSON.parse(
                xhr.responseText
              ) as ResumeUploadApiResponse;
              resolve(json);
            } catch {
              reject(new Error("Unexpected server response during resume upload."));
            }
          });

          xhr.addEventListener("timeout", () => {
            xhrRef.current = null;
            if (extractPhaseTimerRef.current) {
              clearTimeout(extractPhaseTimerRef.current);
              extractPhaseTimerRef.current = null;
            }
            reject(
              new Error(
                "Resume processing timed out. Try a clearer or smaller PDF/DOCX, or enter your details manually."
              )
            );
          });

          xhr.addEventListener("error", () => {
            xhrRef.current = null;
            if (extractPhaseTimerRef.current) {
              clearTimeout(extractPhaseTimerRef.current);
              extractPhaseTimerRef.current = null;
            }
            reject(
              new Error(
                "Network error while uploading resume. Check your connection and retry."
              )
            );
          });

          xhr.addEventListener("abort", () => {
            xhrRef.current = null;
            if (extractPhaseTimerRef.current) {
              clearTimeout(extractPhaseTimerRef.current);
              extractPhaseTimerRef.current = null;
            }
            reject(new Error("UPLOAD_ABORTED"));
          });

          xhr.open("POST", "/api/onboarding/resume");
          xhr.send(formData);
        }
      );

      if (!response.ok) {
        setStage("error");
        setErrorCode(response.code);
        setErrorMessage(response.error);
        return;
      }

      const missing = summarizeMissingFields(response.parsed, response.missingFields);

      clearPendingResumeDraft(userId);
      savePendingResumeDraft({
        userId,
        source: "resume",
        fileName: meta.name,
        fileSize: meta.size,
        fileType: response.fileType,
        extractionMethod: response.extractionMethod,
        storagePath: response.storage.path,
        warnings: response.warnings,
        missingFields: missing,
        parsed: response.parsed,
        createdAt: new Date().toISOString(),
      });

      setResult(response);
      hydrateReviewFields(response.parsed);
      setContinuing(false);

      const missingCore =
        !response.parsed.jobTitle.trim() ||
        !response.parsed.organization.trim() ||
        (!response.parsed.email.trim() && !response.parsed.phone.trim());
      setStage(missingCore ? "missing_info" : "completed");
    } catch (err) {
      if (err instanceof Error && err.message === "UPLOAD_ABORTED") {
        return;
      }
      setStage("error");
      setErrorCode("NETWORK_ERROR");
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to process this resume right now."
      );
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleCandidateFiles = (files: FileList | null | undefined) => {
    if (!files || files.length === 0) return;
    if (inFlightRef.current) return;

    setErrorMessage("");
    setErrorCode("");

    if (files.length > 1) {
      setRawFile(null);
      setSelectedFile(null);
      setResult(null);
      setStage("error");
      setErrorCode("UNSUPPORTED_FILE");
      setErrorMessage(
        "Please upload only one resume file at a time. Select a single PDF, DOCX, or TXT file."
      );
      return;
    }

    const file = files[0];
    const validation = validateResumeFile(file);
    if (!validation.ok || !file) {
      setRawFile(null);
      setSelectedFile(null);
      setResult(null);
      setStage("error");
      setErrorCode("UNSUPPORTED_FILE");
      setErrorMessage(
        validation.ok
          ? "Please select a valid PDF, DOCX, or TXT resume."
          : validation.error
      );
      return;
    }

    setRawFile(file);
    setSelectedFile(validation.file);
    setStage("file_selected");
    void uploadAndParseFile(file, validation.file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleCandidateFiles(e.target.files);
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleCandidateFiles(e.dataTransfer.files);
  };

  const handleContinueManually = () => {
    cancelInFlight();
    onOpenChange(false);
    router.push(buildNextUrl("/onboarding/style", "manual"));
  };

  const handleAddService = () => {
    const cleaned = newService.trim().replace(/\s+/g, " ");
    if (!cleaned || services.length >= 12) return;
    if (services.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setNewService("");
      return;
    }
    setServices((prev) => [...prev, cleaned.slice(0, 60)]);
    setNewService("");
  };

  const handleAddSocialLink = () => {
    const cleaned = newSocialUrl.trim();
    if (!cleaned || otherSocialLinks.length >= 11) return;
    setOtherSocialLinks((prev) => [
      ...prev.filter((item) => item.platform !== newSocialPlatform),
      { platform: newSocialPlatform, username: cleaned },
    ]);
    setNewSocialUrl("");
  };

  const handleAddPortfolioLink = () => {
    const cleaned = newPortfolioUrl.trim();
    if (!cleaned || portfolioLinks.length >= 10) return;
    setPortfolioLinks((prev) => [
      ...prev,
      {
        id: `portfolio-${Date.now()}-${prev.length}`,
        platform: "portfolio",
        username: cleaned,
      },
    ]);
    setNewPortfolioUrl("");
  };

  const handleAddExperience = () => {
    const cleaned = newExperience.trim();
    if (!cleaned || experienceHighlights.length >= 8) return;
    setExperienceHighlights((prev) => [...prev, cleaned]);
    setNewExperience("");
  };

  const handleAddEducation = () => {
    const cleaned = newEducation.trim();
    if (!cleaned || educationHighlights.length >= 6) return;
    setEducationHighlights((prev) => [...prev, cleaned]);
    setNewEducation("");
  };

  const busy =
    stage === "file_selected" ||
    stage === "uploading" ||
    stage === "reading" ||
    stage === "extracting";
  const isSuccess =
    (stage === "completed" || stage === "missing_info") &&
    Boolean(selectedFile) &&
    Boolean(result);
  const canRetry =
    Boolean(rawFile && selectedFile) && RETRYABLE_ERROR_CODES.has(errorCode);

  const originalParsed = result?.parsed;
  const originalLinkedin =
    originalParsed?.socialLinks?.find(
      (s) => s.platform.toLowerCase() === "linkedin"
    )?.username ?? "";

  const currentMissingCount = isSuccess
    ? summarizeMissingFields(buildReviewedData()).length
    : 0;
  const totalTrackedFields = 8;
  const extractedCount = Math.max(0, totalTrackedFields - currentMissingCount);

  return (
    <OnboardingModalShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          if (isSuccess) {
            // Closing review modal preserves the reviewed draft cleanly
            persistDraftSnapshot(buildReviewedData());
          } else {
            cancelInFlight();
          }
        }
        onOpenChange(nextOpen);
      }}
      maxWidthClass={isSuccess ? "max-w-[780px]" : "max-w-[440px]"}
      title={isSuccess ? "Review Your Extracted Information" : "Upload Resume"}
      description={
        isSuccess
          ? "We've extracted information from your resume. Please review and make any changes before continuing."
          : "Upload PDF, DOCX, or TXT (max 10 MB)"
      }
      icon={
        isSuccess ? (
          <CheckCircle2 className="size-6 text-emerald-600" />
        ) : (
          <Upload className="size-5 text-gray-500" />
        )
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple={false}
        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Choose resume file"
      />

      {isSuccess && selectedFile && result && originalParsed ? (
        <div className="space-y-5" data-testid="resume-ocr-result">
          {/* File & Extraction Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg bg-[#335CFF] px-1.5 text-[11px] font-bold tracking-wide text-white">
                {result.fileType}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900">
                  {selectedFile.name}
                </p>
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
                  <span>{formatFileSize(selectedFile.size)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatExtractionMethod(result.extractionMethod)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-emerald-700">
                    Extraction Complete
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                {extractedCount}/{totalTrackedFields} Extracted
              </span>
              {currentMissingCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                  {currentMissingCount} Missing
                </span>
              ) : null}
            </div>
          </div>

          {result.warnings.length > 0 ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div className="space-y-0.5">
                {result.warnings.map((w, idx) => (
                  <p key={idx}>{w}</p>
                ))}
              </div>
            </div>
          ) : null}

          {/* Section 1: Personal Information */}
          <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <User className="size-4 text-[#335CFF]" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-wide text-gray-900 uppercase">
                Personal Information
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-name" className="text-xs font-medium text-gray-700">
                    Full Name
                  </Label>
                  <FieldStatusBadge originalValue={originalParsed.fullName} currentValue={fullName} />
                </div>
                <Input
                  id="ocr-preview-name"
                  value={fullName}
                  maxLength={100}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="h-9 rounded-lg border-gray-200 bg-white text-sm"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-email" className="text-xs font-medium text-gray-700">
                    Email
                  </Label>
                  <FieldStatusBadge originalValue={originalParsed.email} currentValue={email} />
                </div>
                <Input
                  id="ocr-preview-email"
                  type="email"
                  value={email}
                  maxLength={160}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="h-9 rounded-lg border-gray-200 bg-white text-sm"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-phone" className="text-xs font-medium text-gray-700">
                    Phone Number
                  </Label>
                  <FieldStatusBadge originalValue={originalParsed.phone} currentValue={phone} />
                </div>
                <PhoneInput
                  id="ocr-preview-phone"
                  size="md"
                  countryCode={countryCode}
                  phone={phone}
                  onChange={({ countryCode: nextCc, phone: nextPhone }) => {
                    setCountryCode(nextCc);
                    setPhone(nextPhone);
                  }}
                  placeholder="Enter phone number"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-location" className="text-xs font-medium text-gray-700">
                    Location
                  </Label>
                  <FieldStatusBadge
                    originalValue={originalParsed.location ?? ""}
                    currentValue={location}
                  />
                </div>
                <Input
                  id="ocr-preview-location"
                  value={location}
                  maxLength={120}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City, Country"
                  className="h-9 rounded-lg border-gray-200 bg-white text-sm"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Professional Information */}
          <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <Briefcase className="size-4 text-[#335CFF]" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-wide text-gray-900 uppercase">
                Professional Information
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-role" className="text-xs font-medium text-gray-700">
                    Job Title
                  </Label>
                  <FieldStatusBadge originalValue={originalParsed.jobTitle} currentValue={jobTitle} />
                </div>
                <Input
                  id="ocr-preview-role"
                  value={jobTitle}
                  maxLength={120}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Product Manager"
                  className="h-9 rounded-lg border-gray-200 bg-white text-sm"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-org" className="text-xs font-medium text-gray-700">
                    Organization
                  </Label>
                  <FieldStatusBadge
                    originalValue={originalParsed.organization}
                    currentValue={organization}
                  />
                </div>
                <Input
                  id="ocr-preview-org"
                  value={organization}
                  maxLength={120}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="Company or studio name"
                  className="h-9 rounded-lg border-gray-200 bg-white text-sm"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-site" className="text-xs font-medium text-gray-700">
                    Website
                  </Label>
                  <FieldStatusBadge
                    originalValue={originalParsed.websiteUrl}
                    currentValue={websiteUrl}
                  />
                </div>
                <Input
                  id="ocr-preview-site"
                  value={websiteUrl}
                  maxLength={250}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="h-9 rounded-lg border-gray-200 bg-white text-sm"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ocr-preview-about" className="text-xs font-medium text-gray-700">
                    About / Professional Summary
                  </Label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-gray-400">
                      {about.length}/200
                    </span>
                    <FieldStatusBadge originalValue={originalParsed.about} currentValue={about} />
                  </div>
                </div>
                <textarea
                  id="ocr-preview-about"
                  rows={3}
                  maxLength={200}
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  placeholder="Brief summary of your role, strengths, or networking focus"
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#335CFF] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Skills & Services */}
          <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-[#335CFF]" aria-hidden="true" />
                <h3 className="text-xs font-semibold tracking-wide text-gray-900 uppercase">
                  Skills &amp; Services
                </h3>
              </div>
              <FieldStatusBadge
                originalValue={originalParsed.skills.length > 0 ? "extracted" : ""}
                currentValue={skills.length > 0 ? "present" : ""}
              />
            </div>

            <SkillsPicker
              inputId="ocr-review-skills"
              skills={skills}
              onChange={(next) => setSkills(next)}
              maxSkills={20}
              maxFeatured={5}
              allowInlineEdit
              compact
            />

            <div className="space-y-2 border-t border-gray-100 pt-3">
              <Label htmlFor="ocr-review-service" className="text-xs font-medium text-gray-700">
                Services ({services.length}/12)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="ocr-review-service"
                  value={newService}
                  maxLength={60}
                  onChange={(e) => setNewService(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddService();
                    }
                  }}
                  placeholder="Add a service you offer"
                  className="h-9 flex-1 rounded-lg border-gray-200 bg-white text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddService}
                  disabled={!newService.trim() || services.length >= 12}
                  className="h-9 shrink-0 gap-1 rounded-lg border-gray-200 px-3 text-xs font-semibold"
                >
                  <Plus className="size-3.5" />
                  <span>Add</span>
                </Button>
              </div>
              {services.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {services.map((service) => (
                    <span
                      key={service}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs text-[#335CFF]"
                    >
                      <span>{service}</span>
                      <button
                        type="button"
                        aria-label={`Remove service ${service}`}
                        onClick={() =>
                          setServices((prev) => prev.filter((item) => item !== service))
                        }
                        className="hover:text-red-600"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </section>

          {/* Section 4: Social & Portfolio Links */}
          <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <Link2 className="size-4 text-[#335CFF]" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-wide text-gray-900 uppercase">
                Social &amp; Portfolio Links
              </h3>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="ocr-preview-linkedin" className="text-xs font-medium text-gray-700">
                  LinkedIn
                </Label>
                <FieldStatusBadge originalValue={originalLinkedin} currentValue={linkedinUrl} />
              </div>
              <Input
                id="ocr-preview-linkedin"
                value={linkedinUrl}
                maxLength={250}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/your-name"
                className="h-9 rounded-lg border-gray-200 bg-white text-sm"
              />
            </div>

            {otherSocialLinks.length > 0 ? (
              <div className="space-y-1.5">
                {otherSocialLinks.map((link) => (
                  <div
                    key={link.platform}
                    className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-2.5 py-1.5"
                  >
                    <span className="w-20 shrink-0 text-[11px] font-semibold uppercase text-gray-600">
                      {link.platform}
                    </span>
                    <Input
                      aria-label={`${link.platform} URL`}
                      value={link.username}
                      maxLength={250}
                      onChange={(e) =>
                        setOtherSocialLinks((prev) =>
                          prev.map((item) =>
                            item.platform === link.platform
                              ? { ...item, username: e.target.value }
                              : item
                          )
                        )
                      }
                      className="h-8 flex-1 rounded-md border-gray-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${link.platform}`}
                      onClick={() =>
                        setOtherSocialLinks((prev) =>
                          prev.filter((item) => item.platform !== link.platform)
                        )
                      }
                      className="text-gray-400 hover:text-red-600"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Social platform"
                value={newSocialPlatform}
                onChange={(e) => setNewSocialPlatform(e.target.value)}
                className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700"
              >
                <option value="github">GitHub</option>
                <option value="twitter">X / Twitter</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="behance">Behance</option>
                <option value="dribbble">Dribbble</option>
              </select>
              <Input
                value={newSocialUrl}
                maxLength={250}
                onChange={(e) => setNewSocialUrl(e.target.value)}
                placeholder="https://..."
                className="h-9 min-w-[160px] flex-1 rounded-lg border-gray-200 bg-white text-xs"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleAddSocialLink}
                disabled={!newSocialUrl.trim()}
                className="h-9 shrink-0 gap-1 rounded-lg border-gray-200 px-3 text-xs font-semibold"
              >
                <Plus className="size-3.5" />
                <span>Add</span>
              </Button>
            </div>

            <div className="space-y-2 border-t border-gray-100 pt-3">
              <Label htmlFor="ocr-portfolio-input" className="text-xs font-medium text-gray-700">
                Portfolio Links ({portfolioLinks.length}/10)
              </Label>
              {portfolioLinks.map((link) => (
                <div key={link.id} className="flex items-center gap-2">
                  <Input
                    value={link.username}
                    maxLength={250}
                    onChange={(e) =>
                      setPortfolioLinks((prev) =>
                        prev.map((item) =>
                          item.id === link.id
                            ? { ...item, username: e.target.value }
                            : item
                        )
                      )
                    }
                    className="h-8 flex-1 rounded-lg border-gray-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    aria-label="Remove portfolio link"
                    onClick={() =>
                      setPortfolioLinks((prev) =>
                        prev.filter((item) => item.id !== link.id)
                      )
                    }
                    className="text-gray-400 hover:text-red-600"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input
                  id="ocr-portfolio-input"
                  value={newPortfolioUrl}
                  maxLength={250}
                  onChange={(e) => setNewPortfolioUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddPortfolioLink();
                    }
                  }}
                  placeholder="https://portfolio.example.com"
                  className="h-9 flex-1 rounded-lg border-gray-200 bg-white text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddPortfolioLink}
                  disabled={!newPortfolioUrl.trim() || portfolioLinks.length >= 10}
                  className="h-9 shrink-0 gap-1 rounded-lg border-gray-200 px-3 text-xs font-semibold"
                >
                  <Plus className="size-3.5" />
                  <span>Add</span>
                </Button>
              </div>
            </div>
          </section>

          {/* Section 5: Professional Background (Experience & Education Highlights) */}
          <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
              <GraduationCap className="size-4 text-[#335CFF]" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-wide text-gray-900 uppercase">
                Professional Background
              </h3>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ocr-exp-input" className="text-xs font-medium text-gray-700">
                Experience Highlights ({experienceHighlights.length}/8)
              </Label>
              {experienceHighlights.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={item}
                    maxLength={200}
                    onChange={(e) =>
                      setExperienceHighlights((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v))
                      )
                    }
                    className="h-8 flex-1 rounded-lg border-gray-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    aria-label="Remove experience highlight"
                    onClick={() =>
                      setExperienceHighlights((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="text-gray-400 hover:text-red-600"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input
                  id="ocr-exp-input"
                  value={newExperience}
                  maxLength={200}
                  onChange={(e) => setNewExperience(e.target.value)}
                  placeholder="Add role or experience highlight"
                  className="h-9 flex-1 rounded-lg border-gray-200 bg-white text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddExperience}
                  disabled={!newExperience.trim() || experienceHighlights.length >= 8}
                  className="h-9 shrink-0 gap-1 rounded-lg border-gray-200 px-3 text-xs font-semibold"
                >
                  <Plus className="size-3.5" />
                  <span>Add</span>
                </Button>
              </div>
            </div>

            <div className="space-y-2 border-t border-gray-100 pt-3">
              <Label htmlFor="ocr-edu-input" className="text-xs font-medium text-gray-700">
                Education Highlights ({educationHighlights.length}/6)
              </Label>
              {educationHighlights.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={item}
                    maxLength={200}
                    onChange={(e) =>
                      setEducationHighlights((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v))
                      )
                    }
                    className="h-8 flex-1 rounded-lg border-gray-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    aria-label="Remove education highlight"
                    onClick={() =>
                      setEducationHighlights((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="text-gray-400 hover:text-red-600"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input
                  id="ocr-edu-input"
                  value={newEducation}
                  maxLength={200}
                  onChange={(e) => setNewEducation(e.target.value)}
                  placeholder="Add degree or school"
                  className="h-9 flex-1 rounded-lg border-gray-200 bg-white text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddEducation}
                  disabled={!newEducation.trim() || educationHighlights.length >= 6}
                  className="h-9 shrink-0 gap-1 rounded-lg border-gray-200 px-3 text-xs font-semibold"
                >
                  <Plus className="size-3.5" />
                  <span>Add</span>
                </Button>
              </div>
            </div>
          </section>

          {/* Replace Resume overwrite warning */}
          {confirmReplaceOpen ? (
            <div
              role="alertdialog"
              aria-label="Confirm replacing resume"
              className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <p>
                  Replacing this resume will discard your current extracted
                  details and edits. Do you want to continue?
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmReplaceOpen(false)}
                  className="h-8 rounded-lg border-amber-300 bg-white px-3 text-xs font-medium text-gray-800"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setConfirmReplaceOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="h-8 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  Yes, Replace
                </Button>
              </div>
            </div>
          ) : null}

          {/* Three Clear Popup Actions */}
          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={continuing}
                onClick={handleEditLater}
                className="h-10 rounded-lg border-gray-200 bg-white px-4 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Edit Later
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={continuing}
                onClick={() => setConfirmReplaceOpen(true)}
                className="h-10 rounded-lg px-3 text-xs font-semibold text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              >
                Replace Resume
              </Button>
            </div>

            <Button
              type="button"
              disabled={continuing}
              onClick={handleConfirmAndContinue}
              className="h-10 gap-2 rounded-lg bg-[#335CFF] px-5 text-sm font-semibold text-white hover:bg-[#294EE0]"
            >
              {continuing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <span>Confirm &amp; Continue</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center rounded-xl border border-dashed px-5 py-7 text-center transition-colors ${
              dragging
                ? "border-[#335CFF] bg-blue-50/40"
                : "border-gray-200 bg-white"
            }`}
          >
            {busy ? (
              <div className="w-full space-y-3" data-testid="resume-ocr-progress">
                <Loader2 className="mx-auto size-6 animate-spin text-[#335CFF]" />
                <p className="text-sm font-semibold text-gray-900">
                  {stage === "file_selected"
                    ? `Preparing ${selectedFile?.name ?? "resume"}...`
                    : stage === "uploading"
                      ? `Uploading ${selectedFile?.name ?? "resume"} (${uploadProgress}%)...`
                      : stage === "reading"
                        ? "Reading document pages & text layer..."
                        : "Extracting profile details (running local OCR if scanned)..."}
                </p>
                {selectedFile ? (
                  <p className="text-xs text-gray-500">
                    {formatFileSize(selectedFile.size)} ·{" "}
                    {selectedFile.extensionLabel}
                  </p>
                ) : null}

                <div className="mx-auto flex max-w-[280px] items-center justify-between text-[11px] text-gray-500">
                  <span
                    className={
                      stage === "uploading"
                        ? "font-semibold text-[#335CFF]"
                        : "text-emerald-600"
                    }
                  >
                    1. Upload
                  </span>
                  <span
                    className={
                      stage === "reading"
                        ? "font-semibold text-[#335CFF]"
                        : stage === "extracting"
                          ? "text-emerald-600"
                          : ""
                    }
                  >
                    2. Read
                  </span>
                  <span
                    className={
                      stage === "extracting" ? "font-semibold text-[#335CFF]" : ""
                    }
                  >
                    3. Extract / OCR
                  </span>
                </div>

                <div className="mx-auto h-2 w-full max-w-[280px] overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-[#335CFF] transition-all duration-300"
                    style={{
                      width: `${
                        stage === "file_selected"
                          ? 10
                          : stage === "uploading"
                            ? Math.max(15, Math.round(uploadProgress * 0.5))
                            : stage === "reading"
                              ? 72
                              : 92
                      }%`,
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={cancelInFlight}
                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800"
                >
                  <X className="size-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            ) : (
              <>
                <CloudUpload className="mb-3 size-6 text-gray-500" />
                <p className="text-sm font-medium text-gray-800">
                  Choose one resume file or drag &amp; drop it here.
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  PDF (text or scanned), DOCX, or TXT, up to 10 MB. Processed
                  privately on our server.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 rounded-lg border-gray-200 bg-white px-4 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <FileCheck2 className="size-3.5" />
                    <span>Browse File</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleContinueManually}
                    className="h-9 rounded-lg px-3 text-xs font-medium text-[#335CFF]"
                  >
                    Enter Manually Instead
                  </Button>
                </div>
              </>
            )}
          </div>

          {stage === "error" && errorMessage ? (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-semibold text-gray-800 underline underline-offset-2"
                >
                  Choose another file
                </button>
                {canRetry ? (
                  <button
                    type="button"
                    onClick={() =>
                      rawFile &&
                      selectedFile &&
                      void uploadAndParseFile(rawFile, selectedFile)
                    }
                    className="inline-flex items-center gap-1 font-semibold text-red-800 underline underline-offset-2"
                  >
                    <RotateCcw className="size-3" />
                    <span>Retry</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleContinueManually}
                  className="font-semibold text-[#335CFF] underline underline-offset-2"
                >
                  Enter details manually
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </OnboardingModalShell>
  );
}
