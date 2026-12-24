"use client";

import type { ReactNode } from "react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { BackButton } from "@/features/auth/components/BackButton";
import { LanguageSelector } from "@/features/auth/components/LanguageSelector";
import type { OnboardingStep } from "../onboarding.types";
import { OnboardingStepper } from "./OnboardingStepper";

type OnboardingShellProps = {
  currentStep: OnboardingStep;
  initial?: string;
  fullName?: string;
  avatarUrl?: string | null;
  backFallbackHref?: string;
  navigating?: boolean;
  completedSteps?: Partial<Record<OnboardingStep, boolean>>;
  onStepClick?: (step: OnboardingStep) => void;
  source?: string;
  nextPath?: string;
  children: ReactNode;
};

/**
 * Shared header, clickable stepper, back navigation, and language footer for onboarding steps.
 * Displays the canonical official avtive logo (consistent top-left positioning & sizing).
 */
export function OnboardingShell({
  currentStep,
  backFallbackHref = "/onboarding/welcome",
  navigating = false,
  completedSteps,
  onStepClick,
  source = "",
  nextPath = "",
  children,
}: OnboardingShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F9FAFB]">
      {navigating ? (
        <div
          role="progressbar"
          aria-label="Navigating onboarding step"
          className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-blue-100"
        >
          <div className="h-full w-1/2 animate-pulse bg-[#335CFF]" />
        </div>
      ) : null}
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:flex-nowrap sm:px-8 sm:py-4">
          <div className="flex shrink-0 items-center">
            <AvtiveLogo href="/onboarding" />
          </div>

          <div className="order-last w-full border-t border-gray-100 pt-2.5 sm:order-none sm:w-auto sm:flex-1 sm:border-0 sm:pt-0">
            <OnboardingStepper
              currentStep={currentStep}
              completedSteps={completedSteps}
              onStepClick={onStepClick}
              source={source}
              nextPath={nextPath}
            />
          </div>

          <div className="hidden w-[96px] shrink-0 sm:block" aria-hidden="true" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-5 sm:px-8 sm:py-6">
        <div className="mb-4 sm:mb-5">
          <BackButton fallbackHref={backFallbackHref} />
        </div>

        <div className="flex flex-1 flex-col items-center justify-center pb-6">
          {children}
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-[1440px] items-center justify-end px-4 pb-5 sm:px-8 sm:pb-6">
        <LanguageSelector />
      </footer>
    </div>
  );
}
