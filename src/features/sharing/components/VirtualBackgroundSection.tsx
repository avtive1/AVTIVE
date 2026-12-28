"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Download, Loader2, Pipette, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { exportVirtualBackgroundPng } from "../canvas-exporters";
import { saveSharingConfigAction } from "../sharing.actions";
import {
  QR_COLOR_SWATCHES,
  VIRTUAL_BG_LIBRARY,
  type SharingConfig,
  type SharingWorkspaceBundle,
  type VirtualBackgroundFieldToggles,
} from "../sharing.types";
import { QrCodePreviewCanvas } from "./QrCodePreviewCanvas";
import { SharingWorkspaceShell } from "./SharingWorkspaceShell";

const VB_TOGGLES: { key: keyof VirtualBackgroundFieldToggles; label: string }[] = [
  { key: "condensedView", label: "Condensed View" },
  { key: "location", label: "Location" },
  { key: "qrCode", label: "QR Code" },
  { key: "company", label: "Company" },
  { key: "name", label: "Name" },
  { key: "qrCodeLogo", label: "QR Code Logo" },
  { key: "jobTitle", label: "Job Title" },
];

type VirtualBackgroundSectionProps = {
  bundle: SharingWorkspaceBundle;
};

/**
 * Virtual Background studio matching Avtive.pdf Pages 37 (Browse Library) & 46 (Upload Image).
 */
