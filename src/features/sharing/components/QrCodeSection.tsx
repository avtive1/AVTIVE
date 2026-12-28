"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Check, Copy, Download, Loader2, Lock, Pipette, Trash2, Upload, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { renderQrToDataUrl, triggerPngDownload } from "../qr-renderer";
import { saveSharingConfigAction } from "../sharing.actions";
import {
  QR_COLOR_SWATCHES,
  type QrStyle,
  type SharingConfig,
  type SharingWorkspaceBundle,
} from "../sharing.types";
import { QrCodePreviewCanvas } from "./QrCodePreviewCanvas";
import { SharingWorkspaceShell } from "./SharingWorkspaceShell";

type QrCodeSectionProps = {
  bundle: SharingWorkspaceBundle;
};

/**
 * Generate QR Code studio matching Avtive.pdf Page 14.
 */
export function QrCodeSection({ bundle }: QrCodeSectionProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);

  const [savedConfig, setSavedConfig] = useState<SharingConfig>(bundle.config);
  const [config, setConfig] = useState<SharingConfig>(bundle.config);

  const [uploading, setUploading] = useState(false);
  const configSignature = useMemo(
    () =>
      JSON.stringify({
        qrColor: config.qrColor,
        qrStyle: config.qrStyle,
        qrLogoUrl: config.qrLogoUrl,
      }),
    [config.qrColor, config.qrStyle, config.qrLogoUrl]
  );
  const saveFeedback = useActionFeedback(configSignature);
  const saving = saveFeedback.isPending;
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [prevConfig, setPrevConfig] = useState(bundle.config);
  if (prevConfig !== bundle.config) {
    setPrevConfig(bundle.config);
    setSavedConfig(bundle.config);
    setConfig(bundle.config);
  }
  const canShare = bundle.canShare;
  const blockedMessage =
    bundle.shareBlockedReason === "private"
      ? "Turn on Public visibility in Profile Settings to enable QR sharing."
      : bundle.shareBlockedReason === "missing_slug"
        ? "Save your profile URL slug in Profile Settings to generate a QR code."
        : bundle.shareBlockedReason === "unavailable"
          ? "Your public card is not yet live. Verify your profile details in Profile Settings."
          : `Complete 100% of your profile (${bundle.profile.profileCompletionPercent}%) to unlock your scannable QR code.`;

  const handleUploadLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMessage("");
    setStatusMessage("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", "qr-logo");
      const res = await fetch("/api/profile/media", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        ok: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.url) {
        setErrorMessage(json.error || "Unable to upload QR center logo.");
        return;
      }
      setConfig((prev) => ({ ...prev, qrLogoUrl: json.url ?? null }));
      setStatusMessage("Custom QR logo uploaded. Click Update to save.");
    } catch {
      setErrorMessage("Network error while uploading logo.");
    } finally {
      setUploading(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!canShare) return;
    try {
      await navigator.clipboard.writeText(bundle.qrProfileUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPng = async () => {
    if (!canShare) return;
    setErrorMessage("");
    setDownloading(true);
    try {
      const png = await renderQrToDataUrl({
        value: bundle.qrProfileUrl,
        size: 800,
        color: config.qrColor,
        style: config.qrStyle,
        logoUrl: config.qrLogoUrl,
        showDefaultLogo: true,
      });
      triggerPngDownload(
        png,
        `${bundle.profile.card.usernameSlug || "avtive"}-qr-code.png`
      );
    } catch {
      setErrorMessage(
        "Unable to export QR PNG. Try resetting the custom logo or retrying."
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleDiscard = () => {
    saveFeedback.reset();
    setConfig(savedConfig);
    setErrorMessage("");
    setStatusMessage("Restored last saved QR settings.");
  };

  const handleSave = async () => {
    if (saving) return;
    saveFeedback.start();
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await saveSharingConfigAction({
        qrColor: config.qrColor,
        qrStyle: config.qrStyle,
        qrLogoUrl: config.qrLogoUrl,
      });
      if (!res.ok) {
        setErrorMessage(res.formError);
        saveFeedback.fail();
        return;
      }
      setSavedConfig(config);
      saveFeedback.succeed(configSignature);
      setStatusMessage(res.message);
    } catch {
      setErrorMessage("Network error while saving QR settings.");
      saveFeedback.fail();
    }
  };

  const previewSlot = (
    <div className="space-y-3">
      {canShare && bundle.qrProfileUrl ? (
        <div className="flex flex-col items-center rounded-2xl bg-linear-to-br from-[#5B21B6] via-[#86198F] to-[#1E1B4B] px-6 py-7 text-center shadow-sm">
          <div className="rounded-2xl bg-white p-3.5 shadow-md">
            <QrCodePreviewCanvas
              value={bundle.qrProfileUrl}
              size={212}
              color={config.qrColor}
              style={config.qrStyle}
              logoUrl={config.qrLogoUrl}
              showDefaultLogo
            />
          </div>
          <p className="mt-4 text-sm font-medium text-white/95">
            Scan to Connect
          </p>
        </div>
      ) : (
        <div
          data-testid="qr-locked-preview"
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-6 py-10 text-center"
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Lock className="size-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-gray-900">
            QR Code Locked
          </p>
          <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-gray-600">
            {blockedMessage}
          </p>
        </div>
      )}

      <Button
        type="button"
        disabled={downloading || !canShare || !bundle.qrProfileUrl}
        onClick={() => void handleDownloadPng()}
        className="h-10 w-full gap-2 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0] disabled:bg-gray-200 disabled:text-gray-500"
      >
        <Download className="size-4" />
        <span>
          {!canShare
            ? bundle.shareBlockedReason === "private"
              ? "Make Card Public to Download"
              : bundle.shareBlockedReason === "missing_slug"
                ? "Save Public URL to Download"
                : bundle.shareBlockedReason === "unavailable"
                  ? "QR Temporarily Unavailable"
                  : "Complete Profile (100%) to Download"
            : downloading
              ? "Exporting PNG..."
              : "Download QR PNG"}
        </span>
      </Button>
    </div>
  );

  return (
    <SharingWorkspaceShell
      activeSection="qr-code"
      profile={bundle.profile}
      config={config}
      publicProfileUrl={bundle.publicProfileUrl}
      qrProfileUrl={bundle.qrProfileUrl}
      sharingTableReady={bundle.sharingTableReady}
      canShare={bundle.canShare}
      shareBlockedReason={bundle.shareBlockedReason}
      previewSlot={previewSlot}
    >
      <div className="space-y-6">
        {/* Custom Logo Upload Row (Page 14) */}
        <div className="flex flex-wrap items-center gap-4">
          <input
            ref={logoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleUploadLogo(e)}
            className="hidden"
            aria-label="Upload custom QR center logo"
          />

          {config.qrLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={config.qrLogoUrl}
              alt="Custom QR logo"
              className="size-14 rounded-full border border-gray-200 object-cover"
            />
          ) : (
            <div className="flex size-14 items-center justify-center rounded-full border border-gray-200 bg-gray-100 text-gray-400">
              <User className="size-6" />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                Custom logo
              </h2>
              <p className="text-xs text-gray-500">
                Add custom logo to be displayed in the middle of the QR Code.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => logoInputRef.current?.click()}
                className="h-8 gap-1.5 rounded-lg border-gray-200 px-3 text-xs font-medium text-gray-700"
              >
                {uploading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                <span>{config.qrLogoUrl ? "Replace" : "Upload"}</span>
              </Button>
              {config.qrLogoUrl ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, qrLogoUrl: null }))
                  }
                  className="h-8 gap-1 rounded-lg border-gray-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="size-3.5" />
                  <span>Reset Default</span>
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Public Profile URL + Copy */}
        <div className="space-y-1.5">
          <label
            htmlFor="qr-profile-url"
            className="text-xs font-semibold text-gray-800"
          >
            URL
          </label>
          <div className="flex items-center overflow-hidden rounded-xl border border-gray-200 bg-white">
            <input
              id="qr-profile-url"
              type="text"
              readOnly
              value={
                canShare && bundle.qrProfileUrl
                  ? bundle.qrProfileUrl
                  : "Public QR URL unavailable until sharing requirements are met"
              }
              className="h-11 min-w-0 flex-1 px-3.5 text-xs font-medium text-gray-700 outline-none"
            />
            <button
              type="button"
              disabled={!canShare}
              onClick={() => void handleCopyUrl()}
              aria-label="Copy profile QR URL"
              className="inline-flex h-11 items-center gap-1.5 border-l border-gray-200 bg-[#EEF2FF] px-3.5 text-xs font-semibold text-[#335CFF] hover:bg-[#E0E7FF] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
            >
              {copied ? (
                <>
                  <Check className="size-4" />
                  <span>Copied</span>
                </>
              ) : (
                <Copy className="size-4" />
              )}
            </button>
          </div>
        </div>

        {/* Choose Color Swatches (Page 14) */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-gray-800">Choose color</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={colorInputRef}
              type="color"
              aria-label="Custom QR color picker"
              value={config.qrColor}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, qrColor: e.target.value }))
              }
              className="sr-only"
            />
            <button
              type="button"
              aria-label="Pick custom QR color"
              onClick={() => colorInputRef.current?.click()}
              className="inline-flex size-7 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-600 hover:border-[#335CFF]"
            >
              <Pipette className="size-3.5" />
            </button>
            {QR_COLOR_SWATCHES.map((hex) => {
              const selected =
                config.qrColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select QR color ${hex}`}
                  aria-pressed={selected}
                  onClick={() => setConfig((prev) => ({ ...prev, qrColor: hex }))}
                  className={`size-7 rounded-full border-2 transition-transform ${
                    selected
                      ? "scale-110 border-[#335CFF] ring-2 ring-[#335CFF]/30"
                      : "border-white shadow-xs hover:scale-105"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        </div>

        {/* Choose a Style (Page 14: square, rounded, circle) */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-gray-800">Choose a style</p>
          <div className="flex items-center gap-3">
            {(
              [
                { id: "square", label: "Square", shapeClass: "rounded-none" },
                { id: "rounded", label: "Rounded", shapeClass: "rounded-md" },
                { id: "circle", label: "Circle", shapeClass: "rounded-full" },
              ] as { id: QrStyle; label: string; shapeClass: string }[]
            ).map((opt) => {
              const selected = config.qrStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-label={`QR style ${opt.label}`}
                  aria-pressed={selected}
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, qrStyle: opt.id }))
                  }
                  className={`flex size-12 items-center justify-center rounded-xl border transition-colors ${
                    selected
                      ? "border-[#335CFF] bg-blue-50/40 ring-1 ring-[#335CFF]"
                      : "border-gray-200 bg-[#F9FAFB] hover:border-gray-300"
                  }`}
                >
                  <span
                    className={`size-6 border-2 ${opt.shapeClass} ${
                      selected ? "border-[#335CFF]" : "border-gray-800"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            {errorMessage}
          </div>
        ) : null}

        {statusMessage ? (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700"
          >
            {statusMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-5">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={handleDiscard}
            className="h-11 rounded-xl border-gray-200 bg-white text-sm font-medium text-gray-700"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-11 rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
          >
            {saveFeedback.getLabel({
              idle: "Update",
              pending: "Updating...",
              saved: "Updated ✓",
              error: "Try Again",
            })}
          </Button>
        </div>
      </div>
    </SharingWorkspaceShell>
  );
}
