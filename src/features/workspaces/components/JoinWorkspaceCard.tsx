"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  UserCheck,
  XCircle,
} from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { submitWorkspaceJoinRequestAction } from "../workspaces.actions";
import type { WorkspaceShareJoinPreview } from "../workspaces.types";

type JoinWorkspaceCardProps = {
  token: string;
  preview: WorkspaceShareJoinPreview;
};

/**
 * Public recipient experience for email-less shareable workspace invitation links
 * (`/join-workspace/[token]`). Never grants automatic membership; every join
 * requires explicit Owner/Admin approval.
 */
export function JoinWorkspaceCard({ token, preview }: JoinWorkspaceCardProps) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const returnPath = `/join-workspace/${encodeURIComponent(token)}`;
  // Bypass /signup account-type selection for valid workspace invitation links
  const signupHref = `/register?next=${encodeURIComponent(returnPath)}`;
  const loginHref = `/login?next=${encodeURIComponent(returnPath)}`;
  const onboardingHref = `/onboarding/details?next=${encodeURIComponent(returnPath)}`;

  const persistPendingReturn = () => {
    try {
      window.sessionStorage.setItem("avtive_pending_invite_next", returnPath);
    } catch {
      // Ignore storage errors
    }
  };

  const handleRequestJoin = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage("");
    try {
      const res = await submitWorkspaceJoinRequestAction({
        token,
        message: message.trim() || undefined,
      });
      if (!res.ok) {
        setErrorMessage(res.formError);
        return;
      }
      try {
        window.sessionStorage.removeItem("avtive_pending_invite_next");
      } catch {
        // Ignore storage errors
      }
      setSubmitted(true);
    } catch {
      setErrorMessage("Unable to submit your join request right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const isAuthenticated =
    preview.status !== "not_found" && preview.status !== "unauthenticated";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mb-6 flex justify-center">
          <AvtiveLogo href={isAuthenticated ? "/dashboard" : "/"} />
        </div>

        {preview.status === "not_found" ? (
          <div className="space-y-4">
            <AlertTriangle className="mx-auto size-10 text-amber-500" />
            <h1 className="text-lg font-semibold text-gray-900">
              Invitation Link Unavailable
            </h1>
            <p className="text-sm text-gray-500">
              This workspace invitation link is invalid, expired, or has been
              revoked by the workspace owner. Ask the owner for a new link.
            </p>
            <Button
              asChild
              className="h-10 w-full rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
            >
              <Link href="/">Return Home</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <div className="mx-auto flex size-14 items-center justify-center overflow-hidden rounded-2xl border border-blue-100 bg-blue-50 text-[#335CFF]">
                {preview.workspaceIconUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview.workspaceIconUrl}
                    alt={preview.workspaceName}
                    className="size-full object-cover"
                  />
                ) : (
                  <Layers className="size-6" />
                )}
              </div>
              <div>
                <p className="text-xs font-medium tracking-wide text-[#335CFF] uppercase">
                  Workspace Invitation
                </p>
                <h1 className="mt-1 text-xl font-semibold text-gray-900">
                  {preview.workspaceName}
                </h1>
                {preview.workspaceDescription ? (
                  <p className="mt-1 text-sm text-gray-500">
                    {preview.workspaceDescription}
                  </p>
                ) : null}
              </div>
            </div>

            {submitted || preview.status === "pending_request" ? (
              <div className="space-y-4 rounded-xl border border-emerald-100 bg-emerald-50/70 p-4 text-left">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 size-5 shrink-0 text-emerald-600" />
                  <div className="text-sm text-emerald-950">
                    <p className="font-semibold">Pending Approval</p>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                      Your request has been sent to the workspace owner. You
                      will receive access once your request is approved.
                    </p>
                  </div>
                </div>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 w-full rounded-xl border-emerald-200 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50"
                >
                  <Link href="/dashboard">Go to Your Dashboard</Link>
                </Button>
              </div>
            ) : preview.status === "already_member" ? (
              <div className="space-y-4">
                <CheckCircle2 className="mx-auto size-9 text-emerald-500" />
                <p className="text-sm text-gray-600">
                  You are already a member of{" "}
                  <span className="font-semibold text-gray-900">
                    {preview.workspaceName}
                  </span>
                  .
                </p>
                <Button
                  asChild
                  className="h-10 w-full rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
                >
                  <Link href="/dashboard">Open Dashboard</Link>
                </Button>
              </div>
            ) : preview.status === "rejected_request" ? (
              <div className="space-y-4 rounded-xl border border-red-100 bg-red-50/60 p-4">
                <XCircle className="mx-auto size-8 text-red-500" />
                <p className="text-sm font-semibold text-gray-900">
                  Request Declined
                </p>
                <p className="text-xs leading-relaxed text-gray-600">
                  Your previous request to join {preview.workspaceName} was
                  declined by a workspace administrator. No access has been
                  granted.
                </p>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 w-full rounded-xl border-gray-200 bg-white text-sm"
                >
                  <Link href="/dashboard">Return to Dashboard</Link>
                </Button>
              </div>
            ) : preview.status === "unauthenticated" ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-gray-500">
                  Sign up or log in to request access to this workspace. An
                  owner or admin must approve your request before you join.
                </p>
                <Button
                  asChild
                  onClick={persistPendingReturn}
                  className="h-11 w-full rounded-xl bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
                >
                  <Link href={signupHref}>
                    <span>Sign Up to Request Access</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  onClick={persistPendingReturn}
                  className="h-11 w-full rounded-xl border-gray-200 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50"
                >
                  <Link href={loginHref}>Log In</Link>
                </Button>
              </div>
            ) : preview.status === "needs_profile" ? (
              <div className="space-y-4">
                <UserCheck className="mx-auto size-8 text-[#335CFF]" />
                <p className="text-xs leading-relaxed text-gray-600">
                  Complete your individual profile first. Afterward, you will
                  return here automatically to submit your request to join{" "}
                  <strong>{preview.workspaceName}</strong>.
                </p>
                <Button
                  asChild
                  onClick={persistPendingReturn}
                  className="h-11 w-full rounded-xl bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
                >
                  <Link href={onboardingHref}>
                    <span>Complete Your Profile</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4 text-left">
                <p className="text-center text-sm font-medium text-gray-800">
                  Would you like to request access to this workspace?
                </p>
                <div className="space-y-1.5">
                  <label
                    htmlFor="join-request-message"
                    className="text-xs font-medium text-gray-600"
                  >
                    Optional note for the owner
                  </label>
                  <Textarea
                    id="join-request-message"
                    rows={2}
                    maxLength={300}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Hi, I'd like to join the team..."
                    className="rounded-xl border-gray-200 text-sm"
                  />
                </div>

                {errorMessage ? (
                  <Alert variant="error" className="text-xs">
                    {errorMessage}
                  </Alert>
                ) : null}

                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRequestJoin()}
                  className="h-11 w-full rounded-xl bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0] disabled:opacity-60"
                >
                  {submitting ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin" />
                      <span>Submitting Request...</span>
                    </span>
                  ) : (
                    "Request to Join"
                  )}
                </Button>
                <p className="text-center text-[11px] text-gray-400">
                  Opening this link does not grant access automatically. Your
                  personal profile stays private and separate.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
