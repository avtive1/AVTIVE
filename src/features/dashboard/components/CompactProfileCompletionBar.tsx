"use client";

import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import {
  getProfileCompletionTheme,
  type ProfileSetupStep,
} from "../dashboard.utils";

type CompactProfileCompletionBarProps = {
  profileCompletionPercent: number;
  steps: ProfileSetupStep[];
  canEdit?: boolean;
};

/**
 * Compact Popl-inspired Profile Setup checklist shown above the main dashboard
 * widgets. Intentionally capped around ~88–96px tall on desktop so existing
 * cards and Connection History stay high above the fold.
 * Automatically hidden once the profile reaches 100%.
 */
export function CompactProfileCompletionBar({
  profileCompletionPercent,
  steps,
  canEdit = true,
}: CompactProfileCompletionBarProps) {
  const clampedPercent = Math.max(
    0,
    Math.min(100, Math.round(profileCompletionPercent))
  );

  if (clampedPercent >= 100 || steps.length === 0) {
    return null;
  }

  const completedCount = steps.filter((step) => step.completed).length;
  const theme = getProfileCompletionTheme(clampedPercent);

  return (
    <section
      aria-label="Profile setup progress"
      data-testid="compact-profile-completion"
      className="mb-4 rounded-xl border border-gray-200 bg-white px-4 py-2.5 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="text-xs font-semibold text-gray-900 sm:text-[13px]">
            Profile Setup
          </h2>
          <p className="text-[11px] text-gray-500">
            Complete your profile to get the most out of Avtive.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-gray-600">
            {completedCount}/{steps.length} Complete
          </span>
          <span
            className={`text-xs font-semibold tabular-nums ${theme.percentTextClass}`}
          >
            {clampedPercent}%
          </span>
        </div>
      </div>

      <Progress
        value={clampedPercent}
        tone={theme.tier}
        aria-label="Profile setup completion"
        className={`mt-2 h-1.5 w-full ${theme.trackClass}`}
        barClassName={theme.barClass}
      />

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {steps.map((step) => {
          const baseClasses = step.completed
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-gray-200 bg-gray-50 text-gray-700 hover:border-[#335CFF]/40 hover:bg-blue-50/50 hover:text-[#335CFF]";

          if (!step.completed && canEdit) {
            const targetHref = step.href.includes("?")
              ? `${step.href}&focus=missing`
              : `${step.href}?focus=missing`;
            return (
              <Link
                key={step.id}
                href={targetHref}
                className={`inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${baseClasses}`}
              >
                <span>{step.label}</span>
                <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
              </Link>
            );
          }

          return (
            <span
              key={step.id}
              className={`inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium ${baseClasses}`}
            >
              <span>{step.label}</span>
              {step.completed ? (
                <Check className="size-3 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : null}
            </span>
          );
        })}
      </div>
    </section>
  );
}
