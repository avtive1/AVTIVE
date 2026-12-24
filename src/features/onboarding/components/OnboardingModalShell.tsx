"use client";

import type { ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type OnboardingModalShellProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  icon: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
};

/**
 * Centered white frosted modal shell matching Avtive.pdf Pages 23, 33, and 34.
 * Supports wider scrollable sizing for the editable OCR resume review popup.
 */
export function OnboardingModalShell({
  open,
  onOpenChange,
  title,
  description,
  icon,
  maxWidthClass = "max-w-[440px]",
  children,
}: OnboardingModalShellProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-900/20 backdrop-blur-xs" />
        <DialogPrimitive.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.18)] sm:w-[calc(100%-2rem)] sm:p-7",
            maxWidthClass
          )}
        >
          <DialogPrimitive.Close
            aria-label="Close modal"
            className="absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="size-4" />
          </DialogPrimitive.Close>

          <div className="flex flex-col items-center text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-full border border-gray-100 bg-gray-50 shadow-2xs sm:size-14">
              {icon}
            </div>
            <DialogPrimitive.Title className="text-lg font-semibold tracking-tight text-gray-900 sm:text-xl">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1 max-w-[540px] text-xs text-gray-500 sm:text-sm">
              {description}
            </DialogPrimitive.Description>
          </div>

          <div className="my-4 h-px w-full bg-gray-100" />

          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
