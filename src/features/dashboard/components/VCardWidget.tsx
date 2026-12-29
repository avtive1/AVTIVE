"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, IdCard, Lock, Pencil, QrCode, Share2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { DashboardShareModal } from "./DashboardShareModal";

type VCardTab = "profile" | "invite" | "share";

type VCardWidgetProps = {
  fullName: string;
  initial: string;
  title: string;
  organization: string;
  avatarUrl?: string | null;
  publicSlug: string;
  profileCompletionPercent?: number;
  nextIncompleteProfileHref?: string;
  nextIncompleteProfileLabel?: string;
};

/**
 * V-Card overview widget matching Avtive.pdf Page 10 with Profile, Invite, Share tabs.
 * Opens the direct QR & Link sharing modal right on the dashboard without redirecting.
 */
export function VCardWidget({
  fullName,
  initial,
  title,
  organization,
  avatarUrl,
  publicSlug,
  profileCompletionPercent = 100,
  nextIncompleteProfileHref = "/profile",
  nextIncompleteProfileLabel = "Complete Profile",
}: VCardWidgetProps) {
  const [activeTab, setActiveTab] = useState<VCardTab>("profile");
  const [copied, setCopied] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const subtitle = [title, organization].filter(Boolean).join(", ");
  const relativeCardPath = `/p/${encodeURIComponent(publicSlug)}`;
  const canShare = profileCompletionPercent >= 100;

  const handleCopyCardLink = async () => {
    if (!canShare) return;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const fullUrl = `${origin}${relativeCardPath}?src=qr`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <section
      aria-labelledby="vcard-heading"
      className="flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#E6EAF0] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IdCard className="size-4 text-[#667085]" />
          <h2
            id="vcard-heading"
            className="text-base font-semibold leading-6 text-[#1F2937]"
          >
            V-Card
          </h2>
        </div>

        <Link
          href="/settings"
          className="inline-flex h-8 items-center rounded-lg border border-[#E6EAF0] bg-white px-2.5 text-xs font-medium text-[#667085] transition-colors hover:bg-gray-50"
        >
          See More &gt;
        </Link>
      </div>

      <div
        role="tablist"
        aria-label="V-Card sections"
        className="mt-4 grid h-9 grid-cols-3 rounded-lg border border-[#EAECF0] bg-[#F8FAFC] p-0.5"
      >
        {(
          [
            { id: "profile", label: "Profile" },
            { id: "invite", label: "Invite" },
            { id: "share", label: "Share" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === "share") {
                  setShareModalOpen(true);
                }
              }}
              className={`rounded-md text-xs font-medium transition-colors ${
                active
                  ? "bg-white text-[#1F2937] shadow-2xs"
                  : "text-[#667085] hover:text-[#1F2937]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "profile" ? (
        <div className="my-5 flex min-h-[168px] flex-1 flex-col items-center justify-center text-center">
          <Avatar
            src={avatarUrl}
            alt={fullName}
            fallback={initial}
            variant="soft"
            className="size-24 border border-[#E6EAF0] text-3xl"
          />

          <p className="mt-3.5 max-w-full truncate text-base font-semibold leading-6 text-[#1F2937]">
            {fullName}
          </p>
          <p className="mt-0.5 max-w-full truncate text-xs text-[#667085]">
            {subtitle || "Add your title and organization"}
          </p>
        </div>
      ) : activeTab === "invite" ? (
        <div className="my-3 flex min-h-[140px] flex-1 flex-col items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-[#F9FAFB] px-4 py-4 text-center">
          {canShare ? (
            <>
              <p className="text-xs font-semibold text-gray-800">
                Invite someone to connect
              </p>
              <button
                type="button"
                onClick={() => void handleCopyCardLink()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <Lock className="size-5 text-amber-600" />
              <p className="text-xs font-semibold text-gray-900">
                Sharing locked ({profileCompletionPercent}%)
              </p>
              <Link
                href={nextIncompleteProfileHref}
                className="inline-flex h-8 items-center rounded-lg bg-[#335CFF] px-3 text-xs font-semibold text-white hover:bg-[#294EE0]"
              >
                {nextIncompleteProfileLabel}
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="my-3 flex min-h-[140px] flex-1 flex-col items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-[#F9FAFB] px-4 py-4 text-center">
          {canShare ? (
            <>
              <QrCode className="size-7 text-[#335CFF]" />
              <p className="max-w-full truncate rounded-md border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700">
                {relativeCardPath}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCardLink()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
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
                </button>
                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white hover:bg-[#294EE0]"
                >
                  <Share2 className="size-3.5" />
                  <span>Open QR &amp; Share</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <Lock className="size-5 text-amber-600" />
              <p className="text-xs font-semibold text-gray-900">
                Complete your profile to share
              </p>
              <Link
                href={nextIncompleteProfileHref}
                className="inline-flex h-8 items-center rounded-lg bg-[#335CFF] px-3 text-xs font-semibold text-white hover:bg-[#294EE0]"
              >
                {nextIncompleteProfileLabel}
              </Link>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShareModalOpen(true)}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[#E6EAF0] bg-white text-[13px] font-semibold text-gray-800 transition-colors hover:bg-gray-50"
        >
          <Share2 className="size-3.5 text-[#335CFF]" />
          <span>Share</span>
        </button>
        <Link
          href="/profile"
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#EEF2FF] text-[13px] font-semibold text-[#335CFF] transition-colors hover:bg-[#E0E7FF]"
        >
          <Pencil className="size-3.5" />
          <span>Edit Profile</span>
        </Link>
      </div>

      <DashboardShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        fullName={fullName}
        publicSlug={publicSlug}
        profileCompletionPercent={profileCompletionPercent}
        nextIncompleteProfileHref={nextIncompleteProfileHref}
        nextIncompleteProfileLabel={nextIncompleteProfileLabel}
      />
    </section>
  );
}