export function VirtualBackgroundSection({
  bundle,
}: VirtualBackgroundSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);

  const [savedConfig, setSavedConfig] = useState<SharingConfig>(bundle.config);
  const [config, setConfig] = useState<SharingConfig>(bundle.config);
  const [uploading, setUploading] = useState(false);
  const configSignature = useMemo(
    () =>
      JSON.stringify({
        vbColor: config.vbColor,
        vbFields: config.vbFields,
        vbSource: config.vbSource,
        vbImageUrl: config.vbImageUrl,
      }),
    [config.vbColor, config.vbFields, config.vbSource, config.vbImageUrl]
  );
  const saveFeedback = useActionFeedback(configSignature);
  const saving = saveFeedback.isPending;
  const [downloading, setDownloading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [prevConfig, setPrevConfig] = useState(bundle.config);
  if (prevConfig !== bundle.config) {
    setPrevConfig(bundle.config);
    setSavedConfig(bundle.config);
    setConfig(bundle.config);
  }

  const card = bundle.profile.card;
  const f = config.vbFields;

  const toggleField = (key: keyof VirtualBackgroundFieldToggles) => {
    setConfig((prev) => ({
      ...prev,
      vbFields: { ...prev.vbFields, [key]: !prev.vbFields[key] },
    }));
  };

  const handleUploadBg = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMessage("");
    setStatusMessage("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", "virtual-background");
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
        setErrorMessage(json.error || "Unable to upload background image.");
        return;
      }
      setConfig((prev) => ({
        ...prev,
        vbSource: "upload",
        vbImageUrl: json.url as string,
      }));
      setStatusMessage("Custom background uploaded. Click Update to save.");
    } catch {
      setErrorMessage("Network error while uploading background.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    saveFeedback.start();
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await saveSharingConfigAction({
        vbColor: config.vbColor,
        vbFields: config.vbFields,
        vbSource: config.vbSource,
        vbImageUrl: config.vbImageUrl,
      });
      if (!res.ok) {
        setErrorMessage(res.formError);
        saveFeedback.fail();
        return;
      }
      setSavedConfig(config);
      saveFeedback.succeed(configSignature);
      setStatusMessage("Virtual background settings saved.");
    } catch {
      setErrorMessage("Network error while saving virtual background settings.");
      saveFeedback.fail();
    }
  };

  const handleDownload = async () => {
    setErrorMessage("");
    setDownloading(true);
    try {
      await exportVirtualBackgroundPng(card, config, bundle.qrProfileUrl);
    } catch {
      setErrorMessage(
        "Unable to export virtual background PNG. Check image permissions or try another background."
      );
    } finally {
      setDownloading(false);
    }
  };

  const previewSlot = (
    <div className="space-y-3">
      <div
        data-testid="virtual-background-preview"
        className="relative aspect-video w-full overflow-hidden rounded-2xl border border-gray-200 bg-slate-900 shadow-sm"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={config.vbImageUrl}
          alt="Virtual background preview"
          className="h-full w-full object-cover"
        />
        <div
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: config.vbColor }}
        />

        {/* Overlay Info Badge */}
        {f.name || f.jobTitle || f.company || f.location ? (
          <div
            className={`absolute top-3 left-3 max-w-[58%] rounded-lg bg-white/92 shadow-xs backdrop-blur-xs ${
              f.condensedView ? "px-2.5 py-2" : "px-3.5 py-2.5"
            }`}
          >
            {f.name ? (
              <p className="truncate text-xs font-bold text-gray-900">
                {card.name}
              </p>
            ) : null}
            {f.jobTitle && card.title ? (
              <p className="truncate text-[10px] font-medium text-gray-700">
                {card.title}
              </p>
            ) : null}
            {(f.company && card.organization) || (f.location && card.location) ? (
              <p className="truncate text-[9px] text-gray-500">
                {[
                  f.company ? card.organization : "",
                  f.location ? card.location : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Overlay QR Code */}
        {f.qrCode ? (
          <div className="absolute top-3 right-3 flex flex-col items-center rounded-lg bg-white/95 p-1.5 shadow-sm">
            <QrCodePreviewCanvas
              value={bundle.qrProfileUrl}
              size={64}
              color={config.qrColor}
              style={config.qrStyle}
              logoUrl={f.qrCodeLogo ? config.qrLogoUrl : null}
              showDefaultLogo={f.qrCodeLogo}
            />
            <span
              className="mt-0.5 text-[8px] font-semibold"
              style={{ color: config.vbColor }}
            >
              Connect with me
            </span>
          </div>
        ) : null}
      </div>

      <Button
        type="button"
        disabled={downloading}
        onClick={() => void handleDownload()}
        className="h-10 w-full gap-2 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
      >
        <Download className="size-4" />
        <span>
          {downloading ? "Rendering 1920×1080 PNG..." : "Download Background"}
        </span>
      </Button>
    </div>
  );

  return (
    <SharingWorkspaceShell
      activeSection="virtual-background"
      profile={bundle.profile}
      config={config}
      publicProfileUrl={bundle.publicProfileUrl}
      qrProfileUrl={bundle.qrProfileUrl}
      sharingTableReady={bundle.sharingTableReady}
      previewSlot={previewSlot}
    >
      <div className="space-y-5">
        {/* Accent Color Picker */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-800">Choose color</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={colorInputRef}
              type="color"
              aria-label="Custom background accent color"
              value={config.vbColor}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, vbColor: e.target.value }))
              }
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => colorInputRef.current?.click()}
              aria-label="Pick custom accent color"
              className="inline-flex size-7 items-center justify-center rounded-full border border-gray-300 bg-white text-gray-600"
            >
              <Pipette className="size-3.5" />
            </button>
            {QR_COLOR_SWATCHES.map((hex) => {
              const selected =
                config.vbColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select accent color ${hex}`}
                  onClick={() => setConfig((prev) => ({ ...prev, vbColor: hex }))}
                  className={`size-7 rounded-full border-2 ${
                    selected
                      ? "scale-110 border-[#335CFF] ring-2 ring-[#335CFF]/30"
                      : "border-white shadow-xs"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        </div>

        {/* Field Toggles */}
        <div className="grid grid-cols-2 gap-3 border-y border-gray-100 py-4">
          {VB_TOGGLES.map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700"
            >
              <Checkbox
                checked={config.vbFields[item.key]}
                onCheckedChange={() => toggleField(item.key)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {/* Browse Library vs Upload Image Tabs (Pages 37 & 46) */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 rounded-xl bg-[#F3F4F6] p-1">
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({ ...prev, vbSource: "library" }))
              }
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                config.vbSource === "library"
                  ? "bg-white text-gray-900 shadow-2xs"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              Browse Library
            </button>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({ ...prev, vbSource: "upload" }))
              }
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                config.vbSource === "upload"
                  ? "bg-white text-gray-900 shadow-2xs"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              Upload Image
            </button>
          </div>

          {config.vbSource === "library" ? (
            <div className="grid grid-cols-2 gap-3">
              {VIRTUAL_BG_LIBRARY.map((item) => {
                const selected = config.vbImageUrl === item.url;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        vbSource: "library",
                        vbImageUrl: item.url,
                      }))
                    }
                    className={`overflow-hidden rounded-xl border-2 transition-all ${
                      selected
                        ? "border-[#335CFF] ring-2 ring-[#335CFF]/20"
                        : "border-transparent hover:border-gray-300"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.label}
                      className="aspect-video w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] px-4 py-8 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleUploadBg(e)}
                className="hidden"
                aria-label="Upload virtual background image"
              />
              <p className="text-sm font-semibold text-gray-800">
                Select image to upload
              </p>
              <p className="mt-1 text-xs text-gray-500">
                JPEG, PNG, or WebP up to 5 MB (16:9 recommended).
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-4 text-xs font-medium text-gray-700"
              >
                {uploading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                <span>Upload</span>
              </Button>
            </div>
          )}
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
            onClick={() => {
              saveFeedback.reset();
              setConfig(savedConfig);
              setErrorMessage("");
              setStatusMessage("Restored saved virtual background settings.");
            }}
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
