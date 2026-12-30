"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  ExternalLink,
  QrCode,
  Share2,
  Smartphone,
  Wifi,
} from "lucide-react";
import { CardLivePreview } from "@/features/cards/components/CardLivePreview";
import { saveCardVisibilityAction } from "@/features/profile/profile.actions";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  ALL_CARD_FIELDS,
  ALL_CARD_SECTIONS,
  normalizeCardVisibilityConfig,
  type CardFieldVisibilityKey,
  type CardSectionKey,
  type CardVisibilityConfig,
} from "@/features/profile/visibility";
import { QrCodePreviewCanvas } from "@/features/sharing/components/QrCodePreviewCanvas";
import type { NotificationRecord } from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type EffortlessSharingWorkspaceProps = {
  profile: UserProfileBundle;
  publicProfileUrl: string;
  notifications: NotificationRecord[];
};

type NdefWriterInstance = {
  write: (message: {
    records: Array<{ recordType: string; data: string }>;
  }) => Promise<void>;
};

type WindowWithNfc = Window & {
  NDEFReader?: new () => NdefWriterInstance;
};

const noopSubscribe = () => () => {};

/**
 * Feature 1: Effortless Sharing — Real Web NFC writing where supported + honest QR/Link fallbacks.
 * Never claims an NFC tap succeeded when only a URL was copied or opened.
 */
