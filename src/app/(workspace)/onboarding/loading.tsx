import { Loader2 } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";

/**
 * Shared route-transition loading skeleton for all onboarding App Router pages.
 */
export default function OnboardingLoading() {
  return (
    <div
      className="flex min-h-screen flex-col bg-[#F9FAFB]"
      role="status"
      aria-live="polite"
      aria-label="Loading onboarding step"
    >
      <div className="h-0.5 w-full overflow-hidden bg-blue-100">
        <div className="h-full w-1/3 animate-pulse bg-[#335CFF]" />
      </div>

      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-8 sm:py-4">
          <AvtiveLogo compact href="/onboarding" />
          <div className="hidden h-5 w-64 animate-pulse rounded-full bg-gray-100 sm:block" />
          <div className="hidden w-[96px] sm:block" aria-hidden="true" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col items-center justify-center px-4 py-12 sm:px-8">
        <div className="flex w-full max-w-[460px] flex-col items-center gap-4 rounded-2xl border border-gray-200/80 bg-white p-8 text-center shadow-2xs">
          <span className="flex size-11 items-center justify-center rounded-full bg-[#EBF0FF] text-[#335CFF]">
            <Loader2 className="size-5 animate-spin" />
          </span>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-gray-900">
              Loading next step...
            </p>
            <div className="mx-auto h-2.5 w-48 animate-pulse rounded-full bg-gray-100" />
          </div>
        </div>
      </main>
    </div>
  );
}
