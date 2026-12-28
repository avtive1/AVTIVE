"use client";

import { useMemo, useState } from "react";
import { Download, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActionFeedback } from "@/hooks/useActionFeedback";
import { exportEventBadgePng } from "../canvas-exporters";
import { saveSharingConfigAction } from "../sharing.actions";
import type {
  BadgeFieldToggles,
  BadgeType,
  SharingConfig,
  SharingWorkspaceBundle,
} from "../sharing.types";
import { QrCodePreviewCanvas } from "./QrCodePreviewCanvas";
import { SharingWorkspaceShell } from "./SharingWorkspaceShell";

const BADGE_TYPES: { id: BadgeType; label: string }[] = [
  { id: "badge", label: "Badge" },
  { id: "name_tag", label: "Name Tag" },
  { id: "square", label: "Square" },
];

const BADGE_TOGGLES: { key: keyof BadgeFieldToggles; label: string }[] = [
  { key: "profilePhoto", label: "Profile Photo" },
  { key: "location", label: "Location" },
  { key: "name", label: "Name" },
  { key: "qrCodeLogo", label: "QR Code Logo" },
  { key: "jobTitle", label: "Job Title" },
  { key: "qrCode", label: "QR Code" },
  { key: "company", label: "Company" },
  { key: "socialMedia", label: "Social media" },
  { key: "callToAction", label: "Call to Action" },
];

type EventBadgeSectionProps = {
  bundle: SharingWorkspaceBundle;
};

/**
 * Create Event Badge studio matching Avtive.pdf Pages 27 (Badge), 29 (Name Tag), and 43 (Square).
 */
