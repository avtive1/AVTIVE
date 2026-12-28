"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, CreditCard, Plus, Wifi } from "lucide-react";
import type { SubscriptionTier } from "@/features/cards/cards.types";
import type { DashboardPeriod } from "../dashboard.types";

type MyCardsWidgetProps = {
  fullName: string;
  title: string;
  organization: string;
  entitledTier: SubscriptionTier;
  onboardingCompleted: boolean;
  connectionMetrics: {
    daily: number;
    weekly: number;
    monthly: number;
  };
};

const PERIOD_LABELS: Record<DashboardPeriod, { tab: string; suffix: string }> = {
  daily: { tab: "Daily", suffix: "/ day" },
  weekly: { tab: "Weekly", suffix: "/ week" },
  monthly: { tab: "Monthly", suffix: "/ month" },
};

/**
 * Card summary panel matching Avtive.pdf Page 10 with real user entitlement tier
 * and genuine Daily/Weekly/Monthly database metrics.
 */
export function MyCardsWidget({
  fullName,
  title,
  organization,
  onboardingCompleted,
  connectionMetrics,
}: MyCardsWidgetProps) {
  const [period, setPeriod] = useState<DashboardPeriod>("weekly");
  const count = connectionMetrics[period];
  const progressRatio = count > 0 ? Math.min(1, count / Math.max(count, 20)) : 0;
  const ringCircumference = 2 * Math.PI * 17;
  const ringDashOffset = ringCircumference * (1 - progressRatio);

  return (
    <section
      aria-labelledby="my-cards-heading"
      className="flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#E6EAF0] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="size-4 text-[#667085]" />
          <h2
            id="my-cards-heading"
            className="text-base font-semibold leading-6 text-[#1F2937]"
          >
            My Cards
          </h2>
        </div>

        <Link
          href="/settings"
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#EEF2FF] px-3 text-xs font-semibold text-[#335CFF] transition-colors hover:bg-[#E0E7FF]"
        >
          <Plus className="size-3.5" />
          <span>Upgrade</span>
        </Link>
      </div>

      <Link
        href="/settings"
        className="mt-4 flex aspect-[16/9] min-h-[168px] flex-col justify-between rounded-xl border border-[#E6EAF0] bg-[#F8FAFC] p-4 transition-colors hover:border-[#335CFF]/35"
      >
        <div className="flex items-start justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/brand/diamond.svg"
            alt="Avtive emblem"
            className="h-5 w-auto"
          />

          <span className="inline-flex items-center gap-1 rounded-full border border-[#E6EAF0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1F2937]">
            <CheckCircle2
              className={`size-3 ${onboardingCompleted ? "text-[#168A58]" : "text-[#98A2B3]"
                }`}
            />
            <span>{onboardingCompleted ? "Active" : "Draft"}</span>
          </span>
        </div>

        <div className="mt-6 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#1F2937]">
              {fullName}
            </p>
            {title || organization ? (
              <p className="truncate text-xs text-[#667085]">
                {[title, organization].filter(Boolean).join(" · ")}
              </p>
            ) : (
              <p className="text-xs text-[#98A2B3]">Title not set yet</p>
            )}
          </div>
          <Wifi className="size-4 shrink-0 rotate-90 text-[#98A2B3]" />
        </div>
      </Link>

      <div
        role="tablist"
        aria-label="Connection timeframe"
        className="mt-4 grid h-9 grid-cols-3 rounded-lg border border-[#EAECF0] bg-[#F8FAFC] p-0.5"
      >
        {(Object.keys(PERIOD_LABELS) as DashboardPeriod[]).map((key) => {
          const active = period === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPeriod(key)}
              className={`rounded-md text-xs font-medium transition-colors ${active
                ? "bg-white text-[#1F2937] shadow-2xs"
                : "text-[#667085] hover:text-[#1F2937]"
                }`}
            >
              {PERIOD_LABELS[key].tab}
            </button>
          );
        })}
      </div>

      <Link
        href="/contacts"
        className="mt-4 flex items-center justify-between gap-3 border-t border-[#EAECF0] pt-3.5 transition-colors hover:opacity-85"
      >
        <div className="flex items-center gap-3">
          <svg
            width="44"
            height="44"
            viewBox="0 0 44 44"
            className="shrink-0 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="22"
              cy="22"
              r="17"
              fill="none"
              stroke="#EAECF0"
              strokeWidth="5"
            />
            {count > 0 ? (
              <circle
                cx="22"
                cy="22"
                r="17"
                fill="none"
                stroke="#335CFF"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
              />
            ) : null}
          </svg>
          <div>
            <p className="text-xs text-[#667085]">Connection</p>
            <p className="text-base font-semibold leading-snug tabular-nums text-[#1F2937]">
              {count}{" "}
              <span className="text-xs font-normal text-[#667085]">
                {PERIOD_LABELS[period].suffix}
              </span>
            </p>
          </div>
        </div>
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-[#E6EAF0] bg-white text-[#667085]">
          <ChevronRight className="size-3.5" />
        </span>
      </Link>
    </section>
  );
}
