"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  Check,
  Code2,
  Copy,
  Globe,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { buildEmailSignatureHtml } from "../canvas-exporters";
import { renderQrToDataUrl } from "../qr-renderer";
import { saveSharingConfigAction } from "../sharing.actions";
import type {
  EmailSignatureFieldToggles,
  SharingConfig,
  SharingWorkspaceBundle,
} from "../sharing.types";
import { QrCodePreviewCanvas } from "./QrCodePreviewCanvas";
import { SharingWorkspaceShell } from "./SharingWorkspaceShell";

const SIG_TOGGLES: { key: keyof EmailSignatureFieldToggles; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "jobTitle", label: "Job Title" },
  { key: "company", label: "Company" },
  { key: "phoneNumber", label: "Phone Number" },
  { key: "location", label: "Location" },
  { key: "includeQrCode", label: "Include QR Code" },
  { key: "website", label: "Website" },
  { key: "socialMedia", label: "Social media" },
];

type EmailSignatureSectionProps = {
  bundle: SharingWorkspaceBundle;
};

/**
 * Email Signature studio matching Avtive.pdf Page 50 with real rich-text & HTML clipboard export.
 */
export function EmailSignatureSection({ bundle }: EmailSignatureSectionProps) {
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const [savedConfig, setSavedConfig] = useState<SharingConfig>(bundle.config);
  const [config, setConfig] = useState<SharingConfig>(bundle.config);
  const [uploading, setUploading] = useState<"avatar" | "banner" | null>(null);
  const configSignature = useMemo(
    () =>
      JSON.stringify({
        sigAvatarUrl: config.sigAvatarUrl,
        sigBannerUrl: config.sigBannerUrl,
        sigLinkUrl: config.sigLinkUrl,
        sigFields: config.sigFields,
        sigDisclaimer: config.sigDisclaimer,
      }),
    [
      config.sigAvatarUrl,
      config.sigBannerUrl,
      config.sigLinkUrl,
      config.sigFields,
      config.sigDisclaimer,
    ]
  );
  const saveFeedback = useActionFeedback(configSignature);
  const saving = saveFeedback.isPending;
  const [copiedRich, setCopiedRich] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [prevConfig, setPrevConfig] = useState(bundle.config);
  if (prevConfig !== bundle.config) {
    setPrevConfig(bundle.config);
    setSavedConfig(bundle.config);
    setConfig(bundle.config);
  }

  const card = bundle.profile.card;
  const f = config.sigFields;
  const effectiveAvatar = config.sigAvatarUrl || card.avatarUrl;

  const toggleField = (key: keyof EmailSignatureFieldToggles) => {
    setConfig((prev) => ({
      ...prev,
      sigFields: { ...prev.sigFields, [key]: !prev.sigFields[key] },
    }));
  };

  const handleUpload = async (
    kind: "avatar" | "banner",
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMessage("");
    setStatusMessage("");
    setUploading(kind);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", kind === "avatar" ? "avatar" : "signature-banner");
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
        setErrorMessage(json.error || "Image upload failed.");
        return;
      }
      setConfig((prev) => ({
        ...prev,
        [kind === "avatar" ? "sigAvatarUrl" : "sigBannerUrl"]: json.url ?? null,
      }));
      setStatusMessage("Image uploaded. Click Update to save.");
    } catch {
      setErrorMessage("Network error while uploading image.");
    } finally {
      setUploading(null);
    }
  };

  const handleCopySignature = async (asRawHtml: boolean) => {
    setErrorMessage("");
    try {
      const qrDataUrl = f.includeQrCode
        ? await renderQrToDataUrl({
            value: bundle.qrProfileUrl,
            size: 160,
            color: config.qrColor,
            style: config.qrStyle,
            logoUrl: config.qrLogoUrl,
            showDefaultLogo: true,
          })
        : undefined;

      const html = buildEmailSignatureHtml(
        card,
        config,
        bundle.publicProfileUrl,
        qrDataUrl
      );

      const plainText = [
        f.name ? card.name : "",
        f.jobTitle ? card.title : "",
        f.company ? card.organization : "",
        card.contact.email,
        f.phoneNumber && card.contact.phone
          ? `${card.contact.countryCode} ${card.contact.phone}`
          : "",
        config.sigLinkUrl || bundle.publicProfileUrl,
        config.sigDisclaimer,
      ]
        .filter(Boolean)
        .join("\n");

      if (
        !asRawHtml &&
        typeof ClipboardItem !== "undefined" &&
        navigator.clipboard?.write
      ) {
        const item = new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plainText], { type: "text/plain" }),
        });
        await navigator.clipboard.write([item]);
        setCopiedRich(true);
        setTimeout(() => setCopiedRich(false), 2500);
        return;
      }

      await navigator.clipboard.writeText(asRawHtml ? html : plainText);
      if (asRawHtml) {
        setCopiedHtml(true);
        setTimeout(() => setCopiedHtml(false), 2500);
      } else {
        setCopiedRich(true);
        setTimeout(() => setCopiedRich(false), 2500);
      }
    } catch {
      setErrorMessage(
        "Could not generate or copy signature. Check browser clipboard permissions and try again."
      );
    }
  };

  const handleSave = async () => {
    if (saving) return;
    saveFeedback.start();
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await saveSharingConfigAction({
        sigAvatarUrl: config.sigAvatarUrl,
        sigBannerUrl: config.sigBannerUrl,
        sigLinkUrl: config.sigLinkUrl,
        sigFields: config.sigFields,
        sigDisclaimer: config.sigDisclaimer,
      });
      if (!res.ok) {
        setErrorMessage(res.formError);
        saveFeedback.fail();
        return;
      }
      setSavedConfig(config);
      saveFeedback.succeed(configSignature);
      setStatusMessage("Email signature saved.");
    } catch {
      setErrorMessage("Network error while saving email signature.");
      saveFeedback.fail();
    }
  };

  const previewSlot = (
    <div className="space-y-3">
      <div
        data-testid="email-signature-preview"
        className="overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 border-r border-gray-100 pr-3">
            {f.name ? (
              <p className="truncate text-sm font-bold text-gray-900">
                {card.name}
              </p>
            ) : null}
            {f.jobTitle && card.title ? (
              <p className="truncate text-[11px] text-gray-500">{card.title}</p>
            ) : null}
            {f.company && card.organization ? (
              <p className="mt-1 truncate text-[11px] font-semibold text-[#335CFF]">
                {card.organization}
              </p>
            ) : null}
            {f.socialMedia && card.socialLinks.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {card.socialLinks.slice(0, 4).map((s) => (
                  <span
                    key={s.platform}
                    className="rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-[#335CFF] uppercase"
                  >
                    {s.platform.slice(0, 2)}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="min-w-0 flex-1 space-y-1 text-[10px] text-gray-600">
            {f.phoneNumber && card.contact.phone ? (
              <p className="flex items-center gap-1 truncate">
                <Phone className="size-3 shrink-0 text-gray-400" />
                <span className="truncate">
                  {card.contact.countryCode} {card.contact.phone}
                </span>
              </p>
            ) : null}
            {card.contact.email ? (
              <p className="flex items-center gap-1 truncate">
                <Mail className="size-3 shrink-0 text-gray-400" />
                <span className="truncate">{card.contact.email}</span>
              </p>
            ) : null}
            {f.website && (card.contact.website || config.sigLinkUrl) ? (
              <p className="flex items-center gap-1 truncate">
                <Globe className="size-3 shrink-0 text-gray-400" />
                <span className="truncate text-[#335CFF]">
                  {(card.contact.website || config.sigLinkUrl).replace(
                    /^https?:\/\//i,
                    ""
                  )}
                </span>
              </p>
            ) : null}
            {f.location && (card.location || card.contact.address) ? (
              <p className="flex items-center gap-1 truncate">
                <MapPin className="size-3 shrink-0 text-gray-400" />
                <span className="truncate">
                  {card.location || card.contact.address}
                </span>
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-col items-center gap-2">
            {effectiveAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={effectiveAvatar}
                alt={card.name}
                className="size-12 rounded-full border border-gray-200 object-cover"
              />
            ) : (
              <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#335CFF]">
                {bundle.profile.initial}
              </span>
            )}
            {f.includeQrCode ? (
              <QrCodePreviewCanvas
                value={bundle.qrProfileUrl}
                size={48}
                color={config.qrColor}
                style={config.qrStyle}
                logoUrl={config.qrLogoUrl}
              />
            ) : null}
          </div>
        </div>

        {config.sigBannerUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={config.sigBannerUrl}
            alt="Email signature banner"
            className="mt-3 max-h-24 w-full rounded-lg object-cover"
          />
        ) : null}

        {config.sigDisclaimer.trim() ? (
          <p className="mt-3 border-t border-gray-100 pt-2 text-[10px] leading-relaxed text-gray-400">
            {config.sigDisclaimer}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          onClick={() => void handleCopySignature(false)}
          className="h-10 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
        >
          {copiedRich ? (
            <>
              <Check className="size-3.5" />
              <span>Signature Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              <span>Copy Signature</span>
            </>
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => void handleCopySignature(true)}
          className="h-10 gap-1.5 rounded-xl border-gray-200 bg-white text-xs font-semibold text-gray-700"
        >
          {copiedHtml ? (
            <>
              <Check className="size-3.5 text-emerald-600" />
              <span>HTML Copied</span>
            </>
          ) : (
            <>
              <Code2 className="size-3.5" />
              <span>Copy HTML</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );

  return (
    <SharingWorkspaceShell
      activeSection="email-signature"
      profile={bundle.profile}
      config={config}
      publicProfileUrl={bundle.publicProfileUrl}
      qrProfileUrl={bundle.qrProfileUrl}
      sharingTableReady={bundle.sharingTableReady}
      previewSlot={previewSlot}
    >
      <div className="space-y-5">
        {/* Profile Picture Override */}
        <div className="flex flex-wrap items-center gap-4">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleUpload("avatar", e)}
            className="hidden"
            aria-label="Upload email signature avatar"
          />
          {effectiveAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={effectiveAvatar}
              alt={card.name}
              className="size-14 rounded-full border border-gray-200 object-cover"
            />
          ) : (
            <div className="flex size-14 items-center justify-center rounded-full border border-gray-200 bg-gray-100 text-gray-400">
              <User className="size-6" />
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-gray-900">
              Profile Picture
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={uploading !== null}
              onClick={() => avatarInputRef.current?.click()}
              className="h-8 gap-1.5 rounded-lg border-gray-200 px-3 text-xs font-medium text-gray-700"
            >
              {uploading === "avatar" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>Upload</span>
            </Button>
          </div>
        </div>

        {/* Optional Banner Upload */}
        <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-4 text-center">
          <input
            ref={bannerInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleUpload("banner", e)}
            className="hidden"
            aria-label="Upload email signature banner"
          />
          {config.sigBannerUrl ? (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={config.sigBannerUrl}
                alt="Signature banner"
                className="mx-auto max-h-24 rounded-lg object-cover"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, sigBannerUrl: null }))
                }
                className="h-8 gap-1 rounded-lg border-gray-200 bg-white px-2.5 text-xs text-red-600"
              >
                <Trash2 className="size-3.5" />
                <span>Remove Banner</span>
              </Button>
            </div>
          ) : (
            <div className="py-2">
              <ImagePlus className="mx-auto mb-1.5 size-5 text-gray-400" />
              <p className="text-xs font-semibold text-gray-800">Banner</p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Optional promotional banner below your signature.
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={uploading !== null}
                onClick={() => bannerInputRef.current?.click()}
                className="mt-2.5 h-8 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs font-medium text-gray-700"
              >
                {uploading === "banner" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                <span>Upload</span>
              </Button>
            </div>
          )}
        </div>

        {/* Include a Link */}
        <div className="space-y-1.5">
          <Label
            htmlFor="signature-link-input"
            className="text-xs font-semibold text-gray-800"
          >
            Include a Link <span className="text-[#335CFF]">*</span>
          </Label>
          <Input
            id="signature-link-input"
            value={config.sigLinkUrl}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, sigLinkUrl: e.target.value }))
            }
            placeholder={bundle.publicProfileUrl}
            className="h-11 rounded-xl border-gray-200 bg-white text-sm"
          />
        </div>

        {/* Field Toggles */}
        <div className="grid grid-cols-2 gap-3 border-y border-gray-100 py-4">
          {SIG_TOGGLES.map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700"
            >
              <Checkbox
                checked={config.sigFields[item.key]}
                onCheckedChange={() => toggleField(item.key)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {/* Disclaimer */}
        <div className="space-y-1.5">
          <Label
            htmlFor="signature-disclaimer"
            className="text-xs font-semibold text-gray-800"
          >
            Disclaimer
          </Label>
          <Textarea
            id="signature-disclaimer"
            rows={3}
            maxLength={300}
            value={config.sigDisclaimer}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                sigDisclaimer: e.target.value.slice(0, 300),
              }))
            }
            placeholder="Confidentiality or legal disclaimer (optional)"
            className="rounded-xl border-gray-200 bg-white text-sm"
          />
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
              setStatusMessage("Restored saved email signature.");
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
