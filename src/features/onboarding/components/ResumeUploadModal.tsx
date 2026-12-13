"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFileSize, validateResumeFile } from "../onboarding.schemas";
import type {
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
};

type UploadStage = "idle" | "uploading" | "parsing" | "completed" | "error";

/**
 * Resume upload and server-side local parsing modal matching Avtive.pdf Pages 23 and 33.
 */
export function ResumeUploadModal({
  open,
  onOpenChange,
  userId,
}: ResumeUploadModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
      xhrRef.current = null;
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
  const [result, setResult] = useState<
    Extract<ResumeUploadApiResponse, { ok: true }> | null
  >(null);

  const uploadAndParseFile = async (file: File, meta: ValidatedResumeFile) => {
    setStage("uploading");
    setUploadProgress(0);
    setErrorMessage("");
    setResult(null);

    try {
      const response = await new Promise<ResumeUploadApiResponse>(
        (resolve, reject) => {
          xhrRef.current?.abort();
          const xhr = new XMLHttpRequest();
          xhrRef.current = xhr;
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
            setStage("parsing");
          });

          xhr.addEventListener("load", () => {
            xhrRef.current = null;
            try {
              const json = JSON.parse(
                xhr.responseText
              ) as ResumeUploadApiResponse;
              resolve(json);
            } catch {
              reject(new Error("Unexpected server response during resume upload."));
            }
          });

          xhr.addEventListener("error", () => {
            xhrRef.current = null;
            reject(
              new Error(
                "Network error while uploading resume. Check your connection and retry."
              )
            );
          });

          xhr.addEventListener("abort", () => {
            xhrRef.current = null;
            reject(new Error("UPLOAD_ABORTED"));
          });

          xhr.open("POST", "/api/onboarding/resume");
          xhr.send(formData);
        }
      );

      if (!response.ok) {
        setStage("error");
        setErrorMessage(response.error);
        return;
      }

      setResult(response);
      setStage("completed");
      savePendingResumeDraft({
        userId,
        fileName: meta.name,
        fileType: response.fileType,
        extractionMethod: response.extractionMethod,
        storagePath: response.storage.path,
        warnings: response.warnings,
        parsed: response.parsed,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof Error && err.message === "UPLOAD_ABORTED") {
        return;
      }
      setStage("error");
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to process this resume right now."
      );
    }
  };

  const handleCandidateFile = (file: File | undefined) => {
    setErrorMessage("");
    const validation = validateResumeFile(file);
    if (!validation.ok || !file) {
      setRawFile(null);
      setSelectedFile(null);
      setResult(null);
      setStage("error");
      setErrorMessage(
        validation.ok
          ? "Please select a valid PDF, DOCX, or TXT resume."
          : validation.error
      );
      return;
    }

    setRawFile(file);
    setSelectedFile(validation.file);
    void uploadAndParseFile(file, validation.file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleCandidateFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleCandidateFile(file);
    }
  };

  const handleReset = () => {
    xhrRef.current?.abort();
    xhrRef.current = null;
    clearPendingResumeDraft();
    setRawFile(null);
    setSelectedFile(null);
    setResult(null);
    setStage("idle");
    setUploadProgress(0);
    setErrorMessage("");
  };

  const handleContinueToReview = () => {
    onOpenChange(false);
    router.push("/onboarding/details");
  };

  const busy = stage === "uploading" || stage === "parsing";

  return (
    <OnboardingModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="Upload Resume"
      description="Upload a PDF, DOCX, or TXT resume to extract details for review"
      icon={<Upload className="size-5 text-gray-500" />}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Choose resume file"
      />

      {stage === "completed" && selectedFile && result ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3.5">
            <span className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-md bg-red-600 px-1.5 text-[11px] font-bold tracking-wide text-white">
              {result.fileType}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-900">
                {selectedFile.name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
                <span>{formatFileSize(selectedFile.size)}</span>
                <span aria-hidden="true">·</span>
                <CheckCircle2 className="size-3.5 text-[#1FC16B]" />
                <span className="font-medium text-gray-700">
                  Parsed ({result.extractedFieldCount}{" "}
                  {result.extractedFieldCount === 1 ? "section" : "sections"} found)
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Remove selected file"
              className="rounded-md p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="size-4" />
            </button>
          </div>

          {result.storage.uploaded ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <ShieldCheck className="size-4 shrink-0 text-emerald-600" />
              <span>Stored privately under your authenticated account.</span>
            </div>
          ) : null}

          {result.warnings.length > 0 ? (
            <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {result.warnings.map((warn, idx) => (
                <p key={idx}>{warn}</p>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#EEF2FF] text-sm font-medium text-[#335CFF] transition-colors hover:bg-[#E0E7FF]"
          >
            <Plus className="size-4" />
            <span>Choose Another File</span>
          </button>

          <Button
            type="button"
            onClick={handleContinueToReview}
            className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            Review Extracted Details
          </Button>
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
              <div className="w-full space-y-3">
                <Loader2 className="mx-auto size-6 animate-spin text-[#335CFF]" />
                <p className="text-sm font-medium text-gray-800">
                  {stage === "uploading"
                    ? `Uploading resume (${uploadProgress}%)...`
                    : "Extracting text & running local OCR if needed..."}
                </p>
                <div className="mx-auto h-2 w-full max-w-[260px] overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-[#335CFF] transition-all"
                    style={{
                      width: `${stage === "parsing" ? 100 : uploadProgress}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
                <CloudUpload className="mb-3 size-6 text-gray-500" />
                <p className="text-sm font-medium text-gray-800">
                  Choose a file or drag &amp; drop it here.
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  PDF, DOCX, and TXT formats, up to 10 MB.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 h-9 rounded-lg border-gray-200 bg-white px-4 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Browse File
                </Button>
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
                {rawFile && selectedFile ? (
                  <button
                    type="button"
                    onClick={() => void uploadAndParseFile(rawFile, selectedFile)}
                    className="inline-flex items-center gap-1 font-semibold text-red-800 underline underline-offset-2"
                  >
                    <RotateCcw className="size-3" />
                    <span>Retry</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleContinueToReview}
                  className="font-semibold text-[#335CFF] underline underline-offset-2"
                >
                  Enter details manually
                </button>
              </div>
            </div>
          ) : null}

          <Button
            type="button"
            disabled={busy || !selectedFile}
            onClick={() => {
              if (rawFile && selectedFile) {
                void uploadAndParseFile(rawFile, selectedFile);
              }
            }}
            className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0] disabled:bg-gray-100 disabled:text-gray-500 disabled:opacity-100"
          >
            {busy ? "Processing..." : "Upload & Parse"}
          </Button>
        </div>
      )}
    </OnboardingModalShell>
  );
}
