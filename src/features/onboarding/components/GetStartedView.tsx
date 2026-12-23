"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LinkedInImportModal } from "./LinkedInImportModal";
import { OnboardingShell } from "./OnboardingShell";
import { ResumeUploadModal } from "./ResumeUploadModal";

type GetStartedViewProps = {
  userId: string;
  fullName: string;
  firstName: string;
  initial: string;
  avatarUrl?: string | null;
  linkedinUrl?: string;
  initialModal?: "resume" | "linkedin" | null;
  nextPath?: string;
};

/**
 * Step 1 onboarding import screen matching Avtive.pdf Page 6 & Document 4 (1) Page 7.
 */
export function GetStartedView({
  userId,
  fullName,
  firstName,
  initial,
  avatarUrl,
  linkedinUrl = "",
  initialModal = null,
  nextPath = "",
}: GetStartedViewProps) {
  const router = useRouter();
  const [resumeOpen, setResumeOpen] = useState(initialModal === "resume");
  const [linkedInOpen, setLinkedInOpen] = useState(initialModal === "linkedin");
  const [enteringManually, setEnteringManually] = useState(false);

  const manualHref = nextPath
    ? `/onboarding/style?source=manual&next=${encodeURIComponent(nextPath)}`
    : "/onboarding/style?source=manual";

  const handleEnterManually = () => {
    setEnteringManually(true);
    router.push(manualHref);
  };

  return (
    <OnboardingShell
      currentStep={1}
      initial={initial}
      fullName={fullName}
      avatarUrl={avatarUrl}
      backFallbackHref="/onboarding/welcome"
    >
      <div className="flex w-full max-w-[540px] flex-col items-center">
        <div className="w-full text-left">
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 sm:text-4xl">
            Welcome <span className="text-[#FB8C24]">{firstName}!</span>
          </h1>
          <p className="mt-2 text-sm text-gray-500 sm:text-base">
            Import your details or enter them manually to set up your card.
          </p>
        </div>

        <div className="my-10 grid w-full grid-cols-1 items-center gap-8 sm:my-12 sm:grid-cols-[1fr_1px_1fr] sm:gap-0">
          <div className="flex flex-col items-center px-4 text-center">
            <div className="mb-3 flex size-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 shadow-2xs">
              <Upload className="size-4" />
            </div>
            <span className="text-[11px] font-medium tracking-wider text-gray-400 uppercase">
              RESUME
            </span>
            <p className="mt-1 text-sm font-semibold text-gray-900">
              Upload your Resume
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={enteringManually}
              onClick={() => setResumeOpen(true)}
              className="mt-3 h-10 min-w-[110px] rounded-lg border-gray-200 bg-white px-4 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Upload
            </Button>
          </div>

          <div
            aria-hidden="true"
            className="hidden h-24 w-px bg-gray-200 sm:block"
          />

          <div className="flex flex-col items-center px-4 text-center">
            <div className="mb-3 flex size-10 items-center justify-center rounded-full border border-gray-200 bg-white shadow-2xs">
              <span className="flex size-5 items-center justify-center rounded-sm bg-[#0A66C2] text-[11px] font-bold text-white">
                in
              </span>
            </div>
            <span className="text-[11px] font-medium tracking-wider text-gray-400 uppercase">
              LINKEDIN
            </span>
            <p className="mt-1 text-sm font-semibold text-gray-900">
              Import from LinkedIn
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={enteringManually}
              onClick={() => setLinkedInOpen(true)}
              className="mt-3 h-10 min-w-[110px] rounded-lg border-gray-200 bg-white px-4 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Link
            </Button>
          </div>
        </div>

        <Button
          type="button"
          disabled={enteringManually}
          onClick={handleEnterManually}
          className="h-11 w-full max-w-[300px] gap-2 rounded-lg bg-[#335CFF] text-sm font-semibold text-white shadow-xs hover:bg-[#294EE0]"
        >
          {enteringManually ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>Opening...</span>
            </>
          ) : (
            <span>Enter Manually</span>
          )}
        </Button>
      </div>

      <ResumeUploadModal
        open={resumeOpen}
        onOpenChange={setResumeOpen}
        userId={userId}
        nextPath={nextPath}
      />
      <LinkedInImportModal
        open={linkedInOpen}
        onOpenChange={setLinkedInOpen}
        userId={userId}
        initialUrl={linkedinUrl}
        nextPath={nextPath}
      />
    </OnboardingShell>
  );
}
