"use client";

import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { resendVerificationOtp, verifyEmailOtp } from "../auth.actions";
import { AuthSplitLayout } from "./AuthSplitLayout";

const CODE_LENGTH = 6;

/**
 * Email verification code screen matching Avtive.pdf Pages 45 and 55.
 * Note: Supabase Auth email OTP tokens are 6 digits; PDF Pages 45/55 show 4 placeholder boxes.
 */
export function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email")?.trim() ?? "";

  const [code, setCode] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const supabaseConfigured = isPublicSupabaseConfigured();
  const hasError = Boolean(errorMessage);

  const handleChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    const next = [...code];
    setErrorMessage("");

    if (digits.length > 1) {
      // Support browser/SMS `one-time-code` autofill and multi-digit entry
      const sliced = digits.slice(0, CODE_LENGTH - index);
      for (let i = 0; i < sliced.length; i += 1) {
        next[index + i] = sliced[i];
      }
      setCode(next);
      const focusIdx = Math.min(index + sliced.length, CODE_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const digit = digits.slice(-1);
    next[index] = digit;
    setCode(next);
    if (digit && index < CODE_LENGTH - 1) {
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
      void handleVerify();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const digits = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, CODE_LENGTH);
    if (!digits) return;

    const next = Array.from({ length: CODE_LENGTH }, (_, i) => digits[i] ?? "");
    setCode(next);
    setErrorMessage("");
    inputRefs.current[Math.min(digits.length, CODE_LENGTH) - 1]?.focus();
  };

  const handleVerify = async () => {
    setErrorMessage("");
    setSuccessMessage("");

    if (!email) {
      setErrorMessage("Email address is missing. Please register first.");
      return;
    }

    setLoading(true);
    try {
      const result = await verifyEmailOtp({ email, token: code.join("") });
      if (!result.ok) {
        setErrorMessage(result.formError);
        return;
      }

      setSuccessMessage(result.message ?? "Email verified successfully.");
      router.push(result.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setErrorMessage("");
    setSuccessMessage("");
    setResending(true);

    try {
      const result = await resendVerificationOtp(email);
      if (!result.ok) {
        setErrorMessage(result.formError);
        return;
      }

      setCode(Array(CODE_LENGTH).fill(""));
      inputRefs.current[0]?.focus();
      setSuccessMessage(
        result.message ?? "A new verification code has been sent to your email."
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthSplitLayout
      variant="light"
      backFallbackHref="/register"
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
            Enter Verification Code
          </h1>
          <p className="text-sm text-gray-500">
            {email ? (
              <>
                We&apos;ve sent a code to{" "}
                <span className="font-medium text-gray-900">{email}</span>
              </>
            ) : (
              "Enter the 6-digit verification code sent to your email address."
            )}
          </p>
        </div>

        <div className="h-px w-full bg-gray-100" />

        {!supabaseConfigured ? (
          <div
            role="status"
            className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
          >
            No verification email service is configured yet. Verification codes
            cannot be sent or verified until Supabase Auth is configured.
          </div>
        ) : null}

        <div className="grid w-full grid-cols-6 gap-2 sm:gap-2.5" aria-label="Verification code">
          {code.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={index === 0 ? CODE_LENGTH : 1}
              aria-label={`Verification digit ${index + 1}`}
              value={digit}
              disabled={loading}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              className={`h-13 w-full rounded-lg border bg-white text-center text-lg font-semibold text-gray-900 outline-none transition-colors focus:ring-2 ${
                hasError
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

        {successMessage ? (
          <p role="status" className="text-center text-xs font-medium text-emerald-600">
            {successMessage}
          </p>
        ) : null}

        <Button
          type="button"
          onClick={handleVerify}
          disabled={loading || resending}
          className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
        >
          {loading ? "Verifying..." : "Submit Code"}
        </Button>

        <div className="text-center text-xs text-gray-500 sm:text-sm">
          <p>Experiencing issues receiving the code?</p>
          <button
            type="button"
            onClick={handleResend}
            disabled={loading || resending}
            className="mt-1 font-medium text-gray-900 underline underline-offset-4 hover:text-[#335CFF] disabled:opacity-50"
          >
            {resending ? "Sending..." : "Resend code"}
          </button>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
