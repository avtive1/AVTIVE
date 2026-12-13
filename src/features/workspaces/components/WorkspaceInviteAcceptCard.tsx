"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Layers, ShieldAlert } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Button } from "@/components/ui/button";
import { respondToWorkspaceInviteAction } from "../workspaces.actions";
import type { WorkspaceInvitePreview } from "../workspaces.types";

type WorkspaceInviteAcceptCardProps = {
  token: string;
  signedInEmail: string;
  preview: WorkspaceInvitePreview;
};

/**
 * Authenticated workspace invitation acceptance/decline view.
 * Server-side RPC enforces that the signed-in email matches the invitation email.
 */
export function WorkspaceInviteAcceptCard({
  token,
  signedInEmail,
  preview,
}: WorkspaceInviteAcceptCardProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState<"accepted" | "rejected" | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState("");
  const [doneMessage, setDoneMessage] = useState("");

  const handleDecision = async (decision: "accepted" | "rejected") => {
    setErrorMessage("");
    setSubmitting(decision);
    try {
      const res = await respondToWorkspaceInviteAction({ token, decision });
      if (!res.ok) {
        setErrorMessage(res.formError);
        return;
      }
      setDoneMessage(res.message);
      if (decision === "accepted") {
        router.push("/dashboard");
        router.refresh();
      }
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mb-6 flex justify-center">
          <AvtiveLogo href="/dashboard" />
        </div>

        {doneMessage ? (
          <div className="space-y-4">
            <CheckCircle2 className="mx-auto size-10 text-emerald-500" />
            <h1 className="text-lg font-semibold text-gray-900">
              {doneMessage}
            </h1>
            <Button
              asChild
              className="h-10 w-full rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
            >
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
          </div>
        ) : preview.status !== "pending" ? (
          <div className="space-y-4">
            <AlertTriangle className="mx-auto size-10 text-amber-500" />
            <h1 className="text-lg font-semibold text-gray-900">
              Invitation Unavailable
            </h1>
            <p className="text-sm text-gray-500">
              {preview.status === "expired"
                ? "This workspace invitation has expired. Ask the workspace owner to send a fresh invite."
                : preview.status === "revoked"
                  ? "This invitation was revoked by the workspace owner."
                  : preview.status === "accepted" || preview.status === "rejected"
                    ? `This invitation has already been ${preview.status}.`
                    : "We couldn't find an active workspace invitation for this link."}
            </p>
            <Button
              asChild
              variant="outline"
              className="h-10 w-full rounded-xl border-gray-200 text-sm"
            >
              <Link href="/dashboard">Return to Dashboard</Link>
            </Button>
          </div>
        ) : !preview.emailMatches ? (
          <div className="space-y-4">
            <ShieldAlert className="mx-auto size-10 text-amber-500" />
            <h1 className="text-lg font-semibold text-gray-900">
              Different Account Required
            </h1>
            <p className="text-sm text-gray-600">
              You are signed in as{" "}
              <span className="font-semibold text-gray-900">
                {signedInEmail}
              </span>
              , which does not match the email address this invitation to{" "}
              <span className="font-semibold text-gray-900">
                {preview.workspaceName}
              </span>{" "}
              was issued to. Sign in with the invited account to accept.
            </p>
            <Button
              asChild
              variant="outline"
              className="h-10 w-full rounded-xl border-gray-200 text-sm"
            >
              <Link href="/dashboard">Back to Dashboard</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-blue-50 text-[#335CFF]">
              <Layers className="size-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">
                Join {preview.workspaceName}
              </h1>
              {preview.workspaceDescription ? (
                <p className="mt-1 text-sm text-gray-500">
                  {preview.workspaceDescription}
                </p>
              ) : null}
              <p className="mt-2 text-xs font-medium text-gray-600">
                Permission level:{" "}
                <span className="rounded-full bg-blue-50 px-2 py-0.5 font-semibold text-[#335CFF] capitalize">
                  {preview.role}
                </span>
              </p>
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {errorMessage}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting !== null}
                onClick={() => void handleDecision("rejected")}
                className="h-10 rounded-xl border-gray-200 text-sm font-medium text-gray-700"
              >
                {submitting === "rejected" ? "Declining..." : "Decline"}
              </Button>
              <Button
                type="button"
                disabled={submitting !== null}
                onClick={() => void handleDecision("accepted")}
                className="h-10 rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
              >
                {submitting === "accepted" ? "Joining..." : "Accept Invitation"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
