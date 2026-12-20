"use client";

import { useMemo, useState, useTransition } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Flag,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  moderateProfileReportAction,
  reviewIdentityVerificationAction,
  setAccountSuspensionAction,
} from "../admin.actions";
import type {
  AdminGovernanceActionItem,
  AdminProfileReportItem,
  AdminUserSummary,
  AdminVerificationItem,
} from "../admin.queries";

type PlatformAdminWorkspaceProps = {
  profile: UserProfileBundle;
  adminRole: string;
  initialUsers: AdminUserSummary[];
  initialVerifications: AdminVerificationItem[];
  initialReports: AdminProfileReportItem[];
  initialAdminActions: AdminGovernanceActionItem[];
  adminConfigured: boolean;
};

type AdminTab = "users" | "verifications" | "reports" | "audit";

export function PlatformAdminWorkspace({
  profile,
  adminRole,
  initialUsers,
  initialVerifications,
  initialReports,
  initialAdminActions,
  adminConfigured,
}: PlatformAdminWorkspaceProps) {
  const [tab, setTab] = useState<AdminTab>("users");
  const [users, setUsers] = useState(initialUsers);
  const [verifications, setVerifications] = useState(initialVerifications);
  const [reports, setReports] = useState(initialReports);
  const [userSearch, setUserSearch] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.usernameSlug.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const handleToggleSuspend = (user: AdminUserSummary) => {
    setFeedback(null);
    const suspend = !user.isSuspended;
    startTransition(async () => {
      const res = await setAccountSuspensionAction({
        targetUserId: user.id,
        suspend,
        reason: suspend
          ? "Suspended by Platform Admin via Governance Panel."
          : undefined,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? {
                ...u,
                isSuspended: suspend,
                suspensionReason: suspend
                  ? "Suspended by Platform Admin via Governance Panel."
                  : null,
              }
            : u
        )
      );
      setFeedback({ type: "success", text: res.message });
    });
  };

  const handleVerificationDecision = (
    verificationId: string,
    decision: "approved" | "rejected" | "resubmission_required"
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await reviewIdentityVerificationAction({
        verificationId,
        decision,
        reviewerNotes: reviewNotes[verificationId] ?? "",
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      setVerifications((prev) =>
        prev.map((v) =>
          v.id === verificationId
            ? {
                ...v,
                status: decision,
                reviewerNotes: reviewNotes[verificationId] ?? v.reviewerNotes,
                reviewedAt: new Date().toISOString(),
              }
            : v
        )
      );
      setFeedback({ type: "success", text: res.message });
    });
  };

  const handleModerateReport = (
    reportId: string,
    status: "under_review" | "dismissed" | "action_taken",
    moderationAction?: "none" | "hide_public_card" | "suspend_account"
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await moderateProfileReportAction({
        reportId,
        status,
        moderationAction,
        moderatorNotes: reportNotes[reportId] ?? "",
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status,
                moderationAction: moderationAction ?? r.moderationAction,
                moderatorNotes: reportNotes[reportId] ?? r.moderatorNotes,
                reviewedAt: new Date().toISOString(),
              }
            : r
        )
      );
      setFeedback({ type: "success", text: res.message });
    });
  };

  const pendingVerCount = verifications.filter(
    (v) => v.status === "pending" || v.status === "under_review"
  ).length;
  const openReportsCount = reports.filter(
    (r) => r.status === "open" || r.status === "under_review"
  ).length;

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Platform Administration"
      subtitle="Dedicated server-verified governance panel for user suspensions, identity verification reviews, and profile moderation."
      badge={`Admin Role: ${adminRole}`}
      activeNav="admin"
    >
      {!adminConfigured ? (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <code>SUPABASE_SECRET_KEY</code> is required on the server to perform
          Platform Administration actions.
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

      {/* Admin Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            { id: "users" as const, label: `Users (${users.length})`, Icon: Users },
            {
              id: "verifications" as const,
              label: `Verifications (${pendingVerCount} pending)`,
              Icon: BadgeCheck,
            },
            {
              id: "reports" as const,
              label: `Profile Reports (${openReportsCount} open)`,
              Icon: Flag,
            },
            {
              id: "audit" as const,
              label: `Governance Log (${initialAdminActions.length})`,
              Icon: Shield,
            },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
              tab === id
                ? "border-[#335CFF] bg-blue-50 text-[#335CFF]"
                : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            <Icon className="size-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: Users */}
      {tab === "users" ? (
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name, email, or slug..."
              className="h-9 w-full rounded-lg border border-gray-200 bg-[#F9FAFB] pr-3 pl-9 text-xs text-gray-800 focus:border-[#335CFF] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-[11px] font-semibold text-gray-500 uppercase">
                  <th className="py-2.5 pr-3">User</th>
                  <th className="py-2.5 pr-3">Public Handle</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-gray-900">{u.name}</p>
                      <p className="text-[11px] text-gray-500">
                        {u.email || u.id}
                      </p>
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-gray-600">
                      {u.usernameSlug ? `/p/${u.usernameSlug}` : "—"}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.isSuspended ? (
                          <span className="rounded bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                            Suspended
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Active
                          </span>
                        )}
                        {u.isVerified ? (
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#335CFF]">
                            Verified
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      {u.id !== profile.userId ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleSuspend(u)}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                            u.isSuspended
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                              : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                          }`}
                        >
                          {u.isSuspended ? (
                            <>
                              <UserCheck className="size-3.5" />
                              <span>Unsuspend</span>
                            </>
                          ) : (
                            <>
                              <UserX className="size-3.5" />
                              <span>Suspend</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-[11px] text-gray-400">You</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Tab 2: Verifications */}
      {tab === "verifications" ? (
        <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
          {verifications.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">
              No identity verification submissions in queue.
            </p>
          ) : (
            verifications.map((v) => (
              <article
                key={v.id}
                className="space-y-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900">
                      {v.userName}{" "}
                      <span className="font-normal text-gray-500">
                        ({v.userEmail || v.userId})
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500">
                      Method: <strong>{v.method}</strong> · Submitted{" "}
                      {new Date(v.submittedAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase">
                    {v.status.replace("_", " ")}
                  </span>
                </div>

                {/* Short-lived 60s signed links to private evidence */}
                <div className="flex flex-wrap gap-2">
                  {v.hasFront ? (
                    <a
                      href={`/api/admin/verification-doc?id=${encodeURIComponent(v.id)}&slot=document_front`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#335CFF]"
                    >
                      <ExternalLink className="size-3" />
                      <span>View ID Front (60s signed)</span>
                    </a>
                  ) : null}
                  {v.hasBack ? (
                    <a
                      href={`/api/admin/verification-doc?id=${encodeURIComponent(v.id)}&slot=document_back`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#335CFF]"
                    >
                      <ExternalLink className="size-3" />
                      <span>View ID Back</span>
                    </a>
                  ) : null}
                  {v.hasSelfie ? (
                    <a
                      href={`/api/admin/verification-doc?id=${encodeURIComponent(v.id)}&slot=selfie`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#335CFF]"
                    >
                      <ExternalLink className="size-3" />
                      <span>View Selfie</span>
                    </a>
                  ) : null}
                  {v.hasAddressProof ? (
                    <a
                      href={`/api/admin/verification-doc?id=${encodeURIComponent(v.id)}&slot=address_proof`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#335CFF]"
                    >
                      <ExternalLink className="size-3" />
                      <span>View Address Proof</span>
                    </a>
                  ) : null}
                  {v.linkedinUrl && /^https?:\/\//i.test(v.linkedinUrl) ? (
                    <a
                      href={v.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700"
                    >
                      <ExternalLink className="size-3" />
                      <span>LinkedIn</span>
                    </a>
                  ) : null}
                </div>

                <input
                  type="text"
                  value={reviewNotes[v.id] ?? v.reviewerNotes ?? ""}
                  onChange={(e) =>
                    setReviewNotes((prev) => ({
                      ...prev,
                      [v.id]: e.target.value,
                    }))
                  }
                  placeholder="Reviewer note (shown to user if rejected or resubmission required)..."
                  className="h-8 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleVerificationDecision(v.id, "approved")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="size-3.5" />
                    <span>Approve &amp; Verify</span>
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      handleVerificationDecision(v.id, "resubmission_required")
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <span>Request Resubmission</span>
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleVerificationDecision(v.id, "rejected")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-3 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                  >
                    <span>Reject</span>
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      ) : null}

      {/* Tab 3: Profile Reports */}
      {tab === "reports" ? (
        <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
          {reports.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">
              No public profile reports submitted yet.
            </p>
          ) : (
            reports.map((r) => (
              <article
                key={r.id}
                className="space-y-2.5 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900">
                      Reported Card: <code>/p/{r.reportedSlug}</code> · Reason:{" "}
                      <span className="text-red-700 uppercase">{r.reason}</span>
                    </p>
                    <p className="text-[11px] text-gray-500">
                      Submitted {new Date(r.createdAt).toLocaleString()}
                      {r.reporterEmail ? ` by ${r.reporterEmail}` : ""}
                    </p>
                  </div>
                  <span className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase">
                    {r.status.replace("_", " ")}
                  </span>
                </div>
                {r.details ? (
                  <p className="rounded-lg bg-white p-2.5 text-gray-700">
                    {r.details}
                  </p>
                ) : null}
                <input
                  type="text"
                  value={reportNotes[r.id] ?? r.moderatorNotes ?? ""}
                  onChange={(e) =>
                    setReportNotes((prev) => ({
                      ...prev,
                      [r.id]: e.target.value,
                    }))
                  }
                  placeholder="Moderation notes..."
                  className="h-8 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleModerateReport(r.id, "dismissed", "none")}
                    className="h-8 rounded-lg border border-gray-200 bg-white px-3 text-[11px] font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      handleModerateReport(r.id, "action_taken", "hide_public_card")
                    }
                    className="h-8 rounded-lg border border-amber-200 bg-amber-50 px-3 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Hide Public Card
                  </button>
                  {r.reportedUserId ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        handleModerateReport(
                          r.id,
                          "action_taken",
                          "suspend_account"
                        )
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-600 px-3 text-[11px] font-semibold text-white hover:bg-red-700"
                    >
                      <ShieldAlert className="size-3.5" />
                      <span>Suspend Account</span>
                    </button>
                  ) : null}
                </div>
              </article>
            ))
          )}
        </section>
      ) : null}

      {/* Tab 4: Platform Admin Governance Log */}
      {tab === "audit" ? (
        <section className="space-y-2.5 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
          <p className="text-xs text-gray-500">
            Internal Platform Administration governance actions (separate from
            workspace activity logs, which are deferred from V1).
          </p>
          {initialAdminActions.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">
              No governance actions recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {initialAdminActions.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 bg-[#F9FAFB] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-gray-900">
                      {act.actionType} ·{" "}
                      <span className="font-normal text-gray-600">
                        {act.targetType} ({act.targetId.slice(0, 8)}…)
                      </span>
                    </p>
                  </div>
                  <span className="text-[11px] text-gray-500">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </DashboardToolShell>
  );
}
