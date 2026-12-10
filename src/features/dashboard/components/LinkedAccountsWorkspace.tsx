"use client";

import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Lock,
  Unlink,
} from "lucide-react";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { disconnectLinkedAccountAction } from "../integrations.actions";
import type {
  LinkedAccountDisplay,
  LinkedPlatformId,
  NotificationRecord,
} from "../integrations.types";
import { DashboardToolShell } from "./DashboardToolShell";

type LinkedAccountsWorkspaceProps = {
  profile: UserProfileBundle;
  initialAccounts: LinkedAccountDisplay[];
  tablesReady: boolean;
  notifications: NotificationRecord[];
  statusBanner?: string | null;
};

/**
 * Feature 6: Linked Accounts — Displays strictly verified OAuth account statuses,
 * supports connecting authorized providers, opening connected platforms directly,
 * and disconnecting linked accounts safely (keeping tokens strictly server-side).
 */
export function LinkedAccountsWorkspace({
  profile,
  initialAccounts,
  tablesReady,
  notifications,
  statusBanner,
}: LinkedAccountsWorkspaceProps) {
  const [accounts, setAccounts] =
    useState<LinkedAccountDisplay[]>(initialAccounts);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(
    statusBanner
      ? {
          type: statusBanner.toLowerCase().includes("connected")
            ? "success"
            : "error",
          text: statusBanner,
        }
      : null
  );
  const [isPending, startTransition] = useTransition();

  const handleDisconnect = (provider: LinkedPlatformId) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await disconnectLinkedAccountAction(provider);
      if (result.ok) {
        setAccounts((prev) =>
          prev.map((acc) =>
            acc.provider === provider
              ? {
                  ...acc,
                  connected: false,
                  verifiedSource: null,
                  accountHandle: null,
                  connectedAt: null,
                  canDisconnect: false,
                }
              : acc
          )
        );
        setFeedback({ type: "success", text: result.message });
      } else {
        setFeedback({ type: "error", text: result.message });
      }
    });
  };

  return (
    <DashboardToolShell
      profile={profile}
      notifications={notifications}
      title="Linked Accounts"
      subtitle="Connect verified external platforms via OAuth. Clicking any connected platform opens it directly; tokens stay encrypted server-side."
      badge={`${accounts.filter((a) => a.connected).length} Verified`}
    >
      {!tablesReady ? (
        <div
          role="status"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Stage 5 SQL migration (
          <code>20261210102522_individual_dashboard_integrations.sql</code>) is
          awaiting remote push approval for external OAuth token storage.
          Supabase Auth identities (such as Google) already reflect live
          verified status below.
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={`mb-5 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {accounts.map((account) => (
          <article
            key={account.provider}
            className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-gray-100 text-gray-800">
                    <Link2 className="size-5 text-[#335CFF]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                      {account.label}
                    </h3>
                    <p className="text-xs text-gray-500">
                      {account.connected && account.accountHandle
                        ? account.accountHandle
                        : account.description}
                    </p>
                  </div>
                </div>

                {account.connected ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="size-3" />
                    <span>Connected</span>
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-medium text-gray-500">
                    Not connected
                  </span>
                )}
              </div>

              {!account.connected && !account.oauthConfigured ? (
                <p className="mt-3 rounded-lg border border-gray-100 bg-[#F9FAFB] px-3 py-2 text-[11px] text-gray-500">
                  <Lock className="mr-1 inline size-3 text-gray-400" />
                  Awaiting OAuth server credentials:{" "}
                  <code>{account.missingEnvVars.join(", ")}</code>
                </p>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3.5">
              {account.connected ? (
                <>
                  <a
                    href={account.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#335CFF] px-3.5 text-xs font-medium text-white hover:bg-[#294EE0]"
                  >
                    <span>Open {account.label}</span>
                    <ExternalLink className="size-3.5" />
                  </a>

                  {account.canDisconnect ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDisconnect(account.provider)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                    >
                      <Unlink className="size-3.5" />
                      <span>Disconnect</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-gray-400">
                      Primary sign-in identity
                    </span>
                  )}
                </>
              ) : account.oauthConfigured ? (
                <a
                  href={`/api/linked-accounts/${account.provider}/connect`}
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-[#335CFF] px-4 text-xs font-medium text-white hover:bg-[#294EE0]"
                >
                  Connect {account.label}
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex h-9 cursor-not-allowed items-center justify-center rounded-lg border border-gray-200 bg-gray-50 px-4 text-xs font-medium text-gray-400"
                >
                  OAuth Not Configured
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </DashboardToolShell>
  );
}
