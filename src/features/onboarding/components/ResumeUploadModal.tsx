"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CloudUpload, Plus, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFileSize, validateResumeFile } from "../onboarding.schemas";
import type { ValidatedResumeFile } from "../onboarding.types";
import { OnboardingModalShell } from "./OnboardingModalShell";

type ResumeUploadModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Resume selection and validation modal matching Avtive.pdf Pages 23 and 33.
 */
export function ResumeUploadModal({
  open,
  onOpenChange,
}: ResumeUploadModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<ValidatedResumeFile | null>(
    null
  );
  const [uploadedReady, setUploadedReady] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleCandidateFile = (file: File | undefined) => {
    setErrorMessage("");
    const result = validateResumeFile(file);
    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }
    setSelectedFile(result.file);
    setUploadedReady(true);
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
    setSelectedFile(null);
    setUploadedReady(false);
    setErrorMessage("");
  };

  const handleDone = () => {
    onOpenChange(false);
    router.push("/onboarding/details");
  };

  return (
    <OnboardingModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="Upload Resume"
      description="Upload the file of your choice"
      icon={<Upload className="size-5 text-gray-500" />}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.pdf,.mp4,image/jpeg,image/png,application/pdf,video/mp4"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Choose resume file"
      />

      {uploadedReady && selectedFile ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3.5">
            <span className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-md bg-red-600 px-1.5 text-[11px] font-bold tracking-wide text-white">
              {selectedFile.extensionLabel}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-900">
                {selectedFile.name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
                <span>{formatFileSize(selectedFile.size)}</span>
                <span aria-hidden="true">·</span>
                <CheckCircle2 className="size-3.5 text-[#1FC16B]" />
                <span className="font-medium text-gray-700">Completed</span>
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

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#EEF2FF] text-sm font-medium text-[#335CFF] transition-colors hover:bg-[#E0E7FF]"
          >
            <Plus className="size-4" />
            <span>Add</span>
          </button>

          <p className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs text-blue-800">
            File validated locally. Automated resume parsing is not configured yet—click{" "}
            <span className="font-semibold">Done</span> to review and enter your title and organization.
          </p>

          <Button
            type="button"
            onClick={handleDone}
            className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            Done
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center rounded-xl border border-dashed px-5 py-7 text-center transition-colors ${
              dragging
                ? "border-[#335CFF] bg-blue-50/40"
                : "border-gray-200 bg-white"
            }`}
          >
            <CloudUpload className="mb-3 size-6 text-gray-500" />
            <p className="text-sm font-medium text-gray-800">
              Choose a file or drag &amp; drop it here.
            </p>
            <p className="mt-1 text-xs text-gray-400">
              JPEG, PNG, PDF, and MP4 formats, up to 50 MB.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 h-9 rounded-lg border-gray-200 bg-white px-4 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Browse File
            </Button>
          </div>

          {errorMessage ? (
            <p role="alert" className="text-center text-xs font-medium text-red-600">
              {errorMessage}
            </p>
          ) : null}

          <Button
            type="button"
            disabled={!selectedFile}
            onClick={() => {
              if (!selectedFile) {
                setErrorMessage("Please select a file first.");
                return;
              }
              setUploadedReady(true);
            }}
            className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0] disabled:bg-gray-100 disabled:text-gray-500 disabled:opacity-100"
          >
            Upload
          </Button>
        </div>
      )}
    </OnboardingModalShell>
  );
}
