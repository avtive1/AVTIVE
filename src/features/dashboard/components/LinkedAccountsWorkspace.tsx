"use client";

import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Lock,
  Unlink,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  statusBanner?: { type: "success" | "error"; text: string } | null;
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
  } | null>(statusBanner ?? null);
  const [isPending, startTransition] = useTransition();

  const [prevInitialAccounts, setPrevInitialAccounts] =
    useState(initialAccounts);
  if (prevInitialAccounts !== initialAccounts) {
    setPrevInitialAccounts(initialAccounts);
    setAccounts(initialAccounts);
  }

  const [prevStatusBanner, setPrevStatusBanner] = useState(statusBanner);
  if (prevStatusBanner !== statusBanner) {
    setPrevStatusBanner(statusBanner);
    if (statusBanner) {
      setFeedback(statusBanner);
    }
  }

  const handleDisconnect = (provider: LinkedPlatformId) => {
    setFeedback(null);
    startTransition(async () => {
      try {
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
      } catch {
        setFeedback({
          type: "error",
          text: "Could not disconnect account right now. Please try again.",
        });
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
        <Alert variant="warning" className="mb-5 text-xs">
          External OAuth linked account tables are not available in Supabase
          yet. Supabase Auth identities (such as Google) already reflect live
          verified status below.
        </Alert>
      ) : null}

      {feedback ? (
        <Alert
          variant={feedback.type === "success" ? "success" : "warning"}
          className="mb-5 text-xs"
        >
          {feedback.text}
        </Alert>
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
                  <Badge variant="success" size="sm">
                    <CheckCircle2 className="size-3" />
                    <span>Connected</span>
                  </Badge>
                ) : (
                  <Badge variant="default" size="sm">
                    Not connected
                  </Badge>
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
                  <Button asChild size="lg" className="text-xs">
                    <a
                      href={account.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>Open {account.label}</span>
                      <ExternalLink className="size-3.5" />
                    </a>
                  </Button>

                  {account.canDisconnect ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      disabled={isPending}
                      onClick={() => handleDisconnect(account.provider)}
                      className="text-xs hover:bg-red-50 hover:text-red-700"
                    >
                      <Unlink className="size-3.5" />
                      <span>Disconnect</span>
                    </Button>
                  ) : (
                    <span className="text-[11px] text-gray-400">
                      Primary sign-in identity
                    </span>
                  )}
                </>
              ) : account.oauthConfigured ? (
                <Button asChild size="lg" className="px-4 text-xs">
                  <a href={`/api/linked-accounts/${account.provider}/connect`}>
                    Connect {account.label}
                  </a>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled
                  className="px-4 text-xs"
                >
                  OAuth Not Configured
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
    </DashboardToolShell>
  );
}
