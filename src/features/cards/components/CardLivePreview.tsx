"use client";

import { useState } from "react";
import {
  Download,
  ExternalLink,
  Globe,
  Lock,
  Mail,
  MapPin,
  Phone,
  Share2,
} from "lucide-react";
import { SUPPORTED_SOCIAL_PLATFORMS } from "@/features/profile/profile.schemas";
import { QrCodePreviewCanvas } from "@/features/sharing/components/QrCodePreviewCanvas";
import {
  generateVCardString,
  type CardPreviewData,
  type VCardThemeId,
} from "../cards.types";

type CardLivePreviewProps = {
  card: CardPreviewData;
  mode?: "sidebar" | "public";
  profileUrl?: string;
  onExchangeContact?: () => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function getSocialMeta(platform: string) {
  return (
    SUPPORTED_SOCIAL_PLATFORMS.find((p) => p.id === platform.toLowerCase()) ?? {
      id: platform,
      label: platform,
      badgeColor: "#335CFF",
      shortLabel: platform.slice(0, 2).toUpperCase(),
    }
  );
}

/**
 * Live digital business card preview matching Avtive.pdf Pages 11, 12, 24, 25, 35, 40, 56–57.
 * Reused identically for live editing and the public `/p/[slug]` digital card.
 */
export function CardLivePreview({
  card,
  mode = "sidebar",
  profileUrl,
  onExchangeContact,
}: CardLivePreviewProps) {
  const [exchangeNotice, setExchangeNotice] = useState(false);
  const subtitle = [card.title, card.organization]
    .filter(Boolean)
    .join(" at ");

  const isTeal = card.vcardTheme === "basic-teal";

  const handleSaveContact = () => {
    const vcf = generateVCardString(card, profileUrl);
    const blob = new Blob([vcf], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${card.usernameSlug || "avtive-contact"}.vcf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExchangeClick = () => {
    if (onExchangeContact) {
      onExchangeContact();
      return;
    }
    setExchangeNotice(true);
    setTimeout(() => setExchangeNotice(false), 3500);
  };

  const allEmails = [
    ...(card.contact.email
      ? [{ id: "primary-email", label: "Primary", value: card.contact.email }]
      : []),
    ...card.contact.additionalEmails,
  ];

  const allPhones = [
    ...(card.contact.phone
      ? [
        {
          id: "primary-phone",
          label: "Primary",
          countryCode: card.contact.countryCode,
          value: card.contact.phone,
        },
      ]
      : []),
    ...card.contact.additionalPhones,
  ];

  return (
    <div
      data-testid="card-live-preview"
      data-theme={card.vcardTheme}
      className={`overflow-hidden rounded-[26px] border border-gray-200 bg-white shadow-sm ${mode === "public" ? "mx-auto w-full max-w-[420px] shadow-lg" : "w-full"
        }`}
    >
      {/* Header & Hero Block */}
      {isTeal ? (
        <div className="bg-[#72C8B3] px-4 pt-10 pb-5">
          <div className="relative rounded-2xl bg-white px-4 pt-12 pb-5 text-center shadow-xs">
            <div className="absolute -top-10 left-1/2 -translate-x-1/2">
              {card.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={card.avatarUrl}
                  alt={card.name}
                  className="size-20 rounded-full border-4 border-white object-cover shadow-sm"
                />
              ) : (
                <div className="flex size-20 items-center justify-center rounded-full border-4 border-white bg-[#EEF2FF] text-xl font-bold text-[#335CFF] shadow-sm">
                  {getInitials(card.name)}
                </div>
              )}
            </div>

            <h3 className="text-lg font-bold tracking-tight text-gray-900">
              {card.name || "Your Name"}
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              {subtitle || "Add your title and organization"}
            </p>
            {card.location ? (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-gray-400">
                <MapPin className="size-3" />
                <span>{card.location}</span>
              </p>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleSaveContact}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-[#1B7B65] shadow-2xs transition-colors hover:bg-emerald-50"
            >
              <Download className="size-3.5" />
              <span>Save Contact</span>
            </button>
            <button
              type="button"
              onClick={handleExchangeClick}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white/90 px-3 text-xs font-semibold text-gray-800 shadow-2xs transition-colors hover:bg-white"
            >
              <Share2 className="size-3.5" />
              <span>Exchange Contact</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#0E121B]">
          {/* Cover Banner */}
          <div className="relative h-32 w-full overflow-hidden bg-linear-to-br from-slate-800 via-slate-900 to-black">
            {card.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={card.coverUrl}
                alt="Cover backdrop"
                className="h-full w-full object-cover opacity-85"
              />
            ) : (
              <div className="h-full w-full bg-[radial-gradient(circle_at_top_right,#335CFF33,transparent_60%)]" />
            )}
          </div>

          {/* Floating Split Identity Card (Page 56) */}
          <div className="relative -mt-12 px-3.5 pb-3.5">
            <div className="grid grid-cols-12 items-stretch gap-3 rounded-2xl bg-white p-3.5 shadow-md">
              <div className="col-span-7 flex flex-col justify-between gap-2">
                <div>
                  <h3 className="text-base leading-tight font-bold text-gray-900">
                    {card.name || "Your Name"}
                  </h3>
                  <p className="mt-1 text-[11px] leading-snug text-gray-500">
                    {subtitle || "Add your title"}
                  </p>
                  {card.location ? (
                    <p className="mt-1 text-[10px] text-gray-400">
                      {card.location}
                    </p>
                  ) : null}
                </div>

                {card.organization ? (
                  <div className="flex items-center gap-1.5 pt-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/brand/diamond.svg"
                      alt="Avtive"
                      className="h-3 w-auto"
                    />
                    <span className="truncate text-[10px] font-medium text-gray-600">
                      {card.organization}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="col-span-5">
                {card.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.avatarUrl}
                    alt={card.name}
                    className="aspect-square w-full rounded-xl border border-gray-100 object-cover"
                  />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-linear-to-br from-blue-50 to-indigo-100 text-2xl font-bold text-[#335CFF]">
                    {getInitials(card.name)}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSaveContact}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-semibold text-gray-900 transition-colors hover:bg-gray-100"
              >
                <Download className="size-3.5" />
                <span>Save Contact</span>
              </button>
              <button
                type="button"
                onClick={handleExchangeClick}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white/90 px-2.5 text-xs font-semibold text-gray-900 transition-colors hover:bg-white"
              >
                <Share2 className="size-3.5" />
                <span>Exchange Contact</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Card Body Sections */}
      <div className="space-y-4 bg-white p-4 text-left">
        {exchangeNotice ? (
          <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-[11px] text-blue-800">
            Visitor contact exchange form unlocks in the Lead Capture milestone.
          </div>
        ) : null}

        {/* About */}
        {card.about ? (
          <section className="space-y-1">
            <h4 className="text-xs font-semibold text-gray-900">About</h4>
            <p className="text-xs leading-relaxed text-gray-600">{card.about}</p>
          </section>
        ) : null}

        {/* Social Links (+ Inline QR Code for Teal Modern per PDF Page 57) */}
        {card.socialLinks.length > 0 || (isTeal && profileUrl) ? (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-gray-900">Social</h4>
              {isTeal && card.socialLinks.length > 0 ? (
                <span className="text-[11px] font-semibold text-[#1B7B65]">
                  {String(card.socialLinks.length).padStart(2, "0")} Active Links
                </span>
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {card.socialLinks.map((link) => {
                  const meta = getSocialMeta(link.platform);
                  return (
                    <a
                      key={link.platform}
                      href={link.username}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={meta.label}
                      className="inline-flex size-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-[11px] font-bold shadow-2xs transition-transform hover:-translate-y-0.5"
                      style={{ color: meta.badgeColor }}
                    >
                      {meta.shortLabel}
                    </a>
                  );
                })}
              </div>
              {isTeal && profileUrl ? (
                <div className="shrink-0 rounded-xl border border-gray-100 bg-white p-1.5 shadow-2xs">
                  <QrCodePreviewCanvas
                    value={`${profileUrl}?src=qr`}
                    size={72}
                    color="#111827"
                    style="square"
                  />
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Portfolio Links */}
        {card.expertise.portfolioLinks.length > 0 ? (
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold text-gray-900">Portfolio</h4>
            <div className="space-y-1.5">
              {card.expertise.portfolioLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.username}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-[#F9FAFB] px-2.5 py-2 text-xs text-gray-700 hover:border-blue-200 hover:text-[#335CFF]"
                >
                  <span className="truncate font-medium">{item.username}</span>
                  <ExternalLink className="size-3 shrink-0 text-gray-400" />
                </a>
              ))}
            </div>
          </section>
        ) : null}

        {/* Services */}
        {card.expertise.services.length > 0 ? (
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold text-gray-900">Services</h4>
            <div className="space-y-1.5 rounded-xl bg-[#F9FAFB] p-2">
              {card.expertise.services.map((service) => (
                <div
                  key={service}
                  className="rounded-lg bg-white px-3 py-2 text-center text-xs font-medium text-gray-700 shadow-2xs"
                >
                  {service}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Skills */}
        {card.expertise.skills.length > 0 ? (
          <section className="space-y-1.5">
            <h4 className="text-xs font-semibold text-gray-900">Skills</h4>
            <div className="flex flex-wrap gap-1.5">
              {card.expertise.skills.map((skill) => (
                <span
                  key={skill.id}
                  className="rounded-md border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700"
                >
                  {skill.name}
                </span>
              ))}
            </div>
          </section>
        ) : null}

        {/* Contact Info */}
        {allEmails.length > 0 ||
          allPhones.length > 0 ||
          card.contact.address ||
          card.contact.website ? (
          <section className="space-y-2 border-t border-gray-100 pt-3">
            <h4 className="text-xs font-semibold text-gray-900">
              Contact Info
            </h4>
            <div className="space-y-1.5 text-xs text-gray-600">
              {allEmails.map((item) => (
                <a
                  key={item.id}
                  href={`mailto:${item.value}`}
                  className="flex items-center gap-2 hover:text-[#335CFF]"
                >
                  <Mail className="size-3.5 shrink-0 text-gray-400" />
                  <span className="truncate">{item.value}</span>
                </a>
              ))}
              {allPhones.map((item) => (
                <a
                  key={item.id}
                  href={`tel:${item.countryCode}${item.value.replace(/\s+/g, "")}`}
                  className="flex items-center gap-2 hover:text-[#335CFF]"
                >
                  <Phone className="size-3.5 shrink-0 text-gray-400" />
                  <span className="truncate">
                    {item.countryCode} {item.value}
                  </span>
                </a>
              ))}
              {card.contact.website ? (
                <a
                  href={card.contact.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-[#335CFF]"
                >
                  <Globe className="size-3.5 shrink-0 text-gray-400" />
                  <span className="truncate">{card.contact.website}</span>
                </a>
              ) : null}
              {card.contact.address ? (
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                  <span>{card.contact.address}</span>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {!card.about &&
          card.socialLinks.length === 0 &&
          card.expertise.skills.length === 0 &&
          allEmails.length === 0 ? (
          <p className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-4 text-center text-xs text-gray-500">
            Add your bio, contact info, social links, or skills to see them
            appear live here.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Compact preview thumbnail for the 2x2 V-Card template picker (PDF Page 24).
 */
export function CardThemeMiniThumbnail({
  themeId,
  name,
  title,
  locked,
  selected,
}: {
  themeId: VCardThemeId;
  name: string;
  title: string;
  locked: boolean;
  selected: boolean;
}) {
  const headerClass =
    themeId === "basic-classic"
      ? "bg-slate-900"
      : themeId === "basic-teal"
        ? "bg-[#72C8B3]"
        : themeId === "standard-skyline"
          ? "bg-linear-to-b from-slate-300 to-sky-100"
          : "bg-[#C99A4E]";

  return (
    <div
      className={`relative overflow-hidden rounded-xl border bg-white transition-all ${selected
        ? "border-[#335CFF] ring-2 ring-[#335CFF]/20"
        : "border-gray-200"
        } ${locked ? "opacity-75" : ""}`}
    >
      <div className={`h-14 w-full ${headerClass}`} />
      <div className="p-3">
        <div className="-mt-7 mb-2 flex items-center justify-between">
          <div className="flex size-10 items-center justify-center rounded-full border-2 border-white bg-blue-50 text-xs font-bold text-[#335CFF] shadow-xs">
            {getInitials(name)}
          </div>
          {locked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-900/85 px-2 py-0.5 text-[10px] font-semibold text-white">
              <Lock className="size-2.5" />
              <span>Locked</span>
            </span>
          ) : null}
        </div>
        <p className="truncate text-xs font-semibold text-gray-900">
          {name || "Your Name"}
        </p>
        <p className="truncate text-[10px] text-gray-500">
          {title || "Digital Business Card"}
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <div className="h-5 rounded bg-gray-100" />
          <div className="h-5 rounded bg-gray-100" />
        </div>
      </div>
    </div>
  );
}
