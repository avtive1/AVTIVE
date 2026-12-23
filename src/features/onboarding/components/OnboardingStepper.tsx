"use client";

import { useTranslations } from "next-intl";
import { Check, ChevronRight } from "lucide-react";
import type { OnboardingStep } from "../onboarding.types";

type OnboardingStepperProps = {
  currentStep: OnboardingStep;
};

/**
 * Three-step active onboarding progress bar:
 * Get Started -> Pick Your Style -> Add Details (-> Dashboard).
 */
export function OnboardingStepper({ currentStep }: OnboardingStepperProps) {
  const t = useTranslations("onboarding");
  const STEPS: { number: OnboardingStep; label: string }[] = [
    { number: 1, label: t("stepGetStarted") },
    { number: 2, label: t("stepPickStyle") },
    { number: 3, label: t("stepAddDetails") },
  ];
  return (
    <nav aria-label="Onboarding progress" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 sm:gap-x-3">
      {STEPS.map((step, index) => {
        const isDone = step.number < currentStep;
        const isCurrent = step.number === currentStep;

        return (
          <div key={step.number} className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors ${
                  isDone
                    ? "bg-[#1FC16B] text-white"
                    : isCurrent
                      ? "bg-[#335CFF] text-white"
                      : "border border-gray-300 bg-white text-gray-400"
                }`}
                aria-current={isCurrent ? "step" : undefined}
              >
                {isDone ? <Check className="size-3 stroke-[3]" /> : step.number}
              </span>
              <span
                className={`text-xs whitespace-nowrap sm:text-[13px] ${
                  isCurrent
                    ? "font-medium text-gray-900"
                    : isDone
                      ? "font-normal text-gray-600"
                      : "font-normal text-gray-400"
                }`}
              >
                {step.label}
              </span>
            </div>

            {index < STEPS.length - 1 ? (
              <ChevronRight className="size-3.5 shrink-0 text-gray-300" />
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
