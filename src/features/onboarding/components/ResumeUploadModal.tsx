"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  FileCheck2,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatFileSize, validateResumeFile } from "../onboarding.schemas";
import type {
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
  result: Extract<ResumeUploadApiResponse, { ok: true }>
): string[] {
  if (Array.isArray(result.missingFields) && result.missingFields.length > 0) {
    return result.missingFields;
  }
  const missing: string[] = [];
  if (!result.parsed.fullName.trim()) missing.push("Full Name");
  if (!result.parsed.jobTitle.trim()) missing.push("Job Title");
  if (!result.parsed.organization.trim()) missing.push("Organization");
  if (!result.parsed.email.trim()) missing.push("Email");
  if (!result.parsed.phone.trim()) missing.push("Phone");
  if (!result.parsed.about.trim()) missing.push("About");
  if (result.parsed.skills.length === 0) missing.push("Skills");
  return missing;
}

/**
 * Resume upload and local text/OCR extraction modal matching Avtive Figma Pages 23 & 33.
 * - Shows explicit OCR processing stages without timer-based auto-navigation.
 * - Displays actual extracted fields, missing fields needing manual input, and warnings.
 * - Gives the user an explicit Continue action to Pick Your Style (Step 2) or Review (Step 3).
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
  const [editedPreview, setEditedPreview] = useState<Partial<ParsedResumeData>>({});
  const [continuing, setContinuing] = useState(false);

  const buildNextUrl = (basePath: string, sourceParam: string) => {
    const params = new URLSearchParams();
    params.set("source", sourceParam);
    if (nextPath) params.set("next", nextPath);
    return `${basePath}?${params.toString()}`;
  };

  const navigateToStyle = () => {
    if (continuing) return;
    setContinuing(true);
    if (result && selectedFile) {
      const mergedParsed: ParsedResumeData = {
        ...result.parsed,
        fullName: (editedPreview.fullName ?? result.parsed.fullName).trim(),
        jobTitle: (editedPreview.jobTitle ?? result.parsed.jobTitle).trim(),
        organization: (editedPreview.organization ?? result.parsed.organization).trim(),
        email: (editedPreview.email ?? result.parsed.email).trim(),
        phone: (editedPreview.phone ?? result.parsed.phone).trim(),
        websiteUrl: (editedPreview.websiteUrl ?? result.parsed.websiteUrl).trim(),
      };
      savePendingResumeDraft({
        userId,
        source: "resume",
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        fileType: result.fileType,
        extractionMethod: result.extractionMethod,
        storagePath: result.storage.path,
        warnings: result.warnings,
        missingFields: summarizeMissingFields(result),
        parsed: mergedParsed,
        edited: mergedParsed,
        createdAt: new Date().toISOString(),
      });
    }
    onOpenChange(false);
    router.push(buildNextUrl("/onboarding/style", "resume"));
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
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    setStage("uploading");
    setUploadProgress(0);
    setErrorMessage("");
    setErrorCode("");
    setResult(null);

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

      const missing = summarizeMissingFields(response);

      // Replace any previous pending draft explicitly (never merge multiple resumes)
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
      setEditedPreview({
        fullName: response.parsed.fullName,
        jobTitle: response.parsed.jobTitle,
        organization: response.parsed.organization,
        email: response.parsed.email,
        phone: response.parsed.phone,
        websiteUrl: response.parsed.websiteUrl,
      });
      setContinuing(false);
      // Distinct state when core contact/work details are missing vs rich extraction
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

  return (
    <OnboardingModalShell
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          cancelInFlight();
        }
        onOpenChange(nextOpen);
      }}
      title="Upload Resume"
      description="Upload PDF, DOCX, or TXT (max 10 MB)"
      icon={<Upload className="size-5 text-gray-500" />}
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

      {isSuccess && selectedFile && result ? (
        <div className="space-y-4" data-testid="resume-ocr-result">
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5">
            <span className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg bg-[#335CFF] px-1.5 text-[11px] font-bold tracking-wide text-white">
              {result.fileType}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900">
                {selectedFile.name}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <span>{formatFileSize(selectedFile.size)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatExtractionMethod(result.extractionMethod)}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="size-3.5" />
                  Ready
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ocr-preview-name" className="text-[11px] font-medium text-gray-700">
                Full Name
              </Label>
              <Input
                id="ocr-preview-name"
                value={editedPreview.fullName ?? ""}
                onChange={(e) =>
                  setEditedPreview((prev) => ({ ...prev, fullName: e.target.value }))
                }
                placeholder="Enter full name"
                className="h-9 rounded-lg border-gray-200 bg-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ocr-preview-role" className="text-[11px] font-medium text-gray-700">
                Role / Title
              </Label>
              <Input
                id="ocr-preview-role"
                value={editedPreview.jobTitle ?? ""}
                onChange={(e) =>
                  setEditedPreview((prev) => ({ ...prev, jobTitle: e.target.value }))
                }
                placeholder="Enter job title"
                className="h-9 rounded-lg border-gray-200 bg-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ocr-preview-org" className="text-[11px] font-medium text-gray-700">
                Organization
              </Label>
              <Input
                id="ocr-preview-org"
                value={editedPreview.organization ?? ""}
                onChange={(e) =>
                  setEditedPreview((prev) => ({ ...prev, organization: e.target.value }))
                }
                placeholder="Enter company name"
                className="h-9 rounded-lg border-gray-200 bg-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ocr-preview-email" className="text-[11px] font-medium text-gray-700">
                Email
              </Label>
              <Input
                id="ocr-preview-email"
                type="email"
                value={editedPreview.email ?? ""}
                onChange={(e) =>
                  setEditedPreview((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="Enter email"
                className="h-9 rounded-lg border-gray-200 bg-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ocr-preview-phone" className="text-[11px] font-medium text-gray-700">
                Phone
              </Label>
              <Input
                id="ocr-preview-phone"
                value={editedPreview.phone ?? ""}
                onChange={(e) =>
                  setEditedPreview((prev) => ({ ...prev, phone: e.target.value }))
                }
                placeholder="Enter phone number"
                className="h-9 rounded-lg border-gray-200 bg-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ocr-preview-site" className="text-[11px] font-medium text-gray-700">
                Website
              </Label>
              <Input
                id="ocr-preview-site"
                value={editedPreview.websiteUrl ?? ""}
                onChange={(e) =>
                  setEditedPreview((prev) => ({ ...prev, websiteUrl: e.target.value }))
                }
                placeholder="https://example.com"
                className="h-9 rounded-lg border-gray-200 bg-white text-xs"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              disabled={continuing}
              onClick={navigateToStyle}
              className="h-10 w-full gap-2 rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
            >
              {continuing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Continuing...</span>
                </>
              ) : (
                <>
                  <span>Continue to Pick Your Style</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>

            <div className="flex items-center justify-center">
              <button
                type="button"
                disabled={continuing}
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900"
              >
                Replace Resume
              </button>
            </div>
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
                      stage === "uploading" ? "font-semibold text-[#335CFF]" : "text-emerald-600"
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
