"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  QrCode,
  Share2,
  Smartphone,
  Wifi,
} from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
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

  const nfcTargetUrl = `${publicProfileUrl}?src=nfc`;
  const shareLinkUrl = `${publicProfileUrl}?src=link`;
  const qrUrl = `${publicProfileUrl}?src=qr`;

  const handleWriteNfcTag = async () => {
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
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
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
      badge={nfcSupported ? "Web NFC Available" : "QR & Link Fallback Mode"}
    >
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
                onClick={() => void handleCopy(nfcTargetUrl, "nfc")}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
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
              disabled={!nfcSupported || nfcState.kind === "writing"}
              onClick={() => void handleWriteNfcTag()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#335CFF] px-4 text-sm font-medium text-white transition-colors hover:bg-[#294EE0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Smartphone className="size-4" />
              <span>
                {nfcState.kind === "writing"
                  ? "Hold NFC Tag Near Device..."
                  : "Write Profile to NFC Tag"}
              </span>
            </button>

            {webShareSupported ? (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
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
                onClick={() => void handleCopy(shareLinkUrl, "link")}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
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
              <Link
                href={`/p/${encodeURIComponent(profile.card.usernameSlug)}?src=link`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-[#335CFF] hover:bg-blue-100"
              >
                <ExternalLink className="size-3.5" />
                <span>Open</span>
              </Link>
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
    </DashboardToolShell>
  );
}
