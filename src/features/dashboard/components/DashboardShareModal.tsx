"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Share2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  readCachedQrRecord,
  saveCachedQrRecord,
} from "@/features/leads/offline-idb";
import { QrCodePreviewCanvas } from "@/features/sharing/components/QrCodePreviewCanvas";
import { renderQrToDataUrl, triggerPngDownload } from "@/features/sharing/qr-renderer";
import { resolveCanonicalPublicOrigin } from "@/lib/public-origin";
import { useModalFocusTrap } from "@/lib/accessibility/use-modal-focus";

type DashboardShareModalProps = {
  open: boolean;
  onClose: () => void;
  fullName: string;
  publicSlug: string;
  profileCompletionPercent: number;
  nextIncompleteProfileHref?: string;
  nextIncompleteProfileLabel?: string;
};

/**
 * Direct Dashboard Sharing Modal displaying the user's actual scannable QR code
 * and canonical public profile URL immediately without leaving the dashboard.
 * Caches the rendered QR PNG locally (IndexedDB + localStorage) for offline access.
 */
export function DashboardShareModal({
  open,
  onClose,
  fullName,
  publicSlug,
  profileCompletionPercent,
  nextIncompleteProfileHref = "/profile",
  nextIncompleteProfileLabel = "Complete Profile",
}: DashboardShareModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [cachedQrDataUrl, setCachedQrDataUrl] = useState<string | null>(null);

  useModalFocusTrap(open, dialogRef, onClose);

  const canShare = profileCompletionPercent >= 100 && Boolean(publicSlug);
  const publicUrl = useMemo(() => {
    if (!publicSlug) return "";
    const origin = resolveCanonicalPublicOrigin();
    return `${origin}/p/${encodeURIComponent(publicSlug)}?src=qr`;
  }, [publicSlug]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncOnline = () => setIsOnline(navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  // Cache QR PNG locally when open online so it remains available and downloadable offline
  useEffect(() => {
    if (!open || !canShare || !publicSlug || !publicUrl) return;
    let active = true;
    void (async () => {
      const existing = await readCachedQrRecord(publicSlug);
      if (active && existing?.dataUrl && existing.profileUrl === publicUrl) {
        setCachedQrDataUrl(existing.dataUrl);
      } else if (active) {
        setCachedQrDataUrl(null);
      }
      try {
        const png = await renderQrToDataUrl({
          value: publicUrl,
          size: 800,
          color: "#111827",
          style: "square",
          logoUrl: null,
          showDefaultLogo: true,
        });
        if (!active) return;
        setCachedQrDataUrl(png);
        await saveCachedQrRecord({
          slug: publicSlug,
          dataUrl: png,
          profileUrl: publicUrl,
          cachedAt: new Date().toISOString(),
        });
      } catch {
        // Keep existing cached PNG when offline or logo cross-origin fails
      }
    })();
    return () => {
      active = false;
    };
  }, [open, canShare, publicSlug, publicUrl]);

  const handleCopy = async () => {
    if (!publicUrl || !canShare) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage("Could not copy link.");
    }
  };

  const handleShareNative = async () => {
    if (!publicUrl || !canShare) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${fullName} on Avtive`,
          url: publicUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    await handleCopy();
  };

  const handleDownloadQr = async () => {
    if (!publicUrl || !canShare) return;
    setErrorMessage("");
    setDownloading(true);
    try {
      const filename = `${publicSlug || "avtive"}-qr-code.png`;
      if (cachedQrDataUrl) {
        triggerPngDownload(cachedQrDataUrl, filename);
        return;
      }
      const png = await renderQrToDataUrl({
        value: publicUrl,
        size: 800,
        color: "#111827",
        style: "square",
        logoUrl: null,
        showDefaultLogo: true,
      });
      setCachedQrDataUrl(png);
      await saveCachedQrRecord({
        slug: publicSlug,
        dataUrl: png,
        profileUrl: publicUrl,
        cachedAt: new Date().toISOString(),
      });
      triggerPngDownload(png, filename);
    } catch {
      setErrorMessage("Unable to download QR code.");
    } finally {
      setDownloading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-share-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-xl focus:outline-none sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2
              id="dashboard-share-title"
              className="text-base font-semibold text-gray-900"
            >
              Share Your Card
            </h2>
            {!isOnline ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                <CloudOff className="size-3" />
                <span>Offline</span>
              </span>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Close share dialog"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="size-4" />
          </button>
        </div>

        {!canShare ? (
          <div className="mt-5 space-y-3 rounded-xl border border-amber-100 bg-amber-50/70 p-5 text-center">
            <Lock className="mx-auto size-7 text-amber-600" />
            <p className="text-sm font-semibold text-gray-900">
              Complete your profile to share
            </p>
            <p className="text-xs text-gray-600">
              Your profile is {profileCompletionPercent}% complete. Finish all
              required fields first.
            </p>
            <Button
              asChild
              className="mt-1 h-10 w-full rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
            >
              <Link href={nextIncompleteProfileHref} onClick={onClose}>
                {nextIncompleteProfileLabel}
              </Link>
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-[#F9FAFB] p-4">
              {!isOnline && cachedQrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cachedQrDataUrl}
                  alt="Saved offline QR code"
                  className="size-[180px] rounded-lg bg-white p-1"
                />
              ) : (
                <QrCodePreviewCanvas
                  value={publicUrl}
                  size={180}
                  color="#111827"
                  style="square"
                  logoUrl={null}
                  showDefaultLogo
                />
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={downloading}
                onClick={() => void handleDownloadQr()}
                className="mt-3 h-8 gap-1.5 rounded-lg border-gray-200 bg-white text-xs font-medium"
              >
                <Download className="size-3.5" />
                <span>{downloading ? "Downloading..." : "Download QR"}</span>
              </Button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-700">
                Public Profile Link
              </p>
              <input
                type="text"
                readOnly
                value={publicUrl}
                aria-label="Public profile URL"
                className="h-10 w-full rounded-xl border border-gray-200 bg-[#F9FAFB] px-3 text-xs text-gray-800"
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopy()}
                  className="h-9 gap-1.5 rounded-xl border-gray-200 bg-white text-xs font-medium"
                >
                  {copied ? (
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
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleShareNative()}
                  className="h-9 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
                >
                  <Share2 className="size-3.5" />
                  <span>Share Link</span>
                </Button>
              </div>
              <Link
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-1 pt-1 text-xs font-medium text-[#335CFF] hover:underline"
              >
                <span>Open Public Card</span>
                <ExternalLink className="size-3" />
              </Link>
            </div>

            {errorMessage ? (
              <p role="alert" className="text-center text-xs text-red-600">
                {errorMessage}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
