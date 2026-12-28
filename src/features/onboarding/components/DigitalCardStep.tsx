"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Pencil,
  QrCode,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardLivePreview } from "@/features/cards/components/CardLivePreview";
import {
  normalizeVCardTheme,
  VCARD_THEME_OPTIONS,
  type VCardThemeId,
} from "@/features/cards/cards.types";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { useModalFocusTrap } from "@/lib/accessibility/use-modal-focus";
import { completeOnboardingCard } from "../onboarding.actions";
import { OnboardingShell } from "./OnboardingShell";

type DigitalCardStepProps = {
  profile: UserProfileBundle;
  nextPath?: string;
};

/**
 * Onboarding Step 4 ("Get Your Digital Card"): displays the user's real saved
 * digital business card with live theme switching, public card preview, honest
 * profile completion checklist, sharing actions, and explicit completion state.
 */
export function DigitalCardStep({
  profile,
  nextPath = "",
}: DigitalCardStepProps) {
  const router = useRouter();
  const [selectedTheme, setSelectedTheme] = useState<VCardThemeId>(
    normalizeVCardTheme(profile.card.vcardTheme)
  );
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [teamPromptOpen, setTeamPromptOpen] = useState(false);
  const teamPromptRef = useRef<HTMLDivElement | null>(null);
  const teamPromptStorageKey = `avtive_team_prompt_choice:${profile.userId}`;

  const hasSavedTeamPromptChoice = (): boolean => {
    try {
      return Boolean(window.localStorage.getItem(teamPromptStorageKey));
    } catch {
      return false;
    }
  };

  const handleChooseTeamPrompt = (choice: "team" | "personal") => {
    try {
      window.localStorage.setItem(teamPromptStorageKey, choice);
    } catch {
      // Ignore storage errors in restricted environments
    }
    setTeamPromptOpen(false);
    router.push(choice === "team" ? "/workspaces?create=1" : "/dashboard");
    router.refresh();
  };

  useModalFocusTrap(teamPromptOpen, teamPromptRef, () => {
    handleChooseTeamPrompt("personal");
  });

  const liveCard = useMemo(
    () => ({
      ...profile.card,
      vcardTheme: selectedTheme,
    }),
    [profile.card, selectedTheme]
  );

  const publicPath = profile.card.usernameSlug
    ? `/p/${profile.card.usernameSlug}`
    : "";

  const handleCopyPublicUrl = async () => {
    if (!publicPath) return;
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}${publicPath}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const resolveDestination = (): string => {
    const safeProp = nextPath ? sanitizeRedirectPath(nextPath, "") : "";
    if (safeProp) return safeProp;
    try {
      const stored = window.sessionStorage.getItem("avtive_pending_invite_next");
      const safeStored = stored ? sanitizeRedirectPath(stored, "") : "";
      if (safeStored) return safeStored;
    } catch {
      // Ignore storage errors
    }
    return "/dashboard";
  };

  const handleFinish = async (customDestination?: string) => {
    setSaving(true);
    setErrorMessage("");
    try {
      const res = await completeOnboardingCard({ vcardTheme: selectedTheme });
      if (!res.ok) {
        setErrorMessage(res.formError);
        return;
      }

      setCompleted(true);
      const dest = customDestination || resolveDestination();
      if (dest.startsWith("/workspaces/invite/")) {
        try {
          window.sessionStorage.removeItem("avtive_pending_invite_next");
        } catch {
          // Ignore storage cleanup errors
        }
      }

      // Show one-time team workspace creation popup after individual profile completion
      if (
        !customDestination &&
        !dest.startsWith("/workspaces/invite/") &&
        !hasSavedTeamPromptChoice()
      ) {
        setTeamPromptOpen(true);
        return;
      }

      router.push(dest);
      router.refresh();
    } catch {
      setErrorMessage("Unable to finalize your digital card right now.");
    } finally {
      setSaving(false);
    }
  };

  const hasInviteReturn = Boolean(
    nextPath && sanitizeRedirectPath(nextPath, "").startsWith("/workspaces/invite/")
  );
  const isTeamSetupIntent = !hasInviteReturn && profile.accountType === "team";

  return (
    <OnboardingShell
      currentStep={4}
      initial={profile.initial}
      fullName={profile.card.name}
      avatarUrl={profile.card.avatarUrl}
      backFallbackHref="/onboarding/details"
    >
      <div className="w-full max-w-[960px]">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <Sparkles className="size-3.5" />
              <span>Step 4 of 4 · Review &amp; Save Your Digital Card</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[28px]">
              Your Digital Business Card Is Ready
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Review your card, try any Free-Beta theme, preview how contacts
              see it publicly, or head straight to your dashboard.
            </p>
          </div>
          <Link
            href={
              nextPath
                ? `/onboarding/details?next=${encodeURIComponent(nextPath)}`
                : "/onboarding/details"
            }
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-gray-200 bg-white px-3.5 text-xs font-medium text-gray-700 hover:bg-gray-50 sm:self-auto"
          >
            <Pencil className="size-3.5" />
            <span>Edit Details</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Complete Live Digital Card Preview */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
                  Digital Card Preview
                </p>
                {publicPath ? (
                  <a
                    href={publicPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#335CFF] hover:underline"
                  >
                    <span>Preview Public View</span>
                    <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </div>
              <div className="mx-auto max-w-[320px]">
                <CardLivePreview card={liveCard} />
              </div>
            </div>
          </div>

          {/* Right Controls: Quick Theme Switch, Completion Checklist, Share & Finish */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
              <h2 className="text-sm font-semibold text-gray-900">
                Card Theme (Free Beta)
              </h2>
              <p className="mt-0.5 text-xs text-gray-500">
                Switching themes updates your preview immediately without
                altering your profile data.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {VCARD_THEME_OPTIONS.map((option) => {
                  const active = selectedTheme === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedTheme(option.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all ${
                        active
                          ? "border-[#335CFF] bg-blue-50/40 text-[#335CFF] ring-1 ring-[#335CFF]"
                          : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                      }`}
                    >
                      <span className="truncate">{option.label}</span>
                      {active ? <Check className="size-3.5 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Honest Profile Completion Status (never conflated with Verification) */}
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">
                    Profile Completion
                  </h2>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {profile.profileCompletionPercent >= 100
                      ? "All required profile fields are complete. You can apply for Identity Verification anytime from your dashboard."
                      : `Your profile is ${profile.profileCompletionPercent}% complete. Complete remaining fields anytime from Profile Settings.`}
                  </p>
                </div>
                <Badge
                  variant={
                    profile.profileCompletionPercent >= 100 ? "success" : "warning"
                  }
                  size="sm"
                >
                  {profile.profileCompletionPercent}%
                </Badge>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    profile.profileCompletionPercent >= 100
                      ? "bg-[#1FC16B]"
                      : profile.profileCompletionPercent >= 50
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                  style={{ width: `${profile.profileCompletionPercent}%` }}
                />
              </div>
              {profile.profileCompletionPercent < 100 &&
              profile.nextIncompleteProfileLabel ? (
                <p className="mt-2 text-xs text-gray-600">
                  Next recommended step:{" "}
                  <span className="font-medium text-gray-900">
                    {profile.nextIncompleteProfileLabel}
                  </span>
                </p>
              ) : null}
            </div>

            {/* Sharing Quick Actions */}
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
              <h2 className="text-sm font-semibold text-gray-900">
                Ready to Share
              </h2>
              <p className="mt-0.5 text-xs text-gray-500">
                Share your public profile link now or customize your QR code,
                NFC sticker, event badge, and email signature next.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {publicPath ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopyPublicUrl()}
                    className="h-9 rounded-lg text-xs"
                  >
                    {copied ? (
                      <>
                        <Check className="size-3.5 text-emerald-600" />
                        <span>Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" />
                        <span>Copy Public Card Link</span>
                      </>
                    )}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleFinish("/sharing/qr-code")}
                  className="h-9 rounded-lg text-xs"
                >
                  <QrCode className="size-3.5" />
                  <span>Save &amp; Continue to Sharing</span>
                </Button>
              </div>
            </div>

            {errorMessage ? (
              <Alert variant="error" className="text-xs">
                {errorMessage}
              </Alert>
            ) : null}

            {completed ? (
              <Alert variant="success" className="flex items-center gap-2 text-xs">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                <span>
                  Digital card saved! Opening your Avtive workspace...
                </span>
              </Alert>
            ) : null}

              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/onboarding/style"
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-gray-200 bg-white px-5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Change Style
                </Link>
                {isTeamSetupIntent ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void handleFinish("/dashboard")}
                    className="h-11 rounded-lg border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Go to Dashboard
                  </Button>
                ) : null}
              </div>
              <Button
                type="button"
                disabled={saving}
                onClick={() =>
                  void handleFinish(
                    isTeamSetupIntent ? "/workspaces?create=1" : undefined
                  )
                }
                className="h-11 rounded-lg bg-[#335CFF] px-6 text-sm font-semibold text-white hover:bg-[#294EE0]"
              >
                <span>
                  {saving
                    ? "Saving Card..."
                    : hasInviteReturn
                      ? "Save Card & Return to Workspace Invitation"
                      : isTeamSetupIntent
                        ? "Save Card & Set Up Team Workspace"
                        : "Save Card & Go to Dashboard"}
                </span>
                <ArrowRight className="size-4" />
              </Button>
            </div>
            {isTeamSetupIntent ? (
              <p className="text-xs text-gray-500">
                Your Personal Workspace and digital card stay saved separately.
                Next, create your Team Workspace using Avtive&apos;s workspace setup.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {teamPromptOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="team-workspace-prompt-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
        >
          <div
            ref={teamPromptRef}
            tabIndex={-1}
            className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl focus:outline-none"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#335CFF]">
                <Users className="size-5" />
              </div>
              <button
                type="button"
                aria-label="Continue with personal account"
                onClick={() => handleChooseTeamPrompt("personal")}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <h2
              id="team-workspace-prompt-title"
              className="mt-4 text-lg font-semibold text-gray-900"
            >
              Would you like to create a team workspace?
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-gray-500">
              Your personal profile and digital card are saved. Create a shared
              workspace to invite teammates with owner approval, or continue
              with your personal account.
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <Button
                type="button"
                onClick={() => handleChooseTeamPrompt("team")}
                className="h-11 w-full rounded-xl bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
              >
                Create Team
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleChooseTeamPrompt("personal")}
                className="h-11 w-full rounded-xl border-gray-200 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50"
              >
                Continue with Personal Account
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </OnboardingShell>
  );
}
