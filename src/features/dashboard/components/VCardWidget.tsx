"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, IdCard, Pencil } from "lucide-react";

type VCardTab = "profile" | "invite" | "share";

type VCardWidgetProps = {
  fullName: string;
  initial: string;
  title: string;
  organization: string;
  avatarUrl?: string | null;
  publicSlug: string;
};

/**
 * V-Card overview widget matching Avtive.pdf Page 10 with Profile, Invite, Share tabs
 * and Edit Your Profile navigating directly to the live Profile Settings editor.
 */
export function VCardWidget({
  fullName,
  initial,
  title,
  organization,
  avatarUrl,
  publicSlug,
}: VCardWidgetProps) {
  const [activeTab, setActiveTab] = useState<VCardTab>("profile");
  const [copied, setCopied] = useState(false);
  const subtitle = [title, organization].filter(Boolean).join(", ");
  const relativeCardPath = `/p/${encodeURIComponent(publicSlug)}`;

  const handleCopyCardLink = async () => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const fullUrl = `${origin}${relativeCardPath}?src=link`;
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
      className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IdCard className="size-4 text-gray-500" />
          <h2
            id="vcard-heading"
            className="text-sm font-semibold text-gray-900 sm:text-base"
          >
            V-Card
          </h2>
        </div>

        <Link
          href="/settings"
          className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100"
        >
          See More &gt;
        </Link>
      </div>

      <div
        role="tablist"
        aria-label="V-Card sections"
        className="mt-4 grid grid-cols-3 rounded-lg bg-[#F9FAFB] p-1"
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
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-white text-gray-900 shadow-2xs"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "profile" ? (
        <div className="my-5 flex flex-col items-center text-center">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={fullName}
              className="size-20 rounded-full border-2 border-gray-100 object-cover"
            />
          ) : (
            <div className="flex size-20 items-center justify-center rounded-full bg-linear-to-br from-rose-100 via-pink-50 to-indigo-50 text-2xl font-semibold text-[#335CFF] ring-1 ring-gray-200">
              {initial}
            </div>
          )}

          <p className="mt-3 text-base font-semibold text-gray-900">
            {fullName}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            {subtitle || "Add your title and organization"}
          </p>
        </div>
      ) : activeTab === "invite" ? (
        <div className="my-5 flex min-h-[124px] flex-col items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-[#F9FAFB] px-4 py-4 text-center">
          <p className="text-xs font-semibold text-gray-800">
            Invite someone to connect
          </p>
          <p className="text-[11px] text-gray-500">
            Share your personal Avtive profile link directly so contacts can
            save your card.
          </p>
          <button
            type="button"
            onClick={() => void handleCopyCardLink()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-600" />
                <span>Invite Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                <span>Copy Connect Link</span>
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="my-5 flex min-h-[124px] flex-col items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-[#F9FAFB] px-4 py-4 text-center">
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
                  <span>Copy URL</span>
                </>
              )}
            </button>
            <Link
              href="/sharing/qr-code"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white hover:bg-[#294EE0]"
            >
              <ExternalLink className="size-3.5" />
              <span>QR &amp; Share</span>
            </Link>
          </div>
        </div>
      )}

      <Link
        href="/profile"
        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#EEF2FF] text-xs font-medium text-[#335CFF] transition-colors hover:bg-[#E0E7FF] sm:text-sm"
      >
        <Pencil className="size-3.5" />
        <span>Edit Your Profile</span>
      </Link>
    </section>
  );
}
