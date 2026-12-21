"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Layers,
  LogOut,
  Mail,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { signOutUser } from "@/features/auth/auth.actions";
import { SocialLoginButtons } from "@/features/auth/components/SocialLoginButtons";
import { respondToWorkspaceInviteAction } from "../workspaces.actions";
import type { WorkspaceInvitePreview, WorkspaceRole } from "../workspaces.types";

type WorkspaceInviteAcceptCardProps = {
  token: string;
  isAuthenticated: boolean;
  signedInEmail: string;
  needsProfileSetup?: boolean;
  preview: WorkspaceInvitePreview;
};

const ROLE_EXPLANATIONS: Record<Exclude<WorkspaceRole, "owner">, string> = {
  admin:
    "Can manage workspace settings, invite or remove members, assign permitted roles, and configure module permissions.",
  manager:
    "Can manage contacts, cards, notes, and follow-ups for their assigned department or team.",
  member:
    "Can manage their own digital card, contacts, Smart Notes, and follow-ups inside this workspace.",
  viewer:
    "Can view only the specific modules or records explicitly shared with them (read-only by default).",
};

const PENDING_INVITE_STORAGE_KEY = "avtive_pending_invite_next";

/**
 * Unified workspace invitation experience supporting unauthenticated invitees
 * (with Login / Create Account / Google Sign-In preserving `?next=`),
 * authenticated email mismatch recovery (Switch Account / Sign Out),
 * progressive Personal Profile Setup return, and secure Accept / Decline.
 */
