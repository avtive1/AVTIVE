"use client";

import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { referralCodeSchema } from "../auth.schemas";
import { AUTH_PORTRAIT_ARTWORK, AuthSplitLayout } from "./AuthSplitLayout";

const REFERRAL_LENGTH = 4;

/**
 * Referral code entry screen matching Avtive.pdf Pages 4 and 21.
 */
export function ReferralCodeForm() {
  const [code, setCode] = useState<string[]>(Array(REFERRAL_LENGTH).fill(""));
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const handleChange = (index: number, raw: string) => {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...code];
    next[index] = digit;
    setCode(next);
    setErrorMessage("");
    setInfoMessage("");
    if (digit && index < REFERRAL_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      const next = [...code];
      next[index - 1] = "";
      setCode(next);
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "Enter") {
      handleSubmit();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const digits = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, REFERRAL_LENGTH);
    if (!digits) return;
    setCode(Array.from({ length: REFERRAL_LENGTH }, (_, i) => digits[i] ?? ""));
    setErrorMessage("");
    setInfoMessage("");
    inputRefs.current[Math.min(digits.length, REFERRAL_LENGTH) - 1]?.focus();
  };

  const handleSubmit = () => {
    setErrorMessage("");
    setInfoMessage("");

    const parsed = referralCodeSchema.safeParse({ code: code.join("") });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Please enter the 4-digit referral code."
      );
      return;
    }

    setInfoMessage(
      "Referral code verification service is not configured yet. You can continue creating your account via Register."
    );
  };

  const handleResend = () => {
    setErrorMessage("");
    setInfoMessage(
      "Referral code delivery is not configured in this environment."
    );
  };

  return (
    <AuthSplitLayout
      variant="light"
      leftArtwork={AUTH_PORTRAIT_ARTWORK}
      topRight={
        <>
          <span className="text-xs sm:text-sm text-gray-500">
            Already have an account?
          </span>
          <Link
            href="/login"
            className="inline-flex h-8 items-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 sm:text-sm"
          >
            Login
          </Link>
        </>
      }
    >
      <div className="flex flex-col items-center gap-6">
        <div className="flex size-16 items-center justify-center rounded-full border border-gray-100 bg-gray-50 shadow-2xs">
          <MailCheck className="size-6 text-gray-500" />
        </div>

        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            Enter Referral Code
          </h1>
          <p className="text-sm text-gray-500">
            Enter the 4-digit referral code sent to your email.
          </p>
        </div>

        <div className="h-px w-full bg-gray-100" />

        <div className="flex w-full items-center justify-center gap-3" aria-label="Referral code">
          {code.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              aria-label={`Referral digit ${index + 1}`}
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              className={`size-14 rounded-lg border bg-white text-center text-xl font-semibold text-gray-900 outline-none transition-colors focus:ring-2 ${
                errorMessage
                  ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                  : "border-gray-200 focus:border-[#335CFF] focus:ring-[#335CFF]/20"
              }`}
            />
          ))}
        </div>

        {errorMessage ? (
          <p role="alert" className="text-center text-xs font-medium text-red-500">
            {errorMessage}
          </p>
        ) : null}

        {infoMessage ? (
          <p role="status" className="text-center text-xs font-medium text-amber-700">
            {infoMessage}
          </p>
        ) : null}

        <Button
          type="button"
          onClick={handleSubmit}
          className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
        >
          Submit Code
        </Button>

        <div className="text-center text-xs text-gray-500 sm:text-sm">
          <p>Experiencing issues receiving the code?</p>
          <button
            type="button"
            onClick={handleResend}
            className="mt-1 font-medium text-gray-900 underline underline-offset-4 hover:text-[#335CFF]"
          >
            Resend code
          </button>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