export function EventBadgeSection({ bundle }: EventBadgeSectionProps) {
  const [savedConfig, setSavedConfig] = useState<SharingConfig>(bundle.config);
  const [config, setConfig] = useState<SharingConfig>(bundle.config);
  const configSignature = useMemo(
    () =>
      JSON.stringify({
        badgeType: config.badgeType,
        badgeFields: config.badgeFields,
        badgeCta: config.badgeCta,
      }),
    [config.badgeType, config.badgeFields, config.badgeCta]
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
  const f = config.badgeFields;

  const toggleField = (key: keyof BadgeFieldToggles) => {
    setConfig((prev) => ({
      ...prev,
      badgeFields: {
        ...prev.badgeFields,
        [key]: !prev.badgeFields[key],
      },
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    saveFeedback.start();
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await saveSharingConfigAction({
        badgeType: config.badgeType,
        badgeFields: config.badgeFields,
        badgeCta: config.badgeCta,
      });
      if (!res.ok) {
        setErrorMessage(res.formError);
        saveFeedback.fail();
        return;
      }
      setSavedConfig(config);
      saveFeedback.succeed(configSignature);
      setStatusMessage("Event badge preferences saved.");
    } catch {
      setErrorMessage("Network error while saving badge preferences.");
      saveFeedback.fail();
    }
  };

  const handleDownload = async () => {
    setErrorMessage("");
    setDownloading(true);
    try {
      await exportEventBadgePng(card, config, bundle.qrProfileUrl);
    } catch {
      setErrorMessage(
        "Unable to export event badge PNG. Check image permissions or try again."
      );
    } finally {
      setDownloading(false);
    }
  };

  const previewSlot = (
    <div className="space-y-3">
      {config.badgeType === "badge" ? (
        <div
          data-testid="event-badge-preview"
          data-badge-type="badge"
          className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
        >
          <div className="flex flex-col items-center bg-linear-to-br from-[#5B21B6] via-[#86198F] to-[#1E1B4B] px-5 py-6 text-center">
            {f.qrCode ? (
              <div className="rounded-xl bg-white p-2.5 shadow-md">
                <QrCodePreviewCanvas
                  value={bundle.qrProfileUrl}
                  size={170}
                  color={config.qrColor}
                  style={config.qrStyle}
                  logoUrl={f.qrCodeLogo ? config.qrLogoUrl : null}
                  showDefaultLogo={f.qrCodeLogo}
                />
              </div>
            ) : null}
            {f.callToAction && config.badgeCta ? (
              <p className="mt-3 text-xs font-medium text-white">
                {config.badgeCta}
              </p>
            ) : null}
          </div>

          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                {f.name ? (
                  <p className="truncate text-sm font-bold text-gray-900">
                    {card.name}
                  </p>
                ) : null}
                {(f.jobTitle && card.title) || (f.company && card.organization) ? (
                  <p className="truncate text-xs text-gray-500">
                    {f.jobTitle ? card.title : ""}{" "}
                    {f.company && card.organization ? (
                      <span className="font-medium text-[#335CFF]">
                        {card.organization}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>

              {f.profilePhoto ? (
                card.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.avatarUrl}
                    alt={card.name}
                    className="size-11 shrink-0 rounded-full border border-gray-200 object-cover"
                  />
                ) : (
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#335CFF]">
                    {bundle.profile.initial}
                  </span>
                )
              ) : null}
            </div>

            <div className="flex items-end justify-between gap-2 border-t border-gray-100 pt-2.5 text-[11px] text-gray-600">
              <div className="min-w-0 space-y-1">
                {card.contact.email ? (
                  <p className="flex items-center gap-1.5 truncate">
                    <Mail className="size-3 text-gray-400" />
                    <span className="truncate">{card.contact.email}</span>
                  </p>
                ) : null}
                {card.contact.phone ? (
                  <p className="flex items-center gap-1.5 truncate">
                    <Phone className="size-3 text-gray-400" />
                    <span>
                      {card.contact.countryCode} {card.contact.phone}
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="shrink-0 text-right">
                {f.location && card.location ? (
                  <p className="text-[10px] text-gray-400">{card.location}</p>
                ) : null}
                {f.socialMedia && card.socialLinks.length > 0 ? (
                  <p className="mt-1 text-[10px] font-semibold text-[#335CFF]">
                    {card.socialLinks.length} social links
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          data-testid="event-badge-preview"
          data-badge-type={config.badgeType}
          className={`rounded-2xl border border-gray-200 bg-white p-4 shadow-sm ${
            config.badgeType === "square" ? "aspect-square flex flex-col justify-between" : ""
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              {f.profilePhoto ? (
                card.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.avatarUrl}
                    alt={card.name}
                    className="size-14 rounded-full border border-gray-200 object-cover"
                  />
                ) : (
                  <span className="flex size-14 items-center justify-center rounded-full bg-blue-50 text-base font-bold text-[#335CFF]">
                    {bundle.profile.initial}
                  </span>
                )
              ) : null}

              <div>
                {f.name ? (
                  <p className="text-sm font-bold text-gray-900">{card.name}</p>
                ) : null}
                {(f.jobTitle && card.title) || (f.company && card.organization) ? (
                  <p className="text-xs text-gray-500">
                    {f.jobTitle ? card.title : ""}{" "}
                    {f.company && card.organization ? (
                      <span className="font-medium text-[#335CFF]">
                        {card.organization}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
            </div>

            {f.qrCode ? (
              <div className="shrink-0 text-center">
                <QrCodePreviewCanvas
                  value={bundle.qrProfileUrl}
                  size={104}
                  color={config.qrColor}
                  style={config.qrStyle}
                  logoUrl={f.qrCodeLogo ? config.qrLogoUrl : null}
                  showDefaultLogo={f.qrCodeLogo}
                />
                {f.callToAction && config.badgeCta ? (
                  <p className="mt-1 text-[10px] font-semibold text-gray-700">
                    {config.badgeCta}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-4 space-y-1 border-t border-gray-100 pt-3 text-[11px] text-gray-600">
            {card.contact.email ? (
              <p className="flex items-center gap-1.5 truncate">
                <Mail className="size-3 text-gray-400" />
                <span>{card.contact.email}</span>
              </p>
            ) : null}
            {card.contact.phone ? (
              <p className="flex items-center gap-1.5 truncate">
                <Phone className="size-3 text-gray-400" />
                <span>
                  {card.contact.countryCode} {card.contact.phone}
                </span>
              </p>
            ) : null}
            {f.location && card.location ? (
              <p className="pt-1 text-[10px] text-gray-400">{card.location}</p>
            ) : null}
            {f.socialMedia && card.socialLinks.length > 0 ? (
              <p className="pt-1 text-[10px] font-semibold text-[#335CFF]">
                {card.socialLinks
                  .slice(0, 4)
                  .map((s) => s.platform.toUpperCase())
                  .join(" · ")}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <SharingWorkspaceShell
      activeSection="badge"
      profile={bundle.profile}
      config={config}
      publicProfileUrl={bundle.publicProfileUrl}
      qrProfileUrl={bundle.qrProfileUrl}
      sharingTableReady={bundle.sharingTableReady}
      previewSlot={previewSlot}
    >
      <div className="space-y-5">
        {/* Badge Type Radio Cards (Pages 27, 29, 43) */}
        <div className="space-y-2.5">
          {BADGE_TYPES.map((option) => {
            const selected = config.badgeType === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  setConfig((prev) => ({ ...prev, badgeType: option.id }))
                }
                className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                  selected
                    ? "border-[#335CFF] bg-blue-50/20 text-gray-900 ring-1 ring-[#335CFF]"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                }`}
              >
                <span>{option.label}</span>
                <span
                  className={`flex size-4 items-center justify-center rounded-full border-2 ${
                    selected
                      ? "border-[#335CFF] bg-[#335CFF]"
                      : "border-gray-300 bg-white"
                  }`}
                >
                  {selected ? (
                    <span className="size-1.5 rounded-full bg-white" />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {/* Field Visibility Checkboxes */}
        <div className="grid grid-cols-2 gap-3 border-y border-gray-100 py-4">
          {BADGE_TOGGLES.map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700"
            >
              <Checkbox
                checked={config.badgeFields[item.key]}
                onCheckedChange={() => toggleField(item.key)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {/* Call to Action Text */}
        <div className="space-y-1.5">
          <Label
            htmlFor="badge-cta-input"
            className="text-xs font-semibold text-gray-800"
          >
            Call to action text <span className="text-[#335CFF]">*</span>
          </Label>
          <Input
            id="badge-cta-input"
            value={config.badgeCta}
            maxLength={60}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, badgeCta: e.target.value }))
            }
            placeholder="Scan to connect"
            className="h-11 rounded-xl border-gray-200 bg-white text-sm"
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

        <div className="grid grid-cols-3 gap-2.5 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              saveFeedback.reset();
              setConfig(savedConfig);
              setErrorMessage("");
              setStatusMessage("Restored saved badge layout.");
            }}
            className="h-11 rounded-xl border-gray-200 bg-white text-xs font-medium text-gray-700"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-11 rounded-xl border-blue-200 bg-blue-50/50 text-xs font-semibold text-[#335CFF] hover:bg-blue-100/60"
          >
            {saveFeedback.getLabel({
              idle: "Save",
              pending: "Saving...",
              saved: "Saved ✓",
              error: "Try Again",
            })}
          </Button>
          <Button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="h-11 gap-1.5 rounded-xl bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0]"
          >
            <Download className="size-3.5" />
            <span>{downloading ? "Export..." : "Download"}</span>
          </Button>
        </div>
      </div>
    </SharingWorkspaceShell>
  );
}
