"use client";

import type { ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";

type OnboardingModalShellProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
};

/**
 * Centered white frosted modal shell matching Avtive.pdf Pages 23, 33, and 34.
 */
export function OnboardingModalShell({
  open,
  onOpenChange,
  title,
  description,
  icon,
  children,
}: OnboardingModalShellProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-900/15 backdrop-blur-xs" />
        <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-gray-100 bg-white p-6 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.18)] sm:p-8">
          <DialogPrimitive.Close
            aria-label="Close modal"
            className="absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="size-4" />
          </DialogPrimitive.Close>

          <div className="flex flex-col items-center text-center">
            <div className="mb-4 flex size-14 items-center justify-center rounded-full border border-gray-100 bg-gray-50 shadow-2xs">
              {icon}
            </div>
            <DialogPrimitive.Title className="text-xl font-semibold tracking-tight text-gray-900">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1 text-sm text-gray-500">
              {description}
            </DialogPrimitive.Description>
          </div>

          <div className="my-5 h-px w-full bg-gray-100" />

          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
