"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Loader2,
  ScanLine,
  Upload,
  UserPlus,
} from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { ExtractedBusinessCard } from "../card-scanner";
import { saveScannedConnectionAction } from "../integrations.actions";
import type { NotificationRecord } from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type CardScannerWorkspaceProps = {
  profile: UserProfileBundle;
  notifications: NotificationRecord[];
};

/**
 * Feature 3: Business Card Scanner — Camera capture + image upload + real local offline OCR
 * + editable review screen + duplicate-checked saving (`source = 'card_scan'`).
 */
export function CardScannerWorkspace({
  profile,
  notifications,
}: CardScannerWorkspaceProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [rawText, setRawText] = useState("");
  const [storagePath, setStoragePath] = useState<string | null>(null);

  // Editable review form state
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");

  const [saveFeedback, setSaveFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSaving, startTransition] = useTransition();

  const handleImageSelected = async (file: File | null) => {
    if (!file) return;
    setScanError(null);
    setScanWarning(null);
    setSaveFeedback(null);

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));

    setScanning(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/dashboard/card-scan", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        card?: ExtractedBusinessCard;
        storagePath?: string | null;
        storageWarning?: string | null;
        error?: string;
      } | null;

      if (payload?.storagePath) {
        setStoragePath(payload.storagePath);
      }
      if (payload?.storageWarning) {
        setScanWarning(payload.storageWarning);
      }

      if (!response.ok || !payload?.card) {
        setScanError(
          payload?.error ||
            "Could not extract text from this image. You can still type the contact details manually below."
        );
        return;
      }

      setName(payload.card.name);
      setTitle(payload.card.title);
      setCompany(payload.card.company);
      setEmail(payload.card.email);
      setPhone(payload.card.phone);
      setWebsite(payload.card.website);
      setRawText(payload.card.rawText);
    } catch {
      setScanError(
        "Network error while scanning card. Enter contact details manually or retry."
      );
    } finally {
      setScanning(false);
    }
  };

  const handleSaveConnection = (event: React.FormEvent) => {
    event.preventDefault();
    setSaveFeedback(null);

    startTransition(async () => {
      const result = await saveScannedConnectionAction({
        name,
        title,
        company,
        email,
        phone,
        website,
        location,
        notes,
        cardScanImagePath: storagePath,
      });

      if (result.ok) {
        setSaveFeedback({ type: "success", text: result.message });
        setName("");
        setTitle("");
        setCompany("");
        setEmail("");
        setPhone("");
        setWebsite("");
        setLocation("");
        setNotes("");
        setRawText("");
        setStoragePath(null);
      } else {
        setSaveFeedback({ type: "error", text: result.message });
      }
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Card Scanner"
      subtitle="Capture or upload a paper business card, extract details with local offline OCR, review, and save as a connection."
      badge="Local Offline OCR"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Capture / Upload Panel */}
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <ScanLine className="size-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-gray-900">
              Capture or Upload Card Photo
            </h3>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleImageSelected(e.target.files?.[0] ?? null)}
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void handleImageSelected(e.target.files?.[0] ?? null)}
          />

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={scanning}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#335CFF] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#294EE0] disabled:opacity-60"
            >
              <Camera className="size-4" />
              <span>Take Photo</span>
            </button>
            <button
              type="button"
              disabled={scanning}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-800 transition-colors hover:bg-gray-50 disabled:opacity-60"
            >
              <Upload className="size-4" />
              <span>Upload Image</span>
            </button>
          </div>

          <div className="flex min-h-[210px] items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-3">
            {scanning ? (
              <div className="flex flex-col items-center gap-2 text-xs text-gray-600">
                <Loader2 className="size-6 animate-spin text-[#335CFF]" />
                <span>Running local OCR on business card...</span>
              </div>
            ) : previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Scanned business card preview"
                className="max-h-56 w-auto rounded-lg object-contain shadow-xs"
              />
            ) : (
              <p className="max-w-[230px] text-center text-xs text-gray-500">
                Supports JPEG, PNG, and WebP up to 10 MB. Scans are stored
                privately under your account and processed locally.
              </p>
            )}
          </div>

          {scanError ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {scanError}
            </p>
          ) : null}

          {scanWarning ? (
            <p
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
            >
              {scanWarning}
            </p>
          ) : null}

          {rawText ? (
            <details className="rounded-lg border border-gray-200 bg-[#F9FAFB] p-3 text-xs">
              <summary className="cursor-pointer font-medium text-gray-700">
                Inspect raw OCR text
              </summary>
              <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-gray-600">
                {rawText}
              </pre>
            </details>
          ) : null}
        </section>

        {/* Right Editable Review & Save Panel */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserPlus className="size-4 text-[#335CFF]" />
              <h3 className="text-sm font-semibold text-gray-900">
                Review &amp; Save as Connection
              </h3>
            </div>
            <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
              Source: Card scan
            </span>
          </div>

          <form onSubmit={handleSaveConnection} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="scan-name"
                  className="text-xs font-medium text-gray-700"
                >
                  Full Name <span className="text-[#335CFF]">*</span>
                </label>
                <input
                  id="scan-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contact full name"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="scan-title"
                  className="text-xs font-medium text-gray-700"
                >
                  Job Title
                </label>
                <input
                  id="scan-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Operations Director"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="scan-company"
                  className="text-xs font-medium text-gray-700"
                >
                  Company
                </label>
                <input
                  id="scan-company"
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Organization name"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="scan-email"
                  className="text-xs font-medium text-gray-700"
                >
                  Email
                </label>
                <input
                  id="scan-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contact@company.com"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="scan-phone"
                  className="text-xs font-medium text-gray-700"
                >
                  Phone
                </label>
                <input
                  id="scan-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="scan-website"
                  className="text-xs font-medium text-gray-700"
                >
                  Website
                </label>
                <input
                  id="scan-website"
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://company.com"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="scan-location"
                className="text-xs font-medium text-gray-700"
              >
                Meeting Location
              </label>
              <input
                id="scan-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Where did you meet? (optional)"
                className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="scan-notes"
                className="text-xs font-medium text-gray-700"
              >
                Notes
              </label>
              <textarea
                id="scan-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional context about this contact"
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
            </div>

            {saveFeedback ? (
              <div
                role="status"
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                  saveFeedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {saveFeedback.type === "success" ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  ) : null}
                  <span>{saveFeedback.text}</span>
                </span>
                {saveFeedback.type === "success" ? (
                  <Link
                    href="/dashboard"
                    className="shrink-0 font-semibold text-emerald-900 underline"
                  >
                    View on Dashboard
                  </Link>
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#335CFF] text-sm font-medium text-white transition-colors hover:bg-[#294EE0] disabled:opacity-60"
            >
              {isSaving ? "Saving Connection..." : "Save Scanned Connection"}
            </button>
          </form>
        </section>
      </div>
    </DashboardToolShell>
  );
}
