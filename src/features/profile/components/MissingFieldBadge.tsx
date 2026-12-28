"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { ProfileSectionState } from "@/features/dashboard/dashboard.utils";

export const MISSING_FIELD_INPUT_CLASS =
  "border-gray-200 bg-white focus:border-[#335CFF] focus:bg-white";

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
      <span
        role="img"
        aria-label="Complete"
        title="Complete"
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
      >
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
      </span>
    );
  }
  if (state === "attention") {
    return (
      <span
        role="img"
        aria-label="Needs attention"
        title="Needs attention"
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-800"
      >
        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label="Missing"
      title="Missing"
      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-800"
    >
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
    </span>
  );
}
