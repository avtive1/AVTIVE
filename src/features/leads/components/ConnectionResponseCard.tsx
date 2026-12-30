"use client";

import Link from "next/link";
import { CheckCircle2, Clock, XCircle } from "lucide-react";

type ConnectionResponseCardProps = {
  ownerName: string;
  ownerTitle: string | null;
  ownerSlug: string | null;
  contactName: string;
  initialStatus: "pending" | "accepted" | "rejected";
};

/**
 * Read-only connection request status card for legacy `/c/[token]` links.
 * Visitors cannot accept or reject connection requests directly — only the
 * authenticated profile owner controls approval from their dashboard.
 */
export function ConnectionResponseCard({
  ownerName,
  ownerTitle,
  ownerSlug,
  contactName,
  initialStatus,
}: ConnectionResponseCardProps) {
  return (
    <div className="w-full max-w-[440px] rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col items-center text-center">
        {initialStatus === "accepted" ? (
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="size-6" />
          </div>
        ) : initialStatus === "rejected" ? (
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <XCircle className="size-6" />
          </div>
        ) : (
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-blue-50 text-[#335CFF]">
            <Clock className="size-6" />
          </div>
        )}

        <h1 className="text-lg font-semibold text-gray-900">
          {initialStatus === "accepted"
            ? "Connection Accepted"
            : initialStatus === "rejected"
              ? "Connection Request Declined"
              : "Request Pending Approval"}
        </h1>

        <p className="mt-1.5 text-sm text-gray-600">
          {initialStatus === "accepted"
            ? `${ownerName} has accepted your connection request.`
            : initialStatus === "rejected"
              ? `Your connection request to ${ownerName} was declined.`
              : `Hi ${contactName}, your connection request to ${ownerName}${ownerTitle ? ` (${ownerTitle})` : ""} has been sent and is waiting for approval from the profile owner.`}
        </p>

        {ownerSlug ? (
          <Link
            href={`/p/${encodeURIComponent(ownerSlug)}`}
            className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#335CFF] px-4 text-sm font-medium text-white transition-colors hover:bg-[#294EE0]"
          >
            View {ownerName}&apos;s digital card
          </Link>
        ) : null}
      </div>
    </div>
  );
}
