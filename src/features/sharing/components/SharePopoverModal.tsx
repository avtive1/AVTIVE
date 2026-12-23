"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  Lock,
  Mail,
  MessageCircle,
  Plus,
  QrCode,
  Share2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModalFocusTrap } from "@/lib/accessibility/use-modal-focus";
import { renderQrToDataUrl, triggerPngDownload } from "../qr-renderer";
import type { ShareBlockedReason, SharingConfig } from "../sharing.types";
import { QrCodePreviewCanvas } from "./QrCodePreviewCanvas";

type SharePopoverModalProps = {
  open: boolean;
  onClose: () => void;
  profileName: string;
  usernameSlug: string;
  publicProfileUrl: string;
  qrProfileUrl: string;
  config: SharingConfig;
  canShare?: boolean;
  shareBlockedReason?: ShareBlockedReason;
  profileCompletionPercent?: number;
  nextIncompleteProfileHref?: string;
};

/**
 * Share modal popover matching Avtive.pdf Page 15.
 * Blocks all sharing actions until profile completion reaches 100%, visibility is Public,
 * and a persisted public URL slug exists.
 */
export function SharePopoverModal({
  open,
  onClose,
  profileName,
  usernameSlug,
  publicProfileUrl,
  qrProfileUrl,
  config,
  canShare: canShareProp,
  shareBlockedReason = "incomplete",
  profileCompletionPercent = 100,
  nextIncompleteProfileHref = "/profile",
}: SharePopoverModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQrExpanded, setShowQrExpanded] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useModalFocusTrap(open, dialogRef, onClose);

  if (!open) return null;

  const canShare =
    canShareProp !== undefined
      ? canShareProp
      : profileCompletionPercent >= 100 && Boolean(publicProfileUrl);
  const shareUrlWithSource = `${publicProfileUrl}?src=link`;
  const shareText = `Connect with ${profileName} on avtive`;

  const handleCopy = async () => {
    if (!canShare) return;
    try {
      await navigator.clipboard.writeText(shareUrlWithSource);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked in non-HTTPS test context
    }
  };

  const handleDownloadQr = async () => {
    if (!canShare) return;
    setDownloadError("");
    setDownloading(true);
    try {
      const png = await renderQrToDataUrl({
        value: qrProfileUrl,
        size: 800,
        color: config.qrColor,
        style: config.qrStyle,
        logoUrl: config.qrLogoUrl,
        showDefaultLogo: true,
      });
      triggerPngDownload(png, `${usernameSlug || "avtive"}-qr-code.png`);
    } catch {
      setDownloadError("Unable to export QR PNG right now. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${profileName} | Avtive`,
          text: shareText,
          url: shareUrlWithSource,
        });
      } catch {
        // User dismissed share sheet
      }
    }
  };

  const linkedinHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    shareUrlWithSource
  )}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `${shareText}: ${shareUrlWithSource}`
  )}`;
  const twitterHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareText
  )}&url=${encodeURIComponent(shareUrlWithSource)}`;
  const emailHref = `mailto:?subject=${encodeURIComponent(
    `${profileName} — Digital Business Card`
  )}&body=${encodeURIComponent(`${shareText}\n\n${shareUrlWithSource}`)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share your digital business card"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-[440px] rounded-2xl border border-gray-200 bg-white p-5 shadow-xl outline-none"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Share</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex size-8 items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-gray-800"
          >
            <X className="size-4" />
          </button>
        </div>

        {!canShare ? (
          <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
            <Lock className="mx-auto size-5 text-amber-600" />
            <p className="text-sm font-semibold text-gray-900">
              {shareBlockedReason === "private"
                ? "Public sharing is turned off"
                : shareBlockedReason === "missing_slug"
                  ? "Public URL not saved yet"
                  : shareBlockedReason === "unavailable"
                    ? "Public card unavailable right now"
                    : `Complete your profile to share (${profileCompletionPercent}%)`}
            </p>
            <p className="text-xs text-gray-600">
              {shareBlockedReason === "private"
                ? "Set your card visibility to Public in Profile Settings to enable sharing."
                : shareBlockedReason === "missing_slug"
                  ? "Save your profile username slug in Profile Settings before sharing."
                  : shareBlockedReason === "unavailable"
                    ? "Please check your Profile Settings or try again shortly."
                    : "You must complete 100% of your profile before sharing your link, QR code, or social card."}
            </p>
            <Link
              href={nextIncompleteProfileHref}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#335CFF] px-4 text-xs font-semibold text-white hover:bg-[#294EE0]"
            >
              {shareBlockedReason === "incomplete"
                ? "Complete Profile"
                : "Open Profile Settings"}
            </Link>
          </div>
        ) : (
        <>
        {/* Profile URL + Copy */}
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] p-1.5">
          <input
            type="text"
            readOnly
            aria-label="Public profile URL"
            value={shareUrlWithSource}
            className="min-w-0 flex-1 bg-transparent px-2 text-xs font-medium text-gray-700 outline-none"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleCopy()}
            className="h-8 gap-1.5 rounded-lg border-blue-100 bg-[#EEF2FF] px-3 text-xs font-semibold text-[#335CFF] hover:bg-[#E0E7FF]"
          >
            {copied ? (
              <>
                <Check className="size-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                <span>Copy</span>
              </>
            )}
          </Button>
        </div>

        {/* Primary Share Action Circles (PDF Page 15) */}
        {downloadError ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {downloadError}
          </p>
        ) : null}
        <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-6">
          <Link
            href={`/p/${encodeURIComponent(usernameSlug)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white shadow-2xs transition-colors hover:border-[#335CFF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/brand/diamond.svg"
                alt="My Avtive"
                className="h-5 w-auto"
              />
            </span>
            <span className="text-[11px] font-medium text-gray-600">
              My Avtive
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setShowQrExpanded((prev) => !prev)}
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <span
              className={`flex size-11 items-center justify-center rounded-full border shadow-2xs transition-colors ${
                showQrExpanded
                  ? "border-[#335CFF] bg-blue-50 text-[#335CFF]"
                  : "border-gray-200 bg-white text-gray-700 hover:border-[#335CFF]"
              }`}
            >
              <QrCode className="size-5" />
            </span>
            <span className="text-[11px] font-medium text-gray-600">
              QR Code
            </span>
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadQr()}
            className="flex flex-col items-center gap-1.5 text-center disabled:opacity-50"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-2xs transition-colors hover:border-[#335CFF]">
              <Download className="size-5" />
            </span>
            <span className="text-[11px] font-medium text-gray-600">
              Download
            </span>
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white text-emerald-600 shadow-2xs transition-colors hover:border-emerald-400">
              <MessageCircle className="size-5" />
            </span>
            <span className="text-[11px] font-medium text-gray-600">
              WhatsApp
            </span>
          </a>

          <a
            href={linkedinHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white text-xs font-extrabold text-[#0A66C2] shadow-2xs transition-colors hover:border-[#0A66C2]">
              in
            </span>
            <span className="text-[11px] font-medium text-gray-600">
              LinkedIn
            </span>
          </a>

          <button
            type="button"
            onClick={() => setShowMoreOptions((prev) => !prev)}
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-2xs transition-colors hover:border-[#335CFF]">
              <Plus className="size-5" />
            </span>
            <span className="text-[11px] font-medium text-gray-600">
              Add more
            </span>
          </button>
        </div>

        {/* Expanded QR Preview */}
        {showQrExpanded ? (
          <div className="mt-4 flex flex-col items-center rounded-xl border border-gray-100 bg-[#F9FAFB] p-4">
            <QrCodePreviewCanvas
              value={qrProfileUrl}
              size={180}
              color={config.qrColor}
              style={config.qrStyle}
              logoUrl={config.qrLogoUrl}
            />
            <p className="mt-2 text-[11px] text-gray-500">
              Scans directly to {qrProfileUrl}
            </p>
          </div>
        ) : null}

        {/* Extra Share Channels */}
        {showMoreOptions ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
            <a
              href={twitterHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <span>Share on X</span>
            </a>
            <a
              href={emailHref}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Mail className="size-3.5" />
              <span>Email Link</span>
            </a>
            {typeof navigator !== "undefined" &&
            typeof navigator.share === "function" ? (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                <Share2 className="size-3.5" />
                <span>System Share</span>
              </button>
            ) : null}
          </div>
        ) : null}
        </>
        )}
      </div>
    </div>
  );
}
