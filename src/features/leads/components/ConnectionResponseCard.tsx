"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, XCircle } from "lucide-react";

type ConnectionResponseCardProps = {
  token: string;
  ownerName: string;
  ownerTitle: string | null;
  ownerSlug: string | null;
  contactName: string;
  initialStatus: "pending" | "accepted" | "rejected";
};

/**
 * Interactive recipient Accept / Reject panel for `/c/[token]`.
 * Never auto-accepts a connection — requires explicit recipient action.
 */
export function ConnectionResponseCard({
  token,
  ownerName,
  ownerTitle,
  ownerSlug,
  contactName,
  initialStatus,
}: ConnectionResponseCardProps) {
  const [status, setStatus] = useState<"pending" | "accepted" | "rejected">(
    initialStatus
  );
  const [submitting, setSubmitting] = useState<"accepted" | "rejected" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const handleDecision = async (decision: "accepted" | "rejected") => {
    setError(null);
    setSubmitting(decision);
    try {
      const response = await fetch("/api/public/connections/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, decision }),
      });

      const payload = (await response.json().catch(() => null)) as {
        decision?: "accepted" | "rejected";
        error?: string;
      } | null;

      if (!response.ok || !payload?.decision) {
        setError(payload?.error || "Could not record your response.");
        return;
      }

      setStatus(payload.decision);
    } catch {
      setError("Network error while recording your response.");
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="w-full max-w-[440px] rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col items-center text-center">
        {status === "accepted" ? (
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="size-6" />
          </div>
        ) : status === "rejected" ? (
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <XCircle className="size-6" />
          </div>
        ) : (
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-blue-50 text-[#335CFF]">
            <Clock className="size-6" />
          </div>
        )}

        <h1 className="text-lg font-semibold text-gray-900">
          {status === "accepted"
            ? "Connection Accepted"
            : status === "rejected"
              ? "Connection Declined"
              : `Confirm Connection with ${ownerName}`}
        </h1>

        <p className="mt-1.5 text-sm text-gray-600">
          {status === "accepted"
            ? `You confirmed your Avtive connection with ${ownerName}.`
            : status === "rejected"
              ? `You declined the connection request with ${ownerName}. Any pending reminders or follow-ups have been cancelled.`
              : `Hi ${contactName}, ${ownerName}${ownerTitle ? ` (${ownerTitle})` : ""} received your shared details. Confirm whether you'd like to accept this connection.`}
        </p>

        {error ? (
          <p
            role="alert"
            className="mt-4 w-full rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={submitting !== null || status === "accepted"}
            onClick={() => handleDecision("accepted")}
            className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-[#335CFF] px-4 text-sm font-medium text-white transition-colors hover:bg-[#294EE0] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting === "accepted"
              ? "Accepting..."
              : status === "accepted"
                ? "Accepted"
                : "Accept Connection"}
          </button>

          <button
            type="button"
            disabled={submitting !== null || status === "rejected"}
            onClick={() => handleDecision("rejected")}
            className="inline-flex h-10 flex-1 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting === "rejected"
              ? "Declining..."
              : status === "rejected"
                ? "Declined"
                : "Decline"}
          </button>
        </div>

        {ownerSlug ? (
          <Link
            href={`/p/${encodeURIComponent(ownerSlug)}`}
            className="mt-5 text-xs font-medium text-[#335CFF] hover:underline"
          >
            View {ownerName}&apos;s digital card
          </Link>
        ) : null}
      </div>
    </div>
  );
}
