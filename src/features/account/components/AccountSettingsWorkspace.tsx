"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Info, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import {
  cancelAccountLifecycleAction,
  changePasswordAction,
  requestAccountLifecycleAction,
} from "../account.actions";
import type { AccountLifecycleRequestSummary } from "../account.queries";

type AccountSettingsWorkspaceProps = {
  profile: UserProfileBundle;
  initialRequests: AccountLifecycleRequestSummary[];
  tablesReady: boolean;
};

export function AccountSettingsWorkspace({
  profile,
  initialRequests,
  tablesReady,
}: AccountSettingsWorkspaceProps) {
  const [requests, setRequests] =
    useState<AccountLifecycleRequestSummary[]>(initialRequests);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwFeedback, setPwFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [lifecycleReason, setLifecycleReason] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [lifecycleFeedback, setLifecycleFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeRequest =
    requests.find((r) => r.status === "active" || r.status === "requested") ??
    null;

  const handlePasswordChange = (event: React.FormEvent) => {
    event.preventDefault();
    setPwFeedback(null);
    if (newPassword !== confirmPassword) {
      setPwFeedback({ type: "error", text: "New passwords do not match." });
      return;
    }
    startTransition(async () => {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
      });
      setPwFeedback({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
      if (res.ok) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    });
  };

  const handleLifecycleRequest = (requestType: "deactivation" | "deletion") => {
    setLifecycleFeedback(null);
    if (requestType === "deletion" && deleteConfirmText.trim() !== "DELETE") {
      setLifecycleFeedback({
        type: "error",
        text: 'Type "DELETE" to confirm permanent account deletion request.',
      });
      return;
    }
    startTransition(async () => {
      const res = await requestAccountLifecycleAction({
        requestType,
        reason: lifecycleReason,
      });
      if (!res.ok) {
        setLifecycleFeedback({ type: "error", text: res.message });
        return;
      }
      if (res.id) {
        setRequests((prev) => [
          {
            id: res.id!,
            requestType,
            reason: lifecycleReason.trim() || null,
            status: "active",
            requestedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      setLifecycleReason("");
      setDeleteConfirmText("");
      setLifecycleFeedback({ type: "success", text: res.message });
    });
  };

  const handleCancelRequest = (id: string) => {
    setLifecycleFeedback(null);
    startTransition(async () => {
      const res = await cancelAccountLifecycleAction(id);
      if (res.ok) {
        setRequests((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: "cancelled" } : r))
        );
      }
      setLifecycleFeedback({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Account & Security"
      subtitle="Change your password and manage temporary deactivation or permanent account deletion."
      activeNav="settings"
    >
      <div className="max-w-3xl space-y-6">
        {/* Change Password */}
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center gap-2.5">
            <KeyRound className="size-4 text-[#335CFF]" />
            <h3 className="text-sm font-semibold text-gray-900">
              Change Password
            </h3>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-3">
            <div>
              <label
                htmlFor="current-pw"
                className="text-xs font-medium text-gray-700"
              >
                Current Password
              </label>
              <input
                id="current-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-pw"
                  className="text-xs font-medium text-gray-700"
                >
                  New Password (8+ chars, upper, lower &amp; number)
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                />
              </div>
              <div>
                <label
                  htmlFor="confirm-pw"
                  className="text-xs font-medium text-gray-700"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm-pw"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                />
              </div>
            </div>

            {pwFeedback ? (
              <p
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  pwFeedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {pwFeedback.text}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center rounded-lg bg-[#335CFF] px-4 text-xs font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
            >
              {isPending ? "Updating..." : "Update Password"}
            </button>
          </form>
        </section>

        {/* Active Session Policy Note */}
        <section className="flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-xs text-blue-950">
          <Info className="mt-0.5 size-4 shrink-0 text-[#335CFF]" />
          <p>
            <strong>Session management:</strong> Signed in as{" "}
            <code>{profile.authEmail}</code>. Use <strong>Sign Out</strong> in
            the sidebar to end this session. Multi-device &ldquo;Logout from All
            Devices&rdquo; is scheduled for a future release after V1.
          </p>
        </section>

        {/* Account Deactivation & Deletion */}
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-gray-900">
              Account Deactivation &amp; Deletion
            </h3>
          </div>

          {!tablesReady ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Account lifecycle controls require applying the latest V1 database
              migration.
            </p>
          ) : null}

          {activeRequest ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <p className="font-semibold">
                Active{" "}
                {activeRequest.requestType === "deactivation"
                  ? "Temporary Deactivation"
                  : "Permanent Deletion Request"}
              </p>
              <p className="mt-1">
                Requested on{" "}
                {new Date(activeRequest.requestedAt).toLocaleString()}.
              </p>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleCancelRequest(activeRequest.id)}
                className="mt-3 inline-flex h-8 items-center gap-1 rounded-lg bg-white px-3 text-xs font-semibold text-gray-800 shadow-2xs hover:bg-gray-50"
              >
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>Cancel Request &amp; Reactivate Account</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="lifecycle-reason"
                  className="text-xs font-medium text-gray-700"
                >
                  Reason (optional)
                </label>
                <input
                  id="lifecycle-reason"
                  type="text"
                  maxLength={500}
                  value={lifecycleReason}
                  onChange={(e) => setLifecycleReason(e.target.value)}
                  placeholder="Optional feedback..."
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs text-gray-800"
                />
              </div>

              <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-4 text-xs">
                <p className="font-semibold text-gray-900">
                  Temporary Account Deactivation
                </p>
                <p className="mt-1 text-gray-600">
                  Hides your public digital business card while preserving all
                  contacts, Smart Notes, and workspaces so you can reactivate
                  anytime.
                </p>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleLifecycleRequest("deactivation")}
                  className="mt-3 inline-flex h-8 items-center rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Deactivate Account Temporarily
                </button>
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50/40 p-4 text-xs">
                <p className="font-semibold text-red-800">
                  Permanent Account Deletion
                </p>
                <p className="mt-1 leading-relaxed text-red-900/80">
                  Records a permanent deletion request for your personal account
                  (subject to Founder data-retention policy). Deleting your
                  account <strong>never deletes</strong> invited workspace
                  members&apos; separate personal Avtive accounts.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label='Type "DELETE" to confirm permanent account deletion'
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder='Type "DELETE" to confirm'
                    className="h-8 w-44 rounded-lg border border-red-200 bg-white px-2.5 text-xs text-gray-800"
                  />
                  <button
                    type="button"
                    disabled={isPending || deleteConfirmText.trim() !== "DELETE"}
                    onClick={() => handleLifecycleRequest("deletion")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <Trash2 className="size-3.5" />
                    <span>Request Permanent Deletion</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {lifecycleFeedback ? (
            <p
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs ${
                lifecycleFeedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {lifecycleFeedback.text}
            </p>
          ) : null}
        </section>
      </div>
    </DashboardToolShell>
  );
}
