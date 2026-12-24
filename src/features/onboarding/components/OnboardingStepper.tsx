"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, ChevronRight } from "lucide-react";
import type { OnboardingStep } from "../onboarding.types";

type OnboardingStepperProps = {
  currentStep: OnboardingStep;
  completedSteps?: Partial<Record<OnboardingStep, boolean>>;
  onStepClick?: (step: OnboardingStep) => void;
  source?: string;
  nextPath?: string;
};

function buildStepHref(
  step: OnboardingStep,
  source?: string,
  nextPath?: string
): string {
  const params = new URLSearchParams();
  if (source) params.set("source", source);
  if (nextPath) params.set("next", nextPath);

  if (step === 1) {
    params.set("modal", "resume");
    return `/onboarding?${params.toString()}`;
  }
  const qs = params.toString();
  if (step === 2) {
    return qs ? `/onboarding/style?${qs}` : "/onboarding/style";
  }
  return qs ? `/onboarding/details?${qs}` : "/onboarding/details";
}

/**
 * Clickable three-step onboarding progress bar:
 * 1. Upload Resume (/onboarding?modal=resume or opens modal directly on Step 1)
 * 2. Select Your Style (/onboarding/style)
 * 3. Add Details (/onboarding/details)
 *
 * A step is marked completed ONLY when `completedSteps[step]` reflects real saved data
 * (never merely because the user visited the step).
 */
export function OnboardingStepper({
  currentStep,
  completedSteps,
  onStepClick,
  source = "",
  nextPath = "",
}: OnboardingStepperProps) {
  const t = useTranslations("onboarding");
  const STEPS: { number: OnboardingStep; label: string }[] = [
    { number: 1, label: t("stepGetStarted") },
    { number: 2, label: t("stepPickStyle") },
    { number: 3, label: t("stepAddDetails") },
  ];

  return (
    <nav
      aria-label="Onboarding progress"
      className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 sm:gap-x-3"
    >
      {STEPS.map((step, index) => {
        const isCurrent = step.number === currentStep;
        const isDone = Boolean(completedSteps?.[step.number]);
        const href = buildStepHref(step.number, source, nextPath);

        const content = (
          <>
            <span
              className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors ${
                isCurrent
                  ? "bg-[#335CFF] text-white"
                  : isDone
                    ? "bg-[#1FC16B] text-white"
                    : "border border-gray-300 bg-white text-gray-500 group-hover:border-[#335CFF] group-hover:text-[#335CFF]"
              }`}
              aria-current={isCurrent ? "step" : undefined}
            >
              {isDone && !isCurrent ? (
                <Check className="size-3 stroke-[3]" aria-hidden="true" />
              ) : (
                step.number
              )}
            </span>
            <span
              className={`text-xs whitespace-nowrap transition-colors sm:text-[13px] ${
                isCurrent
                  ? "font-semibold text-gray-900"
                  : isDone
                    ? "font-medium text-gray-700 group-hover:text-[#335CFF]"
                    : "font-normal text-gray-500 group-hover:text-[#335CFF]"
              }`}
            >
              {step.label}
            </span>
          </>
        );

        return (
          <div key={step.number} className="flex items-center gap-1.5 sm:gap-2">
            {step.number === 1 && onStepClick ? (
              <button
                type="button"
                onClick={() => onStepClick(1)}
                data-testid={`onboarding-step-${step.number}`}
                className="group inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF]"
              >
                {content}
              </button>
            ) : (
              <Link
                href={href}
                data-testid={`onboarding-step-${step.number}`}
                className="group inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF]"
              >
                {content}
              </Link>
            )}

            {index < STEPS.length - 1 ? (
              <ChevronRight className="size-3.5 shrink-0 text-gray-300" aria-hidden="true" />
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
