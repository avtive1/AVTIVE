"use client";

import { useState, useTransition } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Mail,
  Send,
  Star,
  XCircle,
} from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  createRecommendationRequestAction,
  reviewRecommendationAction,
} from "../recommendations.actions";
import {
  RECOMMENDATION_RELATIONSHIPS,
  type RecommendationRecord,
  type RecommendationRequestRecord,
  type RecommendationStatus,
} from "../recommendations.types";

type RecommendationsWorkspaceProps = {
  profile: UserProfileBundle;
  initialRequests: RecommendationRequestRecord[];
  initialRecommendations: RecommendationRecord[];
  emailConfigured: boolean;
  tablesReady: boolean;
};

const STATUS_STYLE: Record<
  RecommendationStatus,
  { label: string; className: string }
> = {
  submitted: {
    label: "Submitted",
    className: "border-blue-200 bg-blue-50 text-[#335CFF]",
  },
  pending_approval: {
    label: "Pending Approval",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  accepted: {
    label: "Accepted (Unpublished)",
    className: "border-gray-200 bg-gray-100 text-gray-700",
  },
  published_on_profile: {
    label: "Published on Profile",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  rejected: {
    label: "Rejected",
    className: "border-red-200 bg-red-50 text-red-700",
  },
};

export function RecommendationsWorkspace({
  profile,
  initialRequests,
  initialRecommendations,
  emailConfigured,
  tablesReady,
}: RecommendationsWorkspaceProps) {
  const [requests, setRequests] =
    useState<RecommendationRequestRecord[]>(initialRequests);
  const [recommendations, setRecommendations] = useState<RecommendationRecord[]>(
    initialRecommendations
  );

  const [recommenderEmail, setRecommenderEmail] = useState("");
  const [recommenderName, setRecommenderName] = useState("");
  const [relationship, setRelationship] = useState<string>(
    RECOMMENDATION_RELATIONSHIPS[0]
  );
  const [position, setPosition] = useState(profile.card.title || "");
  const [requestMessage, setRequestMessage] = useState("");
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [syncedRecState, setSyncedRecState] = useState({
    wsId: profile.activeWorkspace.id,
    initialRequests,
    initialRecommendations,
  });
  if (
    syncedRecState.wsId !== profile.activeWorkspace.id ||
    syncedRecState.initialRequests !== initialRequests ||
    syncedRecState.initialRecommendations !== initialRecommendations
  ) {
    setSyncedRecState({
      wsId: profile.activeWorkspace.id,
      initialRequests,
      initialRecommendations,
    });
    setRequests(initialRequests);
    setRecommendations(initialRecommendations);
    setPosition(profile.card.title || "");
    setLatestInviteUrl(null);
    setFeedback(null);
  }

  const handleRequestSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setLatestInviteUrl(null);
    startTransition(async () => {
      const res = await createRecommendationRequestAction({
        recommenderEmail,
        recommenderName,
        relationship,
        position,
        requestMessage,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      if (res.data) {
        setLatestInviteUrl(res.data.inviteUrl);
        const now = new Date().toISOString();
        setRequests((prev) => [
          {
            id: res.data!.id,
            workspaceId: profile.activeWorkspace.isPersonal
              ? null
              : profile.activeWorkspace.id,
            recommenderEmail: recommenderEmail.trim().toLowerCase(),
            recommenderName: recommenderName.trim(),
            relationship,
            position: position.trim(),
            requestMessage: requestMessage.trim(),
            status: "pending",
            expiresAt: new Date(
              Date.now() + 30 * 24 * 60 * 60 * 1000
            ).toISOString(),
            createdAt: now,
          },
          ...prev,
        ]);
      }
      setRecommenderEmail("");
      setRecommenderName("");
      setRequestMessage("");
      setFeedback({ type: "success", text: res.message });
    });
  };

  const handleReview = (
    id: string,
    targetStatus: "accepted" | "published_on_profile" | "rejected"
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await reviewRecommendationAction({
        recommendationId: id,
        targetStatus,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      const now = new Date().toISOString();
      setRecommendations((prev) =>
        prev.map((rec) =>
          rec.id === id
            ? {
                ...rec,
                status: targetStatus,
                reviewedAt: now,
                publishedAt:
                  targetStatus === "published_on_profile" ? now : null,
              }
            : rec
        )
      );
      setFeedback({ type: "success", text: res.message });
    });
  };

  const handleCopyInvite = async () => {
    if (!latestInviteUrl) return;
    try {
      await navigator.clipboard.writeText(latestInviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setCopiedInvite(false);
    }
  };

  const publishedCount = recommendations.filter(
    (r) => r.status === "published_on_profile"
  ).length;
  const pendingCount = recommendations.filter(
    (r) => r.status === "pending_approval" || r.status === "submitted"
  ).length;

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Reviews & Recommendations"
      subtitle="Ask clients, colleagues, or partners for professional recommendations. You review and approve every submission before it publishes on your card."
      badge={`${publishedCount} Published · ${pendingCount} Pending`}
      activeNav="recommendations"
    >
      {!tablesReady ? (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Recommendations require applying the latest V1 database migration.
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={`mb-5 rounded-xl border px-4 py-2.5 text-xs ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Ask for Recommendation Form */}
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-5">
          <div>
            <h3 className="text-base font-semibold text-gray-900">
              Ask for a Recommendation
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              Generate a unique private link{" "}
              {emailConfigured
                ? "and send an email invitation"
                : "(share the link directly — email provider awaiting credentials)"}
              .
            </p>
          </div>

          <form onSubmit={handleRequestSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="rec-email"
                className="text-xs font-medium text-gray-700"
              >
                Recommender Business Email <span className="text-[#335CFF]">*</span>
              </label>
              <input
                id="rec-email"
                type="email"
                required
                value={recommenderEmail}
                onChange={(e) => setRecommenderEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="rec-name"
                className="text-xs font-medium text-gray-700"
              >
                Recommender Name (optional)
              </label>
              <input
                id="rec-name"
                type="text"
                value={recommenderName}
                onChange={(e) => setRecommenderName(e.target.value)}
                placeholder="e.g. Nadia Rahman"
                className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rec-relationship"
                  className="text-xs font-medium text-gray-700"
                >
                  Relationship <span className="text-[#335CFF]">*</span>
                </label>
                <select
                  id="rec-relationship"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                >
                  {RECOMMENDATION_RELATIONSHIPS.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="rec-position"
                  className="text-xs font-medium text-gray-700"
                >
                  Your Role at the Time <span className="text-[#335CFF]">*</span>
                </label>
                <input
                  id="rec-position"
                  type="text"
                  required
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="e.g. Lead Consultant"
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="rec-message"
                className="text-xs font-medium text-gray-700"
              >
                Personal Note (optional)
              </label>
              <textarea
                id="rec-message"
                rows={3}
                maxLength={600}
                value={requestMessage}
                onChange={(e) => setRequestMessage(e.target.value)}
                placeholder="Hi! Could you share a brief recommendation about our work together?"
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-800 focus:border-[#335CFF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
            >
              <Send className="size-3.5" />
              <span>{isPending ? "Sending..." : "Send Recommendation Request"}</span>
            </button>
          </form>

          {latestInviteUrl ? (
            <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs">
              <p className="font-semibold text-[#335CFF]">
                Shareable Recommendation Link
              </p>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={latestInviteUrl}
                  aria-label="Recommendation invite URL"
                  className="h-8 min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-2 font-mono text-[11px] text-gray-700"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-white px-2.5 text-[11px] font-medium text-gray-700 shadow-2xs hover:bg-gray-50"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="size-3 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {requests.length > 0 ? (
            <div className="space-y-2 border-t border-gray-100 pt-4">
              <p className="text-xs font-semibold text-gray-700">
                Sent Requests ({requests.length})
              </p>
              <div className="space-y-1.5">
                {requests.slice(0, 6).map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-[#F9FAFB] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-800">
                        {req.recommenderName || req.recommenderEmail}
                      </p>
                      <p className="truncate text-[11px] text-gray-500">
                        {req.relationship} · {req.recommenderEmail}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-white px-2 py-0.5 text-[10px] font-medium text-gray-600 capitalize shadow-2xs">
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        {/* Received Recommendations Review Queue */}
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-gray-900">
                Received Recommendations ({recommendations.length})
              </h3>
              <p className="mt-0.5 text-xs text-gray-500">
                Only recommendations marked <strong>Published on Profile</strong>{" "}
                appear on your public Avtive card.
              </p>
            </div>
          </div>

          {recommendations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] p-10 text-center">
              <Mail className="mx-auto size-7 text-gray-300" />
              <p className="mt-2 text-sm font-medium text-gray-800">
                No recommendations received yet
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Send a recommendation request on the left to invite colleagues or
                clients to rate and endorse your work.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recommendations.map((rec) => {
                const badge = STATUS_STYLE[rec.status] ?? STATUS_STYLE.pending_approval;
                return (
                  <article
                    key={rec.id}
                    className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          {rec.recommenderName}
                        </p>
                        <p className="text-xs text-gray-500">
                          {rec.recommenderPosition} · {rec.relationship}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div
                          className="flex items-center gap-0.5 text-amber-400"
                          aria-label={`${rec.rating} out of 5 stars`}
                        >
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`size-3.5 ${
                                i < rec.rating
                                  ? "fill-amber-400 text-amber-400"
                                  : "text-gray-200"
                              }`}
                            />
                          ))}
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </div>

                    <p className="mt-2.5 whitespace-pre-wrap text-xs leading-relaxed text-gray-700">
                      &ldquo;{rec.content}&rdquo;
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-200/70 pt-3">
                      {rec.status !== "published_on_profile" ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleReview(rec.id, "published_on_profile")
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#335CFF] px-3 text-xs font-medium text-white hover:bg-[#294EE0] disabled:opacity-50"
                        >
                          <Eye className="size-3.5" />
                          <span>Approve &amp; Publish</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleReview(rec.id, "accepted")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          <EyeOff className="size-3.5" />
                          <span>Unpublish</span>
                        </button>
                      )}

                      {rec.status === "pending_approval" ||
                      rec.status === "submitted" ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleReview(rec.id, "accepted")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          <CheckCircle2 className="size-3.5" />
                          <span>Accept Only</span>
                        </button>
                      ) : null}

                      {rec.status !== "rejected" ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleReview(rec.id, "rejected")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <XCircle className="size-3.5" />
                          <span>Reject</span>
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </DashboardToolShell>
  );
}
