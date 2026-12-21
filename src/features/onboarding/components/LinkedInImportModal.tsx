"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Info, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveLinkedInUrl } from "../onboarding.actions";
import { linkedinUrlSchema } from "../onboarding.schemas";
import { clearPendingResumeDraft } from "../resume-draft";
import { OnboardingModalShell } from "./OnboardingModalShell";

type LinkedInImportModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId?: string;
  initialUrl?: string;
  nextPath?: string;
};

/**
 * LinkedIn profile link modal matching Avtive.pdf Page 34.
 * Strictly validates LinkedIn profile URLs and clearly explains that automated
 * profile data import is unavailable without an authorized LinkedIn API integration.
 */
export function LinkedInImportModal({
  open,
  onOpenChange,
  userId,
  initialUrl = "",
  nextPath = "",
}: LinkedInImportModalProps) {
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [prevInitialUrl, setPrevInitialUrl] = useState(initialUrl);
  if (prevInitialUrl !== initialUrl) {
    setPrevInitialUrl(initialUrl);
    setUrl(initialUrl);
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage("");

    const parsed = linkedinUrlSchema.safeParse(url);
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ??
          "Please enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-name)."
      );
      return;
    }

    setLoading(true);
    try {
      const result = await saveLinkedInUrl(parsed.data);
      if (!result.ok) {
        setErrorMessage(result.formError);
        return;
      }

      clearPendingResumeDraft(userId);
      onOpenChange(false);
      const targetUrl = nextPath
        ? `${result.redirectTo}${result.redirectTo.includes("?") ? "&" : "?"}next=${encodeURIComponent(nextPath)}`
        : result.redirectTo;
      router.push(targetUrl);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <OnboardingModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="Add LinkedIn Profile"
      description="Save your LinkedIn profile URL and complete your card details"
      icon={
        <span className="flex size-7 items-center justify-center rounded-sm bg-[#0A66C2] text-xs font-bold text-white">
          in
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Label
              htmlFor="linkedin-import-url"
              className="text-xs font-medium text-gray-800"
            >
              LinkedIn Profile URL
            </Label>
            <span
              title="Paste your LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-name)"
              className="text-gray-400"
            >
              <Info className="size-3.5" />
            </span>
          </div>

          <div className="relative">
            <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
            <Input
              id="linkedin-import-url"
              type="url"
              maxLength={250}
              placeholder="https://www.linkedin.com/in/your-name"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (errorMessage) setErrorMessage("");
              }}
              aria-invalid={Boolean(errorMessage)}
              className={`h-11 rounded-lg bg-white pr-3 pl-9 text-sm ${
                errorMessage
                  ? "border-red-500 focus-visible:ring-red-200"
                  : "border-gray-200 focus-visible:ring-blue-100"
              }`}
            />
          </div>

          {errorMessage ? (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errorMessage}
            </p>
          ) : null}
        </div>

        <p className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs text-blue-800">
          Automated LinkedIn profile import is not enabled in this environment. Continuing saves your validated LinkedIn URL to your card and opens the details form so you can fill in your role, company, and skills manually.
        </p>

        <Button
          type="submit"
          disabled={loading}
          className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
        >
          {loading ? "Saving Link..." : "Save Link & Continue"}
        </Button>
      </form>
    </OnboardingModalShell>
  );
}
