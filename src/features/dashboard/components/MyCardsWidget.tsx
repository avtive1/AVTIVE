"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, Wifi } from "lucide-react";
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
  entitledTier,
  onboardingCompleted,
  connectionMetrics,
}: MyCardsWidgetProps) {
  const [period, setPeriod] = useState<DashboardPeriod>("weekly");
  const count = connectionMetrics[period];
  const tierLabel = `${entitledTier.charAt(0).toUpperCase()}${entitledTier.slice(1)} Plan`;

  return (
    <section
      aria-labelledby="my-cards-heading"
      className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="size-4 text-gray-500" />
          <h2
            id="my-cards-heading"
            className="text-sm font-semibold text-gray-900 sm:text-base"
          >
            My Cards
          </h2>
        </div>

        <Link
          href="/settings"
          className="inline-flex h-7 items-center rounded-md border border-blue-100 bg-blue-50/70 px-2.5 text-xs font-medium text-[#335CFF] transition-colors hover:bg-blue-100/70"
        >
          {tierLabel}
        </Link>
      </div>

      <Link
        href="/settings"
        className="mt-4 flex min-h-[146px] flex-col justify-between rounded-xl border border-gray-200 bg-[#F8FAFC] p-4 transition-colors hover:border-blue-200"
      >
        <div className="flex items-start justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/brand/diamond.svg"
            alt="Avtive emblem"
            className="h-5 w-auto"
          />

          <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-medium text-gray-700">
            <CheckCircle2
              className={`size-3 ${
                onboardingCompleted ? "text-[#1FC16B]" : "text-gray-400"
              }`}
            />
            <span>{onboardingCompleted ? "Active" : "Draft"}</span>
          </span>
        </div>

        <div className="mt-6 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-800">
              {fullName}
            </p>
            {title || organization ? (
              <p className="truncate text-xs text-gray-500">
                {[title, organization].filter(Boolean).join(" · ")}
              </p>
            ) : (
              <p className="text-xs text-gray-400">Title not set yet</p>
            )}
          </div>
          <Wifi className="size-4 shrink-0 rotate-90 text-gray-400" />
        </div>
      </Link>

      <div
        role="tablist"
        aria-label="Connection timeframe"
        className="mt-4 grid grid-cols-3 rounded-lg border border-gray-100 bg-[#F9FAFB] p-1"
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
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-white text-gray-900 shadow-2xs"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {PERIOD_LABELS[key].tab}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-3.5">
        <div className="flex items-center gap-3">
          <svg
            width="40"
            height="40"
            viewBox="0 0 40 40"
            aria-hidden="true"
            className="size-10 shrink-0 -rotate-90"
          >
            <circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke="#F3F4F6"
              strokeWidth="4"
            />
            {count > 0 ? (
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="#335CFF"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={100.53}
                strokeDashoffset={
                  100.53 *
                  (1 -
                    Math.min(
                      1,
                      count / (period === "daily" ? 5 : period === "weekly" ? 20 : 60)
                    ))
                }
              />
            ) : null}
          </svg>
          <div>
            <p className="text-xs text-gray-500">Connection</p>
            <p className="text-base font-semibold text-gray-900">
              {count}{" "}
              <span className="text-xs font-normal text-gray-500">
                {PERIOD_LABELS[period].suffix}
              </span>
            </p>
          </div>
        </div>
        <span className="text-[11px] text-gray-400">
          {count > 0 ? `${count} recorded` : "No activity yet"}
        </span>
      </div>
    </section>
  );
}