export function EffortlessSharingWorkspace({
  profile,
  publicProfileUrl,
  notifications,
}: EffortlessSharingWorkspaceProps) {
  const nfcSupported = useSyncExternalStore(
    noopSubscribe,
    () => typeof window !== "undefined" && "NDEFReader" in window,
    () => false
  );
  const webShareSupported = useSyncExternalStore(
    noopSubscribe,
    () =>
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function",
    () => false
  );

  const [nfcState, setNfcState] = useState<
    | { kind: "idle" }
    | { kind: "writing" }
    | { kind: "written" }
    | { kind: "error"; message: string }
  >({ kind: "idle" });
  const [copiedKey, setCopiedKey] = useState<"nfc" | "link" | null>(null);
  const initialVisibility = normalizeCardVisibilityConfig(
    profile.card.visibilityConfig
  );
  const [syncedWsId, setSyncedWsId] = useState(profile.activeWorkspace.id);
  const [savedVisibility, setSavedVisibility] =
    useState<CardVisibilityConfig>(initialVisibility);
  const [draftVisibility, setDraftVisibility] =
    useState<CardVisibilityConfig>(initialVisibility);
  const [visibilityFeedback, setVisibilityFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [savingVisibility, startSaveVisibility] = useTransition();

  if (syncedWsId !== profile.activeWorkspace.id) {
    setSyncedWsId(profile.activeWorkspace.id);
    setSavedVisibility(initialVisibility);
    setDraftVisibility(initialVisibility);
    setVisibilityFeedback(null);
  }

  const hasUnsavedVisibility =
    JSON.stringify(draftVisibility) !== JSON.stringify(savedVisibility);

  const toggleField = (key: CardFieldVisibilityKey) => {
    setDraftVisibility((prev) => ({
      ...prev,
      fields: { ...prev.fields, [key]: !prev.fields[key] },
    }));
  };

  const toggleSection = (key: CardSectionKey) => {
    setDraftVisibility((prev) => ({
      ...prev,
      sections: { ...prev.sections, [key]: !prev.sections[key] },
    }));
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    setDraftVisibility((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.sectionOrder.length) return prev;
      const nextOrder = [...prev.sectionOrder];
      const [moved] = nextOrder.splice(index, 1);
      nextOrder.splice(target, 0, moved);
      return { ...prev, sectionOrder: nextOrder };
    });
  };

  const handleSaveVisibility = () => {
    setVisibilityFeedback(null);
    startSaveVisibility(async () => {
      const result = await saveCardVisibilityAction(draftVisibility);
      if (result.ok) {
        const next = result.data?.visibilityConfig ?? draftVisibility;
        setSavedVisibility(next);
        setDraftVisibility(next);
        setVisibilityFeedback({ type: "success", text: result.message });
      } else {
        setVisibilityFeedback({ type: "error", text: result.formError });
      }
    });
  };

  const handleCancelVisibility = () => {
    setDraftVisibility(savedVisibility);
    setVisibilityFeedback(null);
  };

  const nfcTargetUrl = `${publicProfileUrl}?src=nfc`;
  const shareLinkUrl = `${publicProfileUrl}?src=link`;
  const qrUrl = `${publicProfileUrl}?src=qr`;
  const canShare = profile.profileCompletionPercent >= 100;

  const handleWriteNfcTag = async () => {
    if (!canShare) {
      setNfcState({
        kind: "error",
        message: "Complete 100% of your profile before writing to an NFC tag.",
      });
      return;
    }
    const NDEFReaderCtor = (window as WindowWithNfc).NDEFReader;
    if (!NDEFReaderCtor) {
      setNfcState({
        kind: "error",
        message:
          "Web NFC is not supported by this browser/device. Use QR Code or Copy Link below instead.",
      });
      return;
    }

    setNfcState({ kind: "writing" });
    try {
      const ndef = new NDEFReaderCtor();
      await ndef.write({
        records: [{ recordType: "url", data: nfcTargetUrl }],
      });
      setNfcState({ kind: "written" });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "NFC write was cancelled or failed. Hold an NDEF-compatible NFC tag close to your device and retry.";
      setNfcState({ kind: "error", message });
    }
  };

  const handleCopy = async (value: string, key: "nfc" | "link") => {
    if (!canShare) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleNativeShare = async () => {
    if (!canShare || !navigator.share) return;
    try {
      await navigator.share({
        title: `${profile.card.name} — Avtive Digital Card`,
        text: `Connect with ${profile.card.name} on Avtive`,
        url: shareLinkUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Effortless Sharing"
      subtitle="Write your Avtive digital card to an NFC tag on supported devices, or share instantly via QR code and link."
      badge={
        !canShare
          ? `Locked (${profile.profileCompletionPercent}% Complete)`
          : nfcSupported
            ? "Web NFC Available"
            : "QR & Link Fallback Mode"
      }
    >
      {!canShare ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>
            <strong>Profile sharing is locked ({profile.profileCompletionPercent}% complete).</strong>{" "}
            Complete 100% of your profile before writing NFC tags or sharing links.
          </span>
          <Link
            href={profile.nextIncompleteProfileHref}
            className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#335CFF] px-3 text-xs font-semibold text-white hover:bg-[#294EE0]"
          >
            {profile.nextIncompleteProfileLabel}
          </Link>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* NFC Tag Programming Panel */}
        <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Wifi className="size-5 rotate-90" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-gray-900">
                NFC &amp; Tap to Connect
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-500">
                Encode your unique NFC profile link (<code>?src=nfc</code>) onto
                any NDEF-compatible NFC card, sticker, or keychain. Tapping
                records new leads with source <strong>NFC</strong>.
              </p>
            </div>
          </div>

          {!nfcSupported ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Web NFC hardware API is not available in this browser
                </p>
                <p className="mt-1 leading-relaxed text-amber-800">
                  Browser-based NFC writing requires Chrome on Android over
                  HTTPS. On desktop or iOS browsers, you can copy your NFC URL
                  for a dedicated NFC writer app, or share immediately with your
                  QR code and direct link.
                </p>
              </div>
            </div>
          ) : null}

          {/* Encoded NFC URL */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-700">
              NFC Tag Payload URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={nfcTargetUrl}
                aria-label="NFC payload URL"
                className="h-10 min-w-0 flex-1 rounded-lg border border-gray-200 bg-[#F9FAFB] px-3 font-mono text-xs text-gray-700"
              />
              <button
                type="button"
                disabled={!canShare}
                onClick={() => void handleCopy(nfcTargetUrl, "nfc")}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {copiedKey === "nfc" ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy NFC URL</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canShare || !nfcSupported || nfcState.kind === "writing"}
              onClick={() => void handleWriteNfcTag()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#335CFF] px-4 text-sm font-medium text-white transition-colors hover:bg-[#294EE0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Smartphone className="size-4" />
              <span>
                {!canShare
                  ? "Complete Profile (100%) to Write NFC"
                  : nfcState.kind === "writing"
                    ? "Hold NFC Tag Near Device..."
                    : "Write Profile to NFC Tag"}
              </span>
            </button>

            {webShareSupported ? (
              <button
                type="button"
                disabled={!canShare}
                onClick={() => void handleNativeShare()}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Share2 className="size-4" />
                <span>System Share Sheet</span>
              </button>
            ) : null}
          </div>

          {nfcState.kind === "written" ? (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
            >
              Successfully wrote your Avtive card URL to the NFC tag.
            </p>
          ) : nfcState.kind === "error" ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {nfcState.message}
            </p>
          ) : null}

          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-medium text-gray-700">
              Standard Shareable Link (source: Shared link)
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareLinkUrl}
                aria-label="Shareable profile URL"
                className="h-10 min-w-0 flex-1 rounded-lg border border-gray-200 bg-[#F9FAFB] px-3 text-xs text-gray-700"
              />
              <button
                type="button"
                disabled={!canShare}
                onClick={() => void handleCopy(shareLinkUrl, "link")}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {copiedKey === "link" ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
              {canShare ? (
                <Link
                  href={`/p/${encodeURIComponent(profile.card.usernameSlug)}?src=link`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-[#335CFF] hover:bg-blue-100"
                >
                  <ExternalLink className="size-3.5" />
                  <span>Open</span>
                </Link>
              ) : (
                <Link
                  href={profile.nextIncompleteProfileHref}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white hover:bg-[#294EE0]"
                >
                  <span>Complete Profile</span>
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* Instant QR Fallback Panel */}
        <aside className="flex flex-col items-center justify-between rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-2xs lg:col-span-5">
          <div>
            <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
              <QrCode className="size-3.5 text-[#335CFF]" />
              <span>Instant QR Alternative</span>
            </div>
            <h3 className="text-base font-semibold text-gray-900">
              Scan to Connect
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Works on every phone camera when NFC is unavailable.
            </p>
          </div>

          <div className="my-5 rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
            <QrCodePreviewCanvas
              value={qrUrl}
              size={200}
              color="#111827"
              style="rounded"
            />
          </div>

          <Link
            href="/sharing/qr-code"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-800 hover:bg-gray-50"
          >
            Customize QR Code, Badge &amp; Virtual Background
          </Link>
        </aside>
      </div>

      {/* Public Profile Field Visibility & Section Ordering (PRO.03–PRO.05) */}
      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-gray-100 pb-4">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#335CFF]">
                <Eye className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Public Card Visibility &amp; Section Order
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
                  Choose which fields and sections appear on your shared public
                  profile and arrange their order. Preview changes live before
                  saving.
                </p>
              </div>
            </div>
            {hasUnsavedVisibility ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                Unsaved preview
              </span>
            ) : null}
          </div>

          <div>
            <h4 className="mb-2.5 text-xs font-semibold text-gray-800">
              Field Visibility
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALL_CARD_FIELDS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] px-3 py-2 text-xs font-medium text-gray-700 hover:bg-white"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={draftVisibility.fields[item.key]}
                    onChange={() => toggleField(item.key)}
                    className="size-4 rounded border-gray-300 text-[#335CFF]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <h4 className="mb-2.5 text-xs font-semibold text-gray-800">
              Section Visibility &amp; Display Order
            </h4>
            <div className="space-y-1.5">
              {draftVisibility.sectionOrder.map((sectionKey, index) => {
                const meta = ALL_CARD_SECTIONS.find((s) => s.key === sectionKey);
                if (!meta) return null;
                return (
                  <div
                    key={sectionKey}
                    className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs"
                  >
                    <label className="flex cursor-pointer items-center gap-2.5 font-medium text-gray-800">
                      <input
                        type="checkbox"
                        checked={draftVisibility.sections[sectionKey]}
                        onChange={() => toggleSection(sectionKey)}
                        className="size-4 rounded border-gray-300 text-[#335CFF]"
                      />
                      <span>{meta.label}</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Move ${meta.label} up`}
                        disabled={index === 0}
                        onClick={() => moveSection(index, -1)}
                        className="inline-flex size-7 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${meta.label} down`}
                        disabled={index === draftVisibility.sectionOrder.length - 1}
                        onClick={() => moveSection(index, 1)}
                        className="inline-flex size-7 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {visibilityFeedback ? (
            <p
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs ${
                visibilityFeedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {visibilityFeedback.text}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-gray-100 pt-4">
            <button
              type="button"
              disabled={!hasUnsavedVisibility || savingVisibility}
              onClick={handleCancelVisibility}
              className="inline-flex h-9 items-center rounded-lg border border-gray-200 bg-white px-4 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasUnsavedVisibility || savingVisibility}
              onClick={handleSaveVisibility}
              className="inline-flex h-9 items-center rounded-lg bg-[#335CFF] px-4 text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
            >
              {savingVisibility ? "Saving..." : "Save Visibility & Order"}
            </button>
          </div>
        </div>

        <aside className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-semibold text-gray-700">
              Live Unsaved Preview
            </p>
            <span className="text-[11px] text-gray-400">
              {hasUnsavedVisibility ? "Previewing draft" : "Matches published card"}
            </span>
          </div>
          <CardLivePreview
            card={{ ...profile.card, visibilityConfig: draftVisibility }}
            mode="sidebar"
            profileUrl={publicProfileUrl}
          />
        </aside>
      </section>
    </DashboardToolShell>
  );
}
