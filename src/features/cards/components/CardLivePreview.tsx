"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Download,
  ExternalLink,
  Flag,
  Globe,
  Lock,
  Mail,
  MapPin,
  Maximize2,
  Phone,
  Share2,
  Star,
  X,
} from "lucide-react";
import { formatCityCountry } from "@/lib/location/location-utils";
import { useModalFocusTrap } from "@/lib/accessibility/use-modal-focus";
import {
  normalizeHttpUrl,
  normalizePortfolioUrl,
  normalizeSocialUrl,
  SUPPORTED_SOCIAL_PLATFORMS,
} from "@/features/profile/profile.schemas";
import {
  normalizeCardVisibilityConfig,
  type CardSectionKey,
} from "@/features/profile/visibility";
import { QrCodePreviewCanvas } from "@/features/sharing/components/QrCodePreviewCanvas";
import { appendQrSourceParam } from "@/lib/public-origin";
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

function toSafeExternalHref(
  rawValue: string,
  options?: { socialPlatform?: string; portfolioPlatform?: string }
): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  if (options?.socialPlatform) {
    const res = normalizeSocialUrl(options.socialPlatform, trimmed);
    return res.ok ? res.url : null;
  }
  if (options?.portfolioPlatform) {
    return normalizePortfolioUrl(options.portfolioPlatform, trimmed);
  }
  const normalized = normalizeHttpUrl(trimmed);
  return normalized || null;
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
  const [enlargedOpen, setEnlargedOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("impersonation");
  const [reportDetails, setReportDetails] = useState("");
  const [reportEmail, setReportEmail] = useState("");
  const [reportStatus, setReportStatus] = useState<{
    kind: "idle" | "submitting" | "sent" | "error";
    message?: string;
  }>({ kind: "idle" });
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enlargedDialogRef = useRef<HTMLDivElement | null>(null);
  const reportDialogRef = useRef<HTMLDivElement | null>(null);
  const closeEnlarged = useCallback(() => setEnlargedOpen(false), []);
  const closeReport = useCallback(() => setReportOpen(false), []);

  useModalFocusTrap(enlargedOpen, enlargedDialogRef, closeEnlarged);
  useModalFocusTrap(reportOpen && mode === "public", reportDialogRef, closeReport);

  const visibility = normalizeCardVisibilityConfig(card.visibilityConfig);
  const visibleTitle = visibility.fields.title ? card.title : "";
  const visibleOrganization = visibility.fields.organization
    ? card.organization
    : "";
  const resolvedLocation = formatCityCountry(
    card.city,
    card.country,
    card.location
  );
  const visibleLocation = visibility.fields.location ? resolvedLocation : "";

  const subtitle = [visibleTitle, visibleOrganization]
    .filter(Boolean)
    .join(" at ");

  const isTeal = card.vcardTheme === "basic-teal";
  const isSkyline = card.vcardTheme === "standard-skyline";
  const isGold = card.vcardTheme === "premium-gold";
  const showExchangeButton = mode === "sidebar" || Boolean(onExchangeContact);
  const publishedRecommendations = card.recommendations ?? [];

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!enlargedOpen && !reportOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEnlargedOpen(false);
        setReportOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enlargedOpen, reportOpen]);

  const handleSaveContact = () => {
    const filteredCard: CardPreviewData = {
      ...card,
      title: visibility.fields.title ? card.title : "",
      organization: visibility.fields.organization ? card.organization : "",
      city: visibility.fields.location ? card.city : "",
      country: visibility.fields.location ? card.country : "",
      location: visibility.fields.location ? resolvedLocation : "",
      about: visibility.sections.about ? card.about : "",
      contact: {
        ...card.contact,
        email: visibility.fields.email ? card.contact.email : "",
        additionalEmails: visibility.fields.email
          ? card.contact.additionalEmails
          : [],
        phone: visibility.fields.phone ? card.contact.phone : "",
        additionalPhones: visibility.fields.phone
          ? card.contact.additionalPhones
          : [],
        website: visibility.fields.website ? card.contact.website : "",
        address: visibility.fields.address ? card.contact.address : "",
      },
      socialLinks: visibility.sections.social ? card.socialLinks : [],
      expertise: {
        services: visibility.sections.services ? card.expertise.services : [],
        skills: visibility.sections.skills ? card.expertise.skills : [],
        portfolioLinks: visibility.sections.portfolio
          ? card.expertise.portfolioLinks
          : [],
        coverLetter: visibility.sections.coverLetter
          ? card.expertise.coverLetter
          : "",
      },
    };
    const vcf = generateVCardString(filteredCard, profileUrl);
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
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      setExchangeNotice(false);
      noticeTimerRef.current = null;
    }, 3500);
  };

  const allEmails = visibility.fields.email
    ? [
        ...(card.contact.email
          ? [{ id: "primary-email", label: "Primary", value: card.contact.email }]
          : []),
        ...card.contact.additionalEmails,
      ]
    : [];

  const allPhones = visibility.fields.phone
    ? [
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
      ]
    : [];

  const visibleWebsite = visibility.fields.website ? card.contact.website : "";
  const visibleAddress = visibility.fields.address ? card.contact.address : "";

  const handleSubmitReport = async () => {
    setReportStatus({ kind: "submitting" });
    try {
      const res = await fetch("/api/public/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: card.usernameSlug,
          reason: reportReason,
          details: reportDetails.trim(),
          reporterEmail: reportEmail.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setReportStatus({
          kind: "error",
          message: data.error || "Unable to submit report right now.",
        });
        return;
      }
      setReportStatus({
        kind: "sent",
        message: "Thank you. Your report has been queued for platform moderation.",
      });
      setReportDetails("");
    } catch {
      setReportStatus({
        kind: "error",
        message: "Network error while sending report.",
      });
    }
  };

  const renderSection = (sectionKey: CardSectionKey) => {
    if (!visibility.sections[sectionKey]) return null;

    switch (sectionKey) {
      case "about":
        return card.about ? (
          <section
            key="about"
            className={
              isTeal || isSkyline
                ? "space-y-1.5 rounded-2xl border border-gray-100 bg-white p-4 shadow-2xs"
                : "space-y-1.5"
            }
          >
            <h4 className="text-sm font-semibold text-gray-900">About</h4>
            <p className="text-[13px] leading-relaxed break-words text-gray-600">
              {card.about}
            </p>
          </section>
        ) : null;

      case "coverLetter":
        return card.expertise.coverLetter ? (
          <section key="coverLetter" className="space-y-1">
            <h4 className="text-xs font-semibold text-gray-900">Cover Letter</h4>
            <p className="text-xs leading-relaxed break-words text-gray-600">
              {card.expertise.coverLetter}
            </p>
          </section>
        ) : null;

      case "social":
        return card.socialLinks.length > 0 || (isTeal && profileUrl) ? (
          <section key="social" className="space-y-2.5">
            <h4 className="text-sm font-semibold text-gray-900">Social</h4>
            {isTeal ? (
              <div className="grid grid-cols-12 items-stretch gap-2.5">
                <div className="col-span-8 flex min-w-0 flex-col justify-between rounded-2xl border border-gray-100 bg-white p-3.5 shadow-2xs">
                  <div className="flex flex-wrap -space-x-1.5">
                    {card.socialLinks.map((link) => {
                      const meta = getSocialMeta(link.platform);
                      const safeHref = toSafeExternalHref(link.username, {
                        socialPlatform: link.platform,
                      });
                      const circleClass =
                        "inline-flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-white bg-white text-[10px] font-bold shadow-xs ring-1 ring-gray-100 transition-transform hover:z-10 hover:-translate-y-0.5";
                      if (!safeHref) {
                        return (
                          <span
                            key={link.platform}
                            title={meta.label}
                            className={circleClass}
                            style={{ color: meta.badgeColor }}
                          >
                            {meta.shortLabel}
                          </span>
                        );
                      }
                      return (
                        <a
                          key={link.platform}
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={meta.label}
                          className={circleClass}
                          style={{ color: meta.badgeColor }}
                        >
                          {meta.shortLabel}
                        </a>
                      );
                    })}
                  </div>
                  <div className="mt-3">
                    <p className="text-[26px] leading-none font-light text-[#76C8B3]">
                      {String(card.socialLinks.length).padStart(2, "0")}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-gray-500">
                      Active Social Links
                    </p>
                  </div>
                </div>
                {profileUrl ? (
                  <div className="col-span-4 flex items-center justify-center rounded-2xl border border-gray-100 bg-white p-2 shadow-2xs">
                    <QrCodePreviewCanvas
                      value={appendQrSourceParam(profileUrl)}
                      size={84}
                      color="#111827"
                      style="square"
                    />
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {card.socialLinks.map((link) => {
                  const meta = getSocialMeta(link.platform);
                  const safeHref = toSafeExternalHref(link.username, {
                    socialPlatform: link.platform,
                  });
                  const shapeClass = isSkyline ? "rounded-full" : "rounded-xl";
                  if (!safeHref) {
                    return (
                      <span
                        key={link.platform}
                        title={meta.label}
                        className={`inline-flex size-11 items-center justify-center ${shapeClass} border border-gray-200 bg-gray-50 text-[11px] font-bold opacity-70`}
                        style={{ color: meta.badgeColor }}
                      >
                        {meta.shortLabel}
                      </span>
                    );
                  }
                  return (
                    <a
                      key={link.platform}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={meta.label}
                      className={`inline-flex size-11 items-center justify-center ${shapeClass} border border-gray-200 bg-white text-[11px] font-bold shadow-2xs transition-transform hover:-translate-y-0.5`}
                      style={{ color: meta.badgeColor }}
                    >
                      {meta.shortLabel}
                    </a>
                  );
                })}
              </div>
            )}
          </section>
        ) : null;

      case "portfolio":
        return card.expertise.portfolioLinks.length > 0 ? (
          <section key="portfolio" className="space-y-1.5">
            <h4 className="text-xs font-semibold text-gray-900">Portfolio</h4>
            <div className="space-y-1.5">
              {card.expertise.portfolioLinks.map((item) => {
                const safeHref = toSafeExternalHref(item.username, {
                  portfolioPlatform: item.platform,
                });
                if (!safeHref) {
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-[#F9FAFB] px-2.5 py-2 text-xs text-gray-500"
                    >
                      <span className="truncate font-medium">
                        {item.username}
                      </span>
                    </div>
                  );
                }
                return (
                  <a
                    key={item.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-[#F9FAFB] px-2.5 py-2 text-xs text-gray-700 hover:border-blue-200 hover:text-[#335CFF]"
                  >
                    <span className="truncate font-medium">
                      {item.username}
                    </span>
                    <ExternalLink className="size-3 shrink-0 text-gray-400" />
                  </a>
                );
              })}
            </div>
          </section>
        ) : null;

      case "services":
        return card.expertise.services.length > 0 ? (
          <section key="services" className="space-y-2">
            <h4 className="text-sm font-semibold text-gray-900">Services</h4>
            {isSkyline ? (
              <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-[#F3F4F6] p-3 min-[360px]:grid-cols-3">
                {card.expertise.services.map((service, index) => (
                  <div
                    key={service}
                    className="flex min-w-0 flex-col justify-between rounded-xl bg-white p-3 shadow-2xs"
                  >
                    <span className="inline-flex size-7 items-center justify-center rounded-full bg-gray-900 text-[10px] font-bold text-white">
                      {service.charAt(0).toUpperCase()}
                    </span>
                    <div className="mt-3 border-t border-gray-100 pt-1.5">
                      <span className="block text-[10px] font-medium text-gray-400">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-gray-800">
                        {service}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : isTeal ? (
              <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-[#F3F4F6] p-3 min-[360px]:grid-cols-3">
                {card.expertise.services.map((service) => (
                  <div
                    key={service}
                    className="flex min-w-0 flex-col items-center justify-center gap-2 rounded-xl bg-white px-2.5 py-4 text-center shadow-2xs"
                  >
                    <span className="inline-flex size-9 items-center justify-center rounded-full bg-[#E6F4F0] text-xs font-bold text-[#2B8A75]">
                      {service.charAt(0).toUpperCase()}
                    </span>
                    <span className="w-full truncate text-[11px] font-medium text-gray-700">
                      {service}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5 rounded-2xl bg-[#F3F4F6] p-3">
                {card.expertise.services.map((service) => (
                  <div
                    key={service}
                    className="rounded-[10px] bg-white px-4 py-3 text-center text-[13px] font-medium text-gray-800 shadow-2xs"
                  >
                    {service}
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null;

      case "skills":
        return card.expertise.skills.length > 0 ? (
          <section key="skills" className="space-y-2">
            <h4 className="text-sm font-semibold text-gray-900">Skills</h4>
            <div className="flex flex-wrap gap-2">
              {card.expertise.skills.map((skill) => (
                <span
                  key={skill.id}
                  className={`${
                    isTeal || isSkyline ? "rounded-full" : "rounded-lg"
                  } border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-700`}
                >
                  {skill.name}
                </span>
              ))}
            </div>
          </section>
        ) : null;

      case "recommendations":
        return publishedRecommendations.length > 0 ? (
          <section key="recommendations" className="space-y-2 border-t border-gray-100 pt-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-gray-900">
                Recommendations
              </h4>
              <span className="text-[11px] text-gray-400">
                {publishedRecommendations.length}
              </span>
            </div>
            <div className="space-y-2">
              {publishedRecommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-gray-100 bg-[#F9FAFB] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-gray-900">
                        {rec.recommenderName}
                      </p>
                      {(rec.recommenderPosition || rec.recommenderCompany) ? (
                        <p className="truncate text-[10px] text-gray-500">
                          {[rec.recommenderPosition, rec.recommenderCompany]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                    <div
                      className="flex shrink-0 items-center gap-0.5 text-amber-400"
                      aria-label={`${rec.rating} out of 5 stars`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`size-3 ${idx < rec.rating ? "fill-amber-400 text-amber-400" : "text-gray-200"}`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed break-words text-gray-600">
                    &ldquo;{rec.content}&rdquo;
                  </p>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case "contact":
        return allEmails.length > 0 ||
          allPhones.length > 0 ||
          visibleAddress ||
          visibleWebsite ? (
          <section key="contact" className="space-y-2.5 border-t border-gray-100 pt-4">
            <h4 className="text-sm font-semibold text-gray-900">Contact Info</h4>
            <div className="space-y-2 text-[13px] text-gray-600">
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
              {visibleWebsite
                ? (() => {
                    const safeWebsiteHref = toSafeExternalHref(visibleWebsite);
                    if (!safeWebsiteHref) {
                      return (
                        <div className="flex items-center gap-2 text-gray-500">
                          <Globe className="size-3.5 shrink-0 text-gray-400" />
                          <span className="truncate">{visibleWebsite}</span>
                        </div>
                      );
                    }
                    return (
                      <a
                        href={safeWebsiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 hover:text-[#335CFF]"
                      >
                        <Globe className="size-3.5 shrink-0 text-gray-400" />
                        <span className="truncate">{visibleWebsite}</span>
                      </a>
                    );
                  })()
                : null}
              {visibleAddress ? (
                <div className="flex min-w-0 items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-gray-400" />
                  <span className="break-words">{visibleAddress}</span>
                </div>
              ) : null}
            </div>
          </section>
        ) : null;
    }
  };

  const renderedSections = visibility.sectionOrder
    .map((key) => renderSection(key))
    .filter(Boolean);

  return (
    <div
      data-testid="card-live-preview"
      data-theme={card.vcardTheme}
      className={`overflow-hidden rounded-[24px] border border-gray-200 bg-white shadow-sm ${
        mode === "public" ? "mx-auto w-full max-w-[402px] shadow-lg" : "w-full"
      }`}
    >
      {/* Header & Hero Block — matched to Avtive.pdf Pages 56 (402×1569), 57 (402×1450), 58 (402×1569), 61 (315×1531) */}
      {isTeal ? (
        <div className="bg-[#FAFAFA]">
          <div className="bg-linear-to-b from-[#76C8B3] from-65% to-transparent px-3.5 pt-14 pb-2">
            <div className="rounded-[22px] border border-gray-100 bg-white px-5 pt-7 pb-6 text-center shadow-sm">
              <div className="mx-auto mb-4 w-fit">
                {card.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.avatarUrl}
                    alt={card.name}
                    className="size-[104px] rounded-full object-cover shadow-xs"
                  />
                ) : (
                  <div className="flex size-[104px] items-center justify-center rounded-full bg-[#EEF2FF] text-2xl font-bold text-[#335CFF] shadow-xs">
                    {getInitials(card.name)}
                  </div>
                )}
              </div>

              <h3 className="inline-flex flex-wrap items-center justify-center gap-1.5 text-[22px] leading-tight font-bold tracking-tight break-words text-gray-900">
                <span>{card.name || "Your Name"}</span>
                {card.isVerified ? (
                  <span
                    title="Verified Avtive Profile"
                    className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#335CFF]"
                  >
                    <BadgeCheck className="size-3.5 text-[#335CFF]" />
                    <span>Verified</span>
                  </span>
                ) : null}
              </h3>
              <p className="mt-1 text-[13px] break-words text-gray-500">
                {subtitle || "Add your title and organization"}
              </p>
              {visibleLocation ? (
                <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-gray-400">
                  <MapPin className="size-3.5" />
                  <span>{visibleLocation}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div
            className={`grid gap-2.5 px-3.5 pt-2 pb-4 ${
              showExchangeButton
                ? "grid-cols-1 min-[340px]:grid-cols-2"
                : "grid-cols-1"
            }`}
          >
            <button
              type="button"
              onClick={handleSaveContact}
              className="inline-flex h-[62px] flex-col items-center justify-center gap-1 rounded-[12px] border border-gray-100 bg-white px-3 text-[13px] font-medium text-[#64B5A0] shadow-2xs transition-colors hover:bg-emerald-50/40"
            >
              <Download className="size-4 shrink-0" />
              <span className="truncate">Save Contact</span>
            </button>
            {showExchangeButton ? (
              <button
                type="button"
                onClick={handleExchangeClick}
                className="inline-flex h-[62px] flex-col items-center justify-center gap-1 rounded-[12px] bg-[#EFEFEF] px-3 text-[13px] font-medium text-gray-900 transition-colors hover:bg-[#E5E7EB]"
              >
                <Share2 className="size-4 shrink-0" />
                <span className="truncate">Exchange Contact</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : isSkyline ? (
        <div className="bg-[#FAFAFA]">
          <div className="relative">
            <div className="h-48 w-full overflow-hidden bg-linear-to-br from-slate-300 via-sky-100 to-indigo-50">
              {card.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={card.coverUrl}
                  alt="Cover backdrop"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-[radial-gradient(circle_at_top_right,#335CFF22,transparent_60%)]" />
              )}
            </div>

            <div className="relative -mt-24 px-3.5 pb-2">
              <div className="rounded-[24px] border border-gray-100 bg-white px-5 pt-7 pb-7 text-center shadow-sm">
                <h3 className="inline-flex flex-wrap items-center justify-center gap-1.5 text-[22px] leading-tight font-bold tracking-tight break-words text-gray-900">
                  <span>{card.name || "Your Name"}</span>
                  {card.isVerified ? (
                    <span
                      title="Verified Avtive Profile"
                      className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#335CFF]"
                    >
                      <BadgeCheck className="size-3.5 text-[#335CFF]" />
                      <span>Verified</span>
                    </span>
                  ) : null}
                </h3>
                <p className="mt-1 text-[13px] break-words text-gray-500">
                  {subtitle || "Add your title and organization"}
                </p>
                {visibleLocation ? (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-gray-400">
                    <MapPin className="size-3.5" />
                    <span>{visibleLocation}</span>
                  </p>
                ) : null}

                <div className="mx-auto mt-5 w-fit">
                  {card.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={card.avatarUrl}
                      alt={card.name}
                      className="size-[136px] rounded-full object-cover shadow-xs"
                    />
                  ) : (
                    <div className="flex size-[136px] items-center justify-center rounded-full bg-linear-to-br from-sky-50 to-indigo-100 text-3xl font-bold text-[#335CFF] shadow-xs">
                      {getInitials(card.name)}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div
            className={`grid gap-2.5 px-3.5 pt-2 pb-4 ${
              showExchangeButton
                ? "grid-cols-1 min-[340px]:grid-cols-2"
                : "grid-cols-1"
            }`}
          >
            <button
              type="button"
              onClick={handleSaveContact}
              className="inline-flex h-[62px] flex-col items-center justify-center gap-1 rounded-[12px] border border-gray-100 bg-white px-3 text-[13px] font-medium text-gray-900 shadow-2xs transition-colors hover:bg-gray-50"
            >
              <Download className="size-4 shrink-0" />
              <span className="truncate">Save Contact</span>
            </button>
            {showExchangeButton ? (
              <button
                type="button"
                onClick={handleExchangeClick}
                className="inline-flex h-[62px] flex-col items-center justify-center gap-1 rounded-[12px] bg-[#EFEFEF] px-3 text-[13px] font-medium text-gray-900 transition-colors hover:bg-[#E5E7EB]"
              >
                <Share2 className="size-4 shrink-0" />
                <span className="truncate">Exchange Contact</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className={isGold ? "bg-[#8B6524]" : "bg-black"}>
          {/* Tall Cover Banner (Avtive.pdf Pages 56 & 61) */}
          <div
            className={`relative h-48 w-full overflow-hidden ${
              isGold
                ? "bg-linear-to-br from-[#C99A4E] via-[#A67930] to-[#5E4114]"
                : "bg-linear-to-br from-slate-800 via-slate-900 to-black"
            }`}
          >
            {card.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={card.coverUrl}
                alt="Cover backdrop"
                className="h-full w-full object-cover opacity-90"
              />
            ) : (
              <div className="h-full w-full bg-[radial-gradient(circle_at_top_right,#335CFF33,transparent_60%)]" />
            )}
          </div>

          {/* Floating Split Identity Card (Avtive.pdf Pages 56 & 61) */}
          <div className="relative -mt-20 px-3 pb-4">
            <div className="grid grid-cols-12 items-stretch gap-3 rounded-[20px] bg-white p-3 shadow-md">
              <div className="col-span-7 flex min-w-0 flex-col justify-between gap-2 py-1 pl-1">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[20px] leading-[1.15] font-bold tracking-tight break-words text-gray-900">
                      {card.name || "Your Name"}
                    </h3>
                    {card.isVerified ? (
                      <span
                        title="Verified Avtive Profile"
                        className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#335CFF]"
                      >
                        <BadgeCheck className="size-3 text-[#335CFF]" />
                        <span>Verified</span>
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-[13px] leading-snug break-words text-gray-500">
                    {subtitle || "Add your title"}
                  </p>
                  {visibleLocation ? (
                    <p className="mt-1 text-[11px] break-words text-gray-400">
                      {visibleLocation}
                    </p>
                  ) : null}
                </div>

                {visibleOrganization ? (
                  <div className="flex min-w-0 items-center gap-1.5 pt-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/brand/diamond.svg"
                      alt="Avtive"
                      className="h-3.5 w-auto shrink-0"
                    />
                    <span className="truncate text-[11px] font-medium text-gray-600">
                      {visibleOrganization}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="col-span-5 min-w-0">
                {card.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.avatarUrl}
                    alt={card.name}
                    className="aspect-[4/5] h-full w-full rounded-[14px] border border-gray-100 object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/5] h-full w-full items-center justify-center rounded-[14px] bg-linear-to-br from-blue-50 to-indigo-100 text-2xl font-bold text-[#335CFF]">
                    {getInitials(card.name)}
                  </div>
                )}
              </div>
            </div>

            <div
              className={`mt-3 grid gap-2.5 ${
                showExchangeButton
                  ? "grid-cols-1 min-[340px]:grid-cols-2"
                  : "grid-cols-1"
              }`}
            >
              <button
                type="button"
                onClick={handleSaveContact}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] bg-white px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-gray-100"
              >
                <Download className="size-4 shrink-0" />
                <span className="truncate">Save Contact</span>
              </button>
              {showExchangeButton ? (
                <button
                  type="button"
                  onClick={handleExchangeClick}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] bg-[#E5E7EB] px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-[#D1D5DB]"
                >
                  <Share2 className="size-4 shrink-0" />
                  <span className="truncate">Exchange Contact</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Card Body Sections — distinctive rounded top sheet on Classic/Gold matching Pages 56 & 61 */}
      <div
        className={`space-y-5 px-4 pt-6 pb-5 text-left ${
          isTeal || isSkyline
            ? "bg-[#FAFAFA]"
            : "relative -mt-2 rounded-t-[26px] bg-white"
        }`}
      >
        {exchangeNotice ? (
          <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-[11px] text-blue-800">
            Contact exchange opens your Lead Capture form on the live public
            card. Configure fields under Leads Follow up.
          </div>
        ) : null}

        {/* Ordered & Visibility-Filtered Body Sections */}
        {renderedSections.length > 0 ? (
          renderedSections
        ) : (
          <p className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-4 text-center text-xs text-gray-500">
            Add your bio, contact info, social links, or skills to see them
            appear live here.
          </p>
        )}

        {/* Larger Card Modal Trigger (PRO.13) + Public Report Action (ADM.03) */}
        <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
          <button
            type="button"
            onClick={() => setEnlargedOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-gray-700 hover:bg-gray-50"
          >
            <Maximize2 className="size-3 text-gray-500" />
            <span>View Card</span>
          </button>

          {mode === "public" ? (
            <button
              type="button"
              onClick={() => {
                setReportStatus({ kind: "idle" });
                setReportOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-gray-400 hover:bg-gray-50 hover:text-gray-600"
            >
              <Flag className="size-3" />
              <span>Report</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Larger Business Card Modal (PRO.13) */}
      {enlargedOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Digital Business Card"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setEnlargedOpen(false)}
        >
          <div
            ref={enlargedDialogRef}
            tabIndex={-1}
            className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl outline-none"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className={`relative p-6 text-white ${
                isTeal
                  ? "bg-linear-to-br from-[#2B8A75] to-[#1B5E4F]"
                  : isSkyline
                    ? "bg-linear-to-br from-slate-700 to-sky-800"
                    : isGold
                      ? "bg-linear-to-br from-[#B5893D] to-[#6E4E19]"
                      : "bg-linear-to-br from-[#111827] to-[#1E293B]"
              }`}
            >
              <button
                type="button"
                aria-label="Close card view"
                onClick={() => setEnlargedOpen(false)}
                className="absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="size-4" />
              </button>

              <div className="flex items-center gap-4">
                {card.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.avatarUrl}
                    alt={card.name}
                    className="size-20 rounded-2xl border-2 border-white/40 object-cover shadow-md"
                  />
                ) : (
                  <div className="flex size-20 items-center justify-center rounded-2xl border-2 border-white/40 bg-white/15 text-2xl font-bold text-white">
                    {getInitials(card.name)}
                  </div>
                )}
                <div className="min-w-0 flex-1 pr-6">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-xl font-bold text-white">
                      {card.name || "Your Name"}
                    </h3>
                    {card.isVerified ? (
                      <BadgeCheck
                        className="size-5 text-sky-300"
                        aria-label="Verified profile"
                      />
                    ) : null}
                  </div>
                  {subtitle ? (
                    <p className="mt-1 text-sm text-white/85">{subtitle}</p>
                  ) : null}
                  {visibleLocation ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-white/70">
                      <MapPin className="size-3.5" />
                      <span>{visibleLocation}</span>
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-12 sm:items-center">
              <div className="space-y-2 text-xs text-gray-700 sm:col-span-7">
                {allEmails[0] ? (
                  <p className="flex items-center gap-2">
                    <Mail className="size-3.5 shrink-0 text-[#335CFF]" />
                    <span className="truncate">{allEmails[0].value}</span>
                  </p>
                ) : null}
                {allPhones[0] ? (
                  <p className="flex items-center gap-2">
                    <Phone className="size-3.5 shrink-0 text-[#335CFF]" />
                    <span className="truncate">
                      {allPhones[0].countryCode} {allPhones[0].value}
                    </span>
                  </p>
                ) : null}
                {visibleWebsite ? (
                  <p className="flex items-center gap-2">
                    <Globe className="size-3.5 shrink-0 text-[#335CFF]" />
                    <span className="truncate">{visibleWebsite}</span>
                  </p>
                ) : null}
                {visibleAddress ? (
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-[#335CFF]" />
                    <span>{visibleAddress}</span>
                  </p>
                ) : null}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleSaveContact}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#335CFF] px-3.5 text-xs font-semibold text-white hover:bg-[#294EE0]"
                  >
                    <Download className="size-3.5" />
                    <span>Download Contact (.vcf)</span>
                  </button>
                </div>
              </div>
              {profileUrl ? (
                <div className="flex flex-col items-center rounded-2xl border border-gray-100 bg-[#F9FAFB] p-3 sm:col-span-5">
                  <QrCodePreviewCanvas
                    value={appendQrSourceParam(profileUrl)}
                    size={120}
                    color="#111827"
                    style="rounded"
                  />
                  <span className="mt-1.5 text-[10px] font-medium text-gray-500">
                    Scan to connect
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Report Public Profile Modal (ADM.03) */}
      {reportOpen && mode === "public" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report Profile"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setReportOpen(false)}
        >
          <div
            ref={reportDialogRef}
            tabIndex={-1}
            className="w-full max-w-md space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-xl outline-none"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">
                Report Public Profile
              </h3>
              <button
                type="button"
                aria-label="Close report dialog"
                onClick={() => setReportOpen(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="text-xs text-gray-500">
              Let Avtive platform moderators know if this public card violates
              safety, impersonation, or spam guidelines.
            </p>
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="report-reason"
                  className="text-xs font-medium text-gray-700"
                >
                  Reason
                </label>
                <select
                  id="report-reason"
                  value={reportReason}
                  onChange={(event) => setReportReason(event.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                >
                  <option value="impersonation">Impersonation or fake identity</option>
                  <option value="spam">Spam or misleading links</option>
                  <option value="harassment">Harassment or abusive content</option>
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="other">Other violation</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="report-details"
                    className="text-xs font-medium text-gray-700"
                  >
                    Details (optional)
                  </label>
                  <span className="text-[11px] text-gray-400">
                    {reportDetails.length}/500
                  </span>
                </div>
                <textarea
                  id="report-details"
                  rows={3}
                  maxLength={500}
                  value={reportDetails}
                  onChange={(event) => setReportDetails(event.target.value)}
                  placeholder="Describe the issue..."
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-800"
                />
              </div>
              <div>
                <label
                  htmlFor="report-email"
                  className="text-xs font-medium text-gray-700"
                >
                  Your Email (optional)
                </label>
                <input
                  id="report-email"
                  type="email"
                  value={reportEmail}
                  onChange={(event) => setReportEmail(event.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                />
              </div>
            </div>

            {reportStatus.message ? (
              <p
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  reportStatus.kind === "sent"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {reportStatus.message}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="h-9 rounded-lg border border-gray-200 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                type="button"
                disabled={reportStatus.kind === "submitting" || reportStatus.kind === "sent"}
                onClick={() => void handleSubmitReport()}
                className="h-9 rounded-lg bg-red-600 px-3.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {reportStatus.kind === "submitting" ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Distinct miniature card preview for each V-Card theme (Classic Split, Teal Modern,
 * Skyline Minimal, Executive Gold), mirroring the real CardLivePreview layout and
 * rendering the user's real name, title, organization, and avatar photo/initials.
 */
export function CardThemeMiniThumbnail({
  themeId,
  name,
  title,
  organization,
  avatarUrl,
  locked,
  selected,
}: {
  themeId: VCardThemeId;
  name: string;
  title: string;
  organization?: string;
  avatarUrl?: string | null;
  locked: boolean;
  selected: boolean;
}) {
  const displayName = name || "Your Name";
  const displayTitle = title || "Your Role / Title";
  const displayOrg = organization || "Organization";
  const initials = getInitials(displayName);

  const lockedBadge = locked ? (
    <span className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 rounded-full bg-gray-900/85 px-2 py-0.5 text-[9px] font-semibold text-white shadow-xs">
      <Lock className="size-2.5" />
      <span>Locked</span>
    </span>
  ) : null;

  const wrapperClass = `relative overflow-hidden rounded-xl border bg-white text-left transition-all ${
    selected
      ? "border-[#335CFF] ring-2 ring-[#335CFF]/20"
      : "border-gray-200 group-hover:border-gray-300"
  } ${locked ? "opacity-75" : ""}`;

  // 1. Teal Modern — teal banner, overlapping circular portrait, centered text, inline QR block
  if (themeId === "basic-teal") {
    return (
      <div className={wrapperClass} data-theme-preview="basic-teal">
        {lockedBadge}
        <div className="bg-[#72C8B3] px-2.5 pt-5 pb-2.5">
          <div className="relative rounded-lg bg-white px-2 pt-5 pb-2 text-center shadow-2xs">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="size-8 rounded-full border-2 border-white object-cover shadow-2xs"
                />
              ) : (
                <div className="flex size-8 items-center justify-center rounded-full border-2 border-white bg-[#EEF2FF] text-[10px] font-bold text-[#335CFF] shadow-2xs">
                  {initials}
                </div>
              )}
            </div>
            <p className="truncate text-[10px] font-bold text-gray-900">
              {displayName}
            </p>
            <p className="truncate text-[8.5px] text-gray-500">{displayTitle}</p>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1">
            <span className="inline-flex h-4 items-center justify-center rounded bg-white text-[8px] font-semibold text-[#1B7B65]">
              Save
            </span>
            <span className="inline-flex h-4 items-center justify-center rounded bg-white/90 text-[8px] font-semibold text-gray-800">
              Exchange
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-2">
          <div className="space-y-1">
            <span className="block h-1.5 w-14 rounded-full bg-emerald-100" />
            <div className="flex gap-1">
              <span className="size-3 rounded bg-gray-100" />
              <span className="size-3 rounded bg-gray-100" />
              <span className="size-3 rounded bg-gray-100" />
            </div>
          </div>
          <div
            aria-hidden="true"
            className="grid size-7 shrink-0 grid-cols-3 gap-0.5 rounded border border-gray-200 bg-white p-0.5"
          >
            <span className="rounded-[1px] bg-gray-900" />
            <span className="rounded-[1px] bg-gray-200" />
            <span className="rounded-[1px] bg-gray-900" />
            <span className="rounded-[1px] bg-gray-200" />
            <span className="rounded-[1px] bg-gray-900" />
            <span className="rounded-[1px] bg-gray-200" />
            <span className="rounded-[1px] bg-gray-900" />
            <span className="rounded-[1px] bg-gray-200" />
            <span className="rounded-[1px] bg-gray-900" />
          </div>
        </div>
      </div>
    );
  }

  // 2. Classic Split, Skyline Minimal, and Executive Gold — distinct cover + split identity card + theme body
  const isSkyline = themeId === "standard-skyline";
  const isGold = themeId === "premium-gold";

  const frameBg = isSkyline
    ? "bg-linear-to-b from-slate-200 via-sky-100 to-sky-50"
    : isGold
      ? "bg-[#9E7630]"
      : "bg-[#0E121B]";

  const coverBg = isSkyline
    ? "bg-linear-to-br from-slate-300 via-sky-200 to-indigo-100"
    : isGold
      ? "bg-linear-to-br from-[#C99A4E] via-[#A67930] to-[#5E4114]"
      : "bg-linear-to-br from-slate-800 via-slate-900 to-black";

  return (
    <div className={wrapperClass} data-theme-preview={themeId}>
      {lockedBadge}
      <div className={frameBg}>
        <div className={`relative h-8 w-full overflow-hidden ${coverBg}`}>
          {isSkyline ? (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 flex h-5 items-end gap-1 px-2 opacity-40"
            >
              <span className="h-3 w-3 rounded-t-[1px] bg-slate-600" />
              <span className="h-5 w-4 rounded-t-[1px] bg-slate-700" />
              <span className="h-2.5 w-3 rounded-t-[1px] bg-slate-500" />
              <span className="h-4 w-5 rounded-t-[1px] bg-slate-700" />
              <span className="h-3.5 w-3 rounded-t-[1px] bg-slate-600" />
            </div>
          ) : isGold ? (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,#FDE68A55,transparent_60%)]"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,#335CFF55,transparent_60%)]"
            />
          )}
        </div>

        <div className="relative -mt-3.5 px-2 pb-2">
          <div
            className={`grid grid-cols-12 items-center gap-1.5 rounded-lg bg-white p-1.5 shadow-xs ${
              isGold ? "ring-1 ring-[#D4AF6A]/45" : ""
            }`}
          >
            <div className="col-span-8 min-w-0">
              <p className="truncate text-[9.5px] font-bold leading-tight text-gray-900">
                {displayName}
              </p>
              <p className="truncate text-[8px] text-gray-500">{displayTitle}</p>
              <p
                className={`mt-0.5 truncate text-[7.5px] font-medium ${
                  isGold ? "text-[#8F6523]" : isSkyline ? "text-sky-700" : "text-gray-600"
                }`}
              >
                {displayOrg}
              </p>
            </div>
            <div className="col-span-4">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="aspect-square w-full rounded-md object-cover"
                />
              ) : (
                <div
                  className={`flex aspect-square w-full items-center justify-center rounded-md text-[9.5px] font-bold ${
                    isGold
                      ? "bg-amber-50 text-[#8F6523]"
                      : isSkyline
                        ? "bg-sky-50 text-sky-700"
                        : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {initials}
                </div>
              )}
            </div>
          </div>

          <div className="mt-1.5 grid grid-cols-2 gap-1">
            <span className="inline-flex h-4 items-center justify-center rounded bg-white text-[8px] font-semibold text-gray-900">
              Save
            </span>
            <span
              className={`inline-flex h-4 items-center justify-center rounded text-[8px] font-semibold ${
                isGold
                  ? "bg-[#FDF6E7] text-[#7D571D]"
                  : "bg-white/90 text-gray-900"
              }`}
            >
              Exchange
            </span>
          </div>
        </div>
      </div>

      {/* Distinct lower preview footer per theme */}
      <div className="flex items-center justify-between gap-1.5 bg-white px-2.5 py-2">
        {isSkyline ? (
          <div className="flex w-full items-center gap-1.5 text-[7.5px] font-semibold text-sky-800">
            <span className="rounded bg-sky-50 px-1 py-0.5">01</span>
            <span className="h-1.5 flex-1 rounded-full bg-slate-100" />
            <span className="rounded bg-sky-50 px-1 py-0.5">02</span>
            <span className="h-1.5 flex-1 rounded-full bg-slate-100" />
          </div>
        ) : isGold ? (
          <div className="grid w-full grid-cols-3 gap-1">
            <span className="h-4 rounded border border-[#E7CFA0] bg-[#FDF8EE]" />
            <span className="h-4 rounded border border-[#E7CFA0] bg-[#FDF8EE]" />
            <span className="h-4 rounded border border-[#E7CFA0] bg-[#FDF8EE]" />
          </div>
        ) : (
          <div className="flex w-full items-center gap-1.5">
            <span className="h-1.5 w-10 rounded-full bg-slate-900/80" />
            <span className="h-1.5 flex-1 rounded-full bg-gray-100" />
          </div>
        )}
      </div>
    </div>
  );
}
