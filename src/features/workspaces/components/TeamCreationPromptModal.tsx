"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recordTeamPromptChoiceAction } from "@/features/workspaces/workspaces.actions";
import { useModalFocusTrap } from "@/lib/accessibility/use-modal-focus";

type TeamCreationPromptModalProps = {
  open: boolean;
  userId: string;
  onDismissed?: (choice: "team" | "personal") => void;
};

export function getTeamPromptStorageKey(userId: string): string {
  return `avtive_team_prompt_choice:${userId}`;
}

export function hasLocalTeamPromptChoice(userId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem(getTeamPromptStorageKey(userId)));
  } catch {
    return false;
  }
}

/**
 * Shared one-time team workspace creation prompt shown ONLY to users on the
 * `My Team` onboarding path after their individual profile is successfully saved.
 * Persists the decision to Supabase `user_metadata` and mirrors `localStorage`
 * so refreshing or switching devices never shows the popup repeatedly.
 */
export function TeamCreationPromptModal({
  open,
  userId,
  onDismissed,
}: TeamCreationPromptModalProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [submitting, setSubmitting] = useState<"team" | "personal" | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const handleChoice = async (choice: "team" | "personal") => {
    if (submitting) return;
    setSubmitting(choice);
    setErrorMessage("");
    try {
      const res = await recordTeamPromptChoiceAction({ choice });
      if (!res.ok) {
        setErrorMessage(res.formError);
        setSubmitting(null);
        return;
      }
      try {
        window.localStorage.setItem(getTeamPromptStorageKey(userId), choice);
      } catch {
        // Ignore storage errors in restricted environments
      }
      onDismissed?.(choice);
      router.push(choice === "team" ? "/workspaces?create=1" : "/dashboard");
      router.refresh();
    } catch {
      setErrorMessage("Could not save your choice right now. Please try again.");
      setSubmitting(null);
    }
  };

  useModalFocusTrap(open, dialogRef, () => {
    if (!submitting) void handleChoice("personal");
  });

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-workspace-prompt-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#335CFF]">
            <Users className="size-5" />
          </div>
          <button
            type="button"
            disabled={submitting !== null}
            aria-label="Continue with personal account"
            onClick={() => void handleChoice("personal")}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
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
          Your personal profile and digital business card are saved. Create a
          shared workspace to invite teammates with owner approval, or continue
          with your personal account.
        </p>

        {errorMessage ? (
          <p role="alert" className="mt-3 text-xs font-medium text-red-600">
            {errorMessage}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col gap-2.5">
          <Button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleChoice("team")}
            className="h-11 w-full rounded-xl bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0] disabled:opacity-60"
          >
            {submitting === "team" ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" />
                <span>Opening Team Setup...</span>
              </span>
            ) : (
              "Create Team"
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={submitting !== null}
            onClick={() => void handleChoice("personal")}
            className="h-11 w-full rounded-xl border-gray-200 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60"
          >
            {submitting === "personal" ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" />
                <span>Opening Dashboard...</span>
              </span>
            ) : (
              "Continue with Personal Account"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
