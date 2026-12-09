"use client";

import { useState } from "react";
import Link from "next/link";
import { IdCard, Pencil } from "lucide-react";

type VCardTab = "profile" | "invite" | "share";

type VCardWidgetProps = {
  fullName: string;
  initial: string;
  title: string;
  organization: string;
  avatarUrl?: string | null;
};

/**
 * V-Card overview widget matching Avtive.pdf Page 10 with honest sub-tabs.
 */
export function VCardWidget({
  fullName,
  initial,
  title,
  organization,
  avatarUrl,
}: VCardWidgetProps) {
  const [activeTab, setActiveTab] = useState<VCardTab>("profile");
  const subtitle = [title, organization].filter(Boolean).join(", ");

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

        <span className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-500">
          Overview
        </span>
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
      ) : (
        <div className="my-5 flex min-h-[124px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] px-4 py-5 text-center">
          <p className="text-xs font-medium text-gray-700">
            {activeTab === "invite"
              ? "Team Invitations Not Enabled"
              : "Card Sharing Coming Next"}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {activeTab === "invite"
              ? "Inviting team members requires an approved team workflow."
              : "Public card links and QR sharing unlock in the Sharing milestone."}
          </p>
        </div>
      )}

      <Link
        href="/onboarding/details"
        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#EEF2FF] text-xs font-medium text-[#335CFF] transition-colors hover:bg-[#E0E7FF] sm:text-sm"
      >
        <Pencil className="size-3.5" />
        <span>Edit Your Profile</span>
      </Link>
    </section>
  );
}
