"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { ProfileSectionState } from "@/features/dashboard/dashboard.utils";

export const MISSING_FIELD_INPUT_CLASS =
  "border-amber-300 bg-amber-50/40 focus:border-[#335CFF] focus:bg-white";

export function MissingFieldBadge({ label = "Missing" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
      <AlertCircle className="size-2.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function SectionStatusBadge({ state }: { state: ProfileSectionState }) {
  if (state === "complete") {
    return (
      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
        <CheckCircle2 className="size-2.5 shrink-0" aria-hidden="true" />
        <span>Complete</span>
      </span>
    );
  }
  if (state === "attention") {
    return (
      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
        <AlertCircle className="size-2.5 shrink-0" aria-hidden="true" />
        <span>Needs attention</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
      <AlertCircle className="size-2.5 shrink-0" aria-hidden="true" />
      <span>Missing</span>
    </span>
  );
}
