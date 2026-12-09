"use client";

import Link from "next/link";
import { CheckCircle2, Eye, Menu, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

type DashboardHeaderProps = {
  fullName: string;
  profileCompletionPercent: number;
  onOpenMobileMenu: () => void;
};

/**
 * Workspace top bar showing real user identity, genuine completion ratio, and primary actions.
 */
export function DashboardHeader({
  fullName,
  profileCompletionPercent,
  onOpenMobileMenu,
}: DashboardHeaderProps) {
  const isComplete = profileCompletionPercent >= 100;

  return (
    <header className="border-b border-gray-200 bg-white px-4 py-4 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 lg:hidden"
          >
            <Menu className="size-4" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-gray-900 sm:text-xl">
              {fullName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="text-xs text-gray-500 sm:text-sm">
                Welcome to Avtive
              </span>

              <div className="flex items-center gap-2">
                <div
                  className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-100 sm:w-28"
                  role="progressbar"
                  aria-valuenow={profileCompletionPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Profile completion"
                >
                  <div
                    className="h-full rounded-full bg-[#335CFF] transition-all"
                    style={{ width: `${profileCompletionPercent}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-gray-700">
                  {profileCompletionPercent}%
                </span>
              </div>

              {isComplete ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="size-3 text-emerald-600" />
                  <span>Profile Completed</span>
                </span>
              ) : (
                <Link
                  href="/onboarding/details"
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100"
                >
                  <span>Complete Setup</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled
            title="Public digital card preview unlocks in the Digital Card milestone"
            className="h-9 gap-1.5 rounded-lg border-gray-200 bg-white px-3 text-xs font-medium text-gray-400 sm:text-sm"
          >
            <Eye className="size-4" />
            <span>Preview</span>
          </Button>

          <Link href="/onboarding">
            <Button className="h-9 gap-1.5 rounded-lg bg-[#335CFF] px-3.5 text-xs font-medium text-white hover:bg-[#294EE0] sm:text-sm">
              <Plus className="size-4" />
              <span>New</span>
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
