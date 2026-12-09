"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AccountType } from "../auth.types";
import { AuthSplitLayout } from "./AuthSplitLayout";

/**
 * Application entry and account-type selection screen matching Avtive.pdf Page 18.
 */
export function AccountTypeEntry() {
  const router = useRouter();
  const [selected, setSelected] = useState<AccountType>("self");

  const handleGetStarted = () => {
    router.push(`/register?accountType=${selected}`);
  };

  return (
    <AuthSplitLayout variant="cloud" backFallbackHref="/">
      <div className="flex flex-col items-center gap-6">
        <div className="space-y-2 text-center">
          <h1 className="text-[22px] leading-snug font-semibold tracking-tight text-gray-900 sm:text-2xl">
            Avtive helps you collect and share your business info at every event.
          </h1>
          <p className="text-sm text-gray-500">Who will be using Avtive?</p>
        </div>

        <div className="h-px w-full bg-gray-100" />

        <div
          role="radiogroup"
          aria-label="Account type"
          className="flex w-full flex-col gap-3"
        >
          <button
            type="button"
            role="radio"
            aria-checked={selected === "team"}
            onClick={() => setSelected("team")}
            className={`flex w-full items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${
              selected === "team"
                ? "border-[#335CFF] bg-blue-50/40 ring-1 ring-[#335CFF]/20"
                : "border-gray-200 bg-white hover:border-gray-300"
            }`}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-500">
              <Users className="size-4" />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-gray-900">
                My Team
              </span>
              <span className="block text-xs text-gray-500">
                Set up your team on Avtive
              </span>
            </span>

            <span
              className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                selected === "team"
                  ? "border-[#335CFF] bg-[#335CFF] text-white"
                  : "border-gray-300 bg-white"
              }`}
            >
              {selected === "team" ? <Check className="size-3 stroke-[3]" /> : null}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={selected === "self"}
            onClick={() => setSelected("self")}
            className={`flex w-full items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${
              selected === "self"
                ? "border-[#335CFF] bg-blue-50/40 ring-1 ring-[#335CFF]/20"
                : "border-gray-200 bg-white hover:border-gray-300"
            }`}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-500">
              <User className="size-4" />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-gray-900">
                My Self
              </span>
              <span className="block text-xs text-gray-500">
                Create your free digital card
              </span>
            </span>

            <span
              className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                selected === "self"
                  ? "border-[#335CFF] bg-[#335CFF] text-white"
                  : "border-gray-300 bg-white"
              }`}
            >
              {selected === "self" ? <Check className="size-3 stroke-[3]" /> : null}
            </span>
          </button>
        </div>

        <Button
          type="button"
          onClick={handleGetStarted}
          className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
        >
          Get Started
        </Button>

        <p className="text-sm text-gray-500">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-gray-900 underline underline-offset-4 hover:text-[#335CFF]"
          >
            Login
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
