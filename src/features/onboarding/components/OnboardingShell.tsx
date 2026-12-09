"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { BackButton } from "@/features/auth/components/BackButton";
import { LanguageSelector } from "@/features/auth/components/LanguageSelector";
import type { OnboardingStep } from "../onboarding.types";
import { OnboardingStepper } from "./OnboardingStepper";

type OnboardingShellProps = {
  currentStep: OnboardingStep;
  initial: string;
  fullName: string;
  avatarUrl?: string | null;
  backFallbackHref?: string;
  children: ReactNode;
};

/**
 * Shared header, stepper, back navigation, and language footer for onboarding steps.
 */
export function OnboardingShell({
  currentStep,
  initial,
  fullName,
  avatarUrl,
  backFallbackHref = "/onboarding/welcome",
  children,
}: OnboardingShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F9FAFB]">
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:flex-nowrap sm:px-8 sm:py-4">
          <div className="flex items-center">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={fullName}
                className="size-9 rounded-full border border-gray-200 object-cover"
              />
            ) : (
              <div
                aria-label={fullName}
                className="flex size-9 items-center justify-center rounded-full bg-[#335CFF] text-sm font-semibold text-white"
              >
                {initial}
              </div>
            )}
          </div>

          <div className="order-last w-full border-t border-gray-100 pt-2.5 sm:order-none sm:w-auto sm:flex-1 sm:border-0 sm:pt-0">
            <OnboardingStepper currentStep={currentStep} />
          </div>

          <Link
            href="/dashboard"
            aria-label="Skip to dashboard"
            className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="size-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-6 sm:px-8 sm:py-8">
        <div className="mb-6 sm:mb-8">
          <BackButton fallbackHref={backFallbackHref} />
        </div>

        <div className="flex flex-1 flex-col items-center justify-center pb-8">
          {children}
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-[1440px] items-center justify-end px-4 pb-5 sm:px-8 sm:pb-6">
        <LanguageSelector />
      </footer>
    </div>
  );
}