export function WorkspaceInviteAcceptCard({
  token,
  isAuthenticated,
  signedInEmail,
  needsProfileSetup = false,
  preview,
}: WorkspaceInviteAcceptCardProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState<"accepted" | "rejected" | null>(
    null
  );
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [doneMessage, setDoneMessage] = useState("");

  const invitePath = `/workspaces/invite/${encodeURIComponent(token)}`;
  const invitedEmail =
    preview.status === "pending" ? preview.invitedEmail ?? "" : "";

  const emailQuery = invitedEmail
    ? `&email=${encodeURIComponent(invitedEmail)}`
    : "";
  const loginHref = `/login?next=${encodeURIComponent(invitePath)}${emailQuery}`;
  const registerHref = `/register?next=${encodeURIComponent(invitePath)}${emailQuery}`;
  const onboardingHref = `/onboarding/details?next=${encodeURIComponent(invitePath)}`;

  const persistPendingInvite = () => {
    try {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, invitePath);
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  const clearPendingInvite = () => {
    try {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleDecision = async (decision: "accepted" | "rejected") => {
    setErrorMessage("");
    setSubmitting(decision);
    try {
      const res = await respondToWorkspaceInviteAction({ token, decision });
      if (!res.ok) {
        setErrorMessage(res.formError);
        return;
      }
      clearPendingInvite();
      setDoneMessage(res.message);
      if (decision === "accepted") {
        router.push("/dashboard");
        router.refresh();
      }
    } finally {
      setSubmitting(null);
    }
  };

  const handleSwitchAccount = async () => {
    setSwitchingAccount(true);
    try {
      persistPendingInvite();
      await signOutUser();
      router.push(loginHref);
      router.refresh();
    } finally {
      setSwitchingAccount(false);
    }
  };

  const workspaceHeader =
    preview.status === "pending" ? (
      <div className="space-y-3">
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
            Join {preview.workspaceName}
          </h1>
          {preview.workspaceDescription ? (
            <p className="mt-1 text-sm text-gray-500">
              {preview.workspaceDescription}
            </p>
          ) : null}
        </div>

        <div className="space-y-2 rounded-xl border border-gray-100 bg-[#F9FAFB] p-3.5 text-left text-xs">
          {invitedEmail ? (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-gray-500">
                <Mail className="size-3.5 text-gray-400" />
                Invited email
              </span>
              <span className="truncate font-medium text-gray-900">
                {invitedEmail}
              </span>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <span className="text-gray-500">Assigned role</span>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-[#335CFF] capitalize">
              {preview.role}
              {preview.departmentName ? ` · ${preview.departmentName}` : ""}
            </span>
          </div>

          <p className="border-t border-gray-200/80 pt-2 leading-relaxed text-gray-600">
            {ROLE_EXPLANATIONS[preview.role]} Your Personal Workspace stays
            completely separate and private.
          </p>
        </div>
      </div>
    ) : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mb-6 flex justify-center">
          <AvtiveLogo href={isAuthenticated ? "/dashboard" : "/"} />
        </div>

        {doneMessage ? (
          <div className="space-y-4">
            <CheckCircle2 className="mx-auto size-10 text-emerald-500" />
            <h1 className="text-lg font-semibold text-gray-900">
              {doneMessage}
            </h1>
            <p className="text-xs text-gray-500">
              You can switch between your Personal Workspace and joined
              workspaces anytime from the sidebar selector.
            </p>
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
              {preview.status === "rate_limited"
                ? "Too Many Requests"
                : "Invitation Unavailable"}
            </h1>
            <p className="text-sm text-gray-500">
              {preview.status === "rate_limited"
                ? "Too many invitation lookups from this connection. Please wait a minute and refresh."
                : preview.status === "expired"
                  ? "This workspace invitation has expired. Ask the workspace owner to send a fresh invite."
                  : preview.status === "revoked"
                    ? "This invitation was revoked by the workspace owner."
                    : preview.status === "accepted" ||
                        preview.status === "rejected"
                      ? `This invitation has already been ${preview.status}.`
                      : "We couldn't find an active workspace invitation for this link."}
            </p>
            <div className="flex flex-col gap-2">
              {isAuthenticated ? (
                <Button
                  asChild
                  variant="outline"
                  className="h-10 w-full rounded-xl border-gray-200 text-sm"
                >
                  <Link href="/dashboard">Return to Dashboard</Link>
                </Button>
              ) : (
                <Button
                  asChild
                  className="h-10 w-full rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
                >
                  <Link href="/login">Go to Login</Link>
                </Button>
              )}
            </div>
          </div>
        ) : !isAuthenticated ? (
          <div className="space-y-5">
            {workspaceHeader}

            {errorMessage ? (
              <Alert variant="error" className="text-left text-xs">
                {errorMessage}
              </Alert>
            ) : null}

            <SocialLoginButtons
              onError={setErrorMessage}
              nextPath={invitePath}
            />

            <div className="flex flex-col gap-2.5">
              <Button
                asChild
                onClick={persistPendingInvite}
                className="h-11 w-full rounded-xl bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
              >
                <Link href={loginHref}>
                  <span>Login to Continue</span>
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                onClick={persistPendingInvite}
                className="h-11 w-full rounded-xl border-gray-200 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50"
              >
                <Link href={registerHref}>Create Avtive Account</Link>
              </Button>
            </div>

            <p className="text-xs text-gray-500">
              Use the same normal Avtive account — after signing in or
              registering, you&apos;ll return straight to this invitation.
            </p>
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
              , which does not match{" "}
              {invitedEmail ? (
                <>
                  the invited email{" "}
                  <span className="font-semibold text-gray-900">
                    {invitedEmail}
                  </span>
                </>
              ) : (
                "the email address this invitation was sent to"
              )}{" "}
              for{" "}
              <span className="font-semibold text-gray-900">
                {preview.workspaceName}
              </span>
              .
            </p>
            <div className="flex flex-col gap-2.5">
              <Button
                type="button"
                disabled={switchingAccount}
                onClick={() => void handleSwitchAccount()}
                className="h-10 w-full rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
              >
                <LogOut className="size-4" />
                <span>
                  {switchingAccount
                    ? "Signing out..."
                    : "Switch Account / Sign Out"}
                </span>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-10 w-full rounded-xl border-gray-200 text-sm"
              >
                <Link href="/dashboard">Back to Dashboard</Link>
              </Button>
            </div>
          </div>
        ) : needsProfileSetup ? (
          <div className="space-y-5">
            {workspaceHeader}

            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-left text-xs text-blue-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <UserCheck className="size-4 text-[#335CFF]" />
                <span>Complete your Personal Profile first</span>
              </p>
              <p className="mt-1 leading-relaxed text-blue-800/90">
                Add your role and organization so your teammates recognize you.
                You&apos;ll be brought right back here to accept your invitation
                to <strong>{preview.workspaceName}</strong>.
              </p>
            </div>

            <Button
              asChild
              onClick={persistPendingInvite}
              className="h-11 w-full rounded-xl bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
            >
              <Link href={onboardingHref}>
                <span>Complete Personal Profile</span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            {workspaceHeader}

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
