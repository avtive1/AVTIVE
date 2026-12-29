"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AtSign,
  BadgeCheck,
  Building2,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ScanLine,
  Search,
  Upload,
  UserPlus,
} from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type {
  CardMatchApiResponse,
  ExternalContactSummary,
  ExtractedBusinessCard,
  PlatformMatchedProfile,
} from "../card-scanner.helpers";
import { saveScannedConnectionAction } from "../integrations.actions";
import type { NotificationRecord } from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type CardScannerWorkspaceProps = {
  profile: UserProfileBundle;
  notifications: NotificationRecord[];
};

type MatchState =
  | { kind: "idle" }
  | { kind: "matching" }
  | { kind: "platform_user"; profile: PlatformMatchedProfile }
  | { kind: "external_contact"; contact: ExternalContactSummary }
  | { kind: "stale" }
  | { kind: "error"; message: string };

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

/**
 * Feature 3: Business Card Scanner — Camera capture + image upload + local offline OCR
 * + editable review + authenticated Avtive platform profile matching + external contact saving.
 */
export function CardScannerWorkspace({
  profile,
  notifications,
}: CardScannerWorkspaceProps) {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const matchRequestSeq = useRef(0);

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
  const [handle, setHandle] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");

  const [matchState, setMatchState] = useState<MatchState>({ kind: "idle" });
  const [saveFeedback, setSaveFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSaving, startTransition] = useTransition();

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const invalidateMatch = useCallback(() => {
    matchRequestSeq.current += 1;
    setMatchState((prev) =>
      prev.kind === "idle" || prev.kind === "stale" ? prev : { kind: "stale" }
    );
  }, []);

  const runPlatformMatch = useCallback(
    async (fields: {
      name: string;
      title: string;
      company: string;
      email: string;
      phone: string;
      website: string;
      handle: string;
    }) => {
      const requestId = ++matchRequestSeq.current;
      setMatchState({ kind: "matching" });

      try {
        const response = await fetch("/api/dashboard/card-scan/match", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fields),
        });

        const payload = (await response.json().catch(() => null)) as
          | (CardMatchApiResponse & { error?: undefined })
          | { error?: string }
          | null;

        if (requestId !== matchRequestSeq.current) return;

        if (!response.ok || !payload || !("matchType" in payload)) {
          setMatchState({
            kind: "error",
            message:
              (payload && "error" in payload && payload.error) ||
              "Could not check Avtive profiles right now. You can retry or save as an external contact.",
          });
          return;
        }

        if (payload.matchType === "PLATFORM_USER") {
          setMatchState({ kind: "platform_user", profile: payload.profile });
        } else {
          setMatchState({ kind: "external_contact", contact: payload.contact });
        }
      } catch {
        if (requestId !== matchRequestSeq.current) return;
        setMatchState({
          kind: "error",
          message:
            "Network error while checking Avtive profiles. You can retry or save as an external contact.",
        });
      }
    },
    []
  );

  const handleImageSelected = async (file: File | null) => {
    if (!file) return;
    matchRequestSeq.current += 1;
    setScanError(null);
    setScanWarning(null);
    setSaveFeedback(null);
    setMatchState({ kind: "idle" });
    setName("");
    setTitle("");
    setCompany("");
    setEmail("");
    setPhone("");
    setWebsite("");
    setHandle("");
    setLocation("");
    setRawText("");
    setStoragePath(null);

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
        confidence?: number;
        lowConfidenceWarning?: string | null;
        storagePath?: string | null;
        storageWarning?: string | null;
        error?: string;
      } | null;

      if (payload?.storagePath) {
        setStoragePath(payload.storagePath);
      }
      if (payload?.lowConfidenceWarning || payload?.storageWarning) {
        setScanWarning(
          [payload.lowConfidenceWarning, payload.storageWarning]
            .filter(Boolean)
            .join(" ")
        );
      }

      if (!response.ok || !payload?.card) {
        setScanError(
          payload?.error ||
            "Could not extract text from this image. You can still type the contact details manually below."
        );
        return;
      }

      const extracted = payload.card;
      setName(extracted.name);
      setTitle(extracted.title);
      setCompany(extracted.company);
      setEmail(extracted.email);
      setPhone(extracted.phone);
      setWebsite(extracted.website);
      setHandle(extracted.handle ?? "");
      setLocation(extracted.address ?? "");
      setRawText(extracted.rawText);

      // Automatically search for a matching registered public Avtive profile
      void runPlatformMatch({
        name: extracted.name,
        title: extracted.title,
        company: extracted.company,
        email: extracted.email,
        phone: extracted.phone,
        website: extracted.website,
        handle: extracted.handle ?? "",
      });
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
    if (matchState.kind === "platform_user") return;
    setSaveFeedback(null);

    startTransition(async () => {
      try {
        const result = await saveScannedConnectionAction({
          name,
          title,
          company,
          email,
          phone,
          website,
          handle,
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
          setHandle("");
          setLocation("");
          setNotes("");
          setRawText("");
          setStoragePath(null);
          setPreviewUrl(null);
          setMatchState({ kind: "idle" });
          router.refresh();
        } else {
          setSaveFeedback({ type: "error", text: result.message });
        }
      } catch {
        setSaveFeedback({
          type: "error",
          text: "Could not save scanned contact. Please try again.",
        });
      }
    });
  };

  const hasMatchableIdentifier = Boolean(
    email.trim() || phone.trim() || handle.trim() || website.trim()
  );

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Card Scanner"
      subtitle="Scan a business card to extract, review, and save contact details."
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
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              void handleImageSelected(file);
            }}
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              void handleImageSelected(file);
            }}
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

        {/* Right Editable Review, Platform Match & Save Panel */}
        <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="size-4 text-[#335CFF]" />
              <h3 className="text-sm font-semibold text-gray-900">
                Review, Match &amp; Save Contact
              </h3>
            </div>
            <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
              Source: Card scan
            </span>
          </div>

          {/* Platform Matching Result Card */}
          {matchState.kind === "matching" ? (
            <div
              role="status"
              data-testid="card-match-loading"
              className="flex items-center gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900"
            >
              <Loader2 className="size-4 shrink-0 animate-spin text-[#335CFF]" />
              <span>Checking whether this person has a public Avtive profile...</span>
            </div>
          ) : null}

          {/* CASE A — REGISTERED AVTIVE PLATFORM USER */}
          {matchState.kind === "platform_user" ? (
            <div
              data-testid="card-match-platform-user"
              className="rounded-xl border border-blue-200 bg-[#F5F8FF] p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  {matchState.profile.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={matchState.profile.avatarUrl}
                      alt={matchState.profile.name}
                      className="size-12 shrink-0 rounded-full border border-white object-cover shadow-xs"
                    />
                  ) : (
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-white text-sm font-bold text-[#335CFF] shadow-2xs">
                      {getInitials(matchState.profile.name)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {matchState.profile.name}
                      </p>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#335CFF] px-2 py-0.5 text-[10px] font-semibold text-white">
                        <BadgeCheck className="size-3" />
                        <span>On Avtive</span>
                      </span>
                    </div>

                    {matchState.profile.title || matchState.profile.organization ? (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-gray-600">
                        <Building2 className="size-3 shrink-0 text-gray-400" />
                        <span className="truncate">
                          {[
                            matchState.profile.title,
                            matchState.profile.organization,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </p>
                    ) : null}

                    <p className="mt-0.5 truncate font-mono text-[11px] text-[#335CFF]">
                      {matchState.profile.profileUrl}
                    </p>
                  </div>
                </div>

                <Link
                  href={matchState.profile.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#335CFF] px-4 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#294EE0]"
                >
                  <span>View Profile</span>
                  <ExternalLink className="size-3.5" />
                </Link>
              </div>
              <p className="mt-3 border-t border-blue-100 pt-2.5 text-[11px] text-gray-500">
                Registered public Avtive profile found. Opening their card does
                not automatically mark you as connected.
              </p>
            </div>
          ) : null}

          {/* CASE B — EXTERNAL CONTACT */}
          {matchState.kind === "external_contact" ? (
            <div
              role="status"
              data-testid="card-match-external-contact"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] px-4 py-3 text-xs"
            >
              <div>
                <span className="inline-flex items-center rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-gray-700">
                  External Contact
                </span>
                <p className="mt-1 text-gray-600">
                  No matching public Avtive profile was found. Review the
                  details below and click <strong>Save Contact</strong> to add
                  them to your connections.
                </p>
              </div>
            </div>
          ) : null}

          {/* STALE MATCH AFTER EDIT */}
          {matchState.kind === "stale" ? (
            <div
              role="status"
              data-testid="card-match-stale"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-900"
            >
              <span>
                Identifier changed. Re-check Avtive to verify whether the
                updated contact is registered.
              </span>
              <button
                type="button"
                onClick={() =>
                  void runPlatformMatch({
                    name,
                    title,
                    company,
                    email,
                    phone,
                    website,
                    handle,
                  })
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="size-3" />
                <span>Check Avtive Match</span>
              </button>
            </div>
          ) : null}

          {/* MATCH ERROR */}
          {matchState.kind === "error" ? (
            <div
              role="alert"
              data-testid="card-match-error"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className="size-4 shrink-0" />
                <span>{matchState.message}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  void runPlatformMatch({
                    name,
                    title,
                    company,
                    email,
                    phone,
                    website,
                    handle,
                  })
                }
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-3 text-[11px] font-semibold text-red-700 hover:bg-red-100"
              >
                <RefreshCw className="size-3" />
                <span>Retry Match</span>
              </button>
            </div>
          ) : null}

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
                  onChange={(e) => {
                    setEmail(e.target.value);
                    invalidateMatch();
                  }}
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
                  onChange={(e) => {
                    setPhone(e.target.value);
                    invalidateMatch();
                  }}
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
                  type="text"
                  value={website}
                  onChange={(e) => {
                    setWebsite(e.target.value);
                    invalidateMatch();
                  }}
                  placeholder="https://company.com"
                  className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label
                  htmlFor="scan-handle"
                  className="text-xs font-medium text-gray-700"
                >
                  Handle / Avtive Profile
                </label>
                <div className="relative">
                  <AtSign className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                  <input
                    id="scan-handle"
                    type="text"
                    value={handle}
                    onChange={(e) => {
                      setHandle(e.target.value);
                      invalidateMatch();
                    }}
                    placeholder="/p/profile-slug, avtive:@slug, or social @handle"
                    className="h-10 w-full rounded-lg border border-gray-200 pr-3 pl-9 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-gray-500">
                  Use <span className="font-mono">/p/slug</span> or{" "}
                  <span className="font-mono">avtive:@slug</span> for direct
                  Avtive handle matching. Third-party social handles are stored
                  without assuming an Avtive profile.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="scan-location"
                className="text-xs font-medium text-gray-700"
              >
                Address
              </label>
              <input
                id="scan-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Street, city, or postal code"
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

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={matchState.kind === "matching" || !hasMatchableIdentifier}
                onClick={() =>
                  void runPlatformMatch({
                    name,
                    title,
                    company,
                    email,
                    phone,
                    website,
                    handle,
                  })
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Search className="size-4" />
                <span>
                  {matchState.kind === "matching"
                    ? "Matching..."
                    : "Match on Avtive"}
                </span>
              </button>

              {matchState.kind !== "platform_user" ? (
                <button
                  type="submit"
                  disabled={isSaving || !name.trim()}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-[#335CFF] px-4 text-sm font-medium text-white transition-colors hover:bg-[#294EE0] disabled:opacity-60"
                >
                  {isSaving ? "Saving Contact..." : "Save Contact"}
                </button>
              ) : (
                <Link
                  href={matchState.profile.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#335CFF] px-4 text-sm font-medium text-white transition-colors hover:bg-[#294EE0]"
                >
                  <span>View Matched Avtive Profile</span>
                  <ExternalLink className="size-4" />
                </Link>
              )}
            </div>
          </form>
        </section>
      </div>
    </DashboardToolShell>
  );
}
