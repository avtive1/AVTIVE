"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isPublicSupabaseConfigured } from "@/lib/env";
import {
  buildAuthFlowHref,
  clearPendingAccountType,
  parseAccountTypeParam,
} from "../account-type-intent";
import { resendVerificationOtp, verifyEmailOtp } from "../auth.actions";
import { sanitizeRedirectPath } from "../auth.schemas";
import {
  getRemainingOtpCooldownSeconds,
  OTP_RESEND_COOLDOWN_SECONDS,
  startOtpResendCooldown,
  subscribeOtpCooldown,
} from "../otp-cooldown";
import { AUTH_PORTRAIT_ARTWORK, AuthSplitLayout } from "./AuthSplitLayout";

const CODE_LENGTH = 6;
const PENDING_EMAIL_STORAGE_KEY = "avtive_pending_verify_email";

function subscribeNoop() {
  return () => {};
}

function readStoredPendingEmail(): string {
  try {
    return (
      window.sessionStorage.getItem(PENDING_EMAIL_STORAGE_KEY)?.trim().toLowerCase() ??
      ""
    );
  } catch {
    return "";
  }
}

function getServerZero(): number {
  return 0;
}

function getServerStoredEmail(): string {
  return "";
}

/**
 * Email verification code screen matching Avtive.pdf Pages 45 and 55.
 * Persists the 60-second resend cooldown expiry timestamp across refreshes.
 */
export function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryEmail = searchParams.get("email")?.trim().toLowerCase() ?? "";
  const queryAccountType = parseAccountTypeParam(
    searchParams.get("accountType")
  );
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");
  const storedEmail = useSyncExternalStore(
    subscribeNoop,
    readStoredPendingEmail,
    getServerStoredEmail
  );

  const [manualEmail, setManualEmail] = useState<string | null>(null);
  const [editingEmail, setEditingEmail] = useState(false);
  const email = manualEmail !== null ? manualEmail : queryEmail || storedEmail;
  const normalizedTargetEmail = email.trim().toLowerCase();

  const cooldownSeconds = useSyncExternalStore(
    subscribeOtpCooldown,
    () => getRemainingOtpCooldownSeconds(normalizedTargetEmail),
    getServerZero
  );

  const [code, setCode] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!queryEmail) return;
    try {
      window.sessionStorage.setItem(PENDING_EMAIL_STORAGE_KEY, queryEmail);
    } catch {
      // Ignore sessionStorage restrictions in private browsing.
    }
  }, [queryEmail]);

  const supabaseConfigured = isPublicSupabaseConfigured();
  const hasError = Boolean(errorMessage);
  const loginHref = buildAuthFlowHref("/login", {
    next: nextPath || null,
  });
  const registerHref = buildAuthFlowHref("/register", {
    accountType: queryAccountType,
    next: nextPath || null,
  });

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

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMessage("Please enter the email address you registered with.");
      return;
    }

    setLoading(true);
    try {
      const result = await verifyEmailOtp({
        email: normalizedEmail,
        token: code.join(""),
        flow: "signup",
        next: nextPath || undefined,
      });
      if (!result.ok) {
        setErrorMessage(result.formError);
        return;
      }

      try {
        window.sessionStorage.removeItem(PENDING_EMAIL_STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
      clearPendingAccountType();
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
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMessage("Please enter your registered email address first.");
      return;
    }
    if (cooldownSeconds > 0) return;

    setResending(true);
    try {
      const result = await resendVerificationOtp(normalizedEmail, {
        next: nextPath || undefined,
        accountType: queryAccountType ?? undefined,
      });
      if (!result.ok) {
        setErrorMessage(result.formError);
        return;
      }

      setCode(Array(CODE_LENGTH).fill(""));
      startOtpResendCooldown(normalizedEmail, OTP_RESEND_COOLDOWN_SECONDS);
      inputRefs.current[0]?.focus();
      setSuccessMessage(
        result.message ??
          "Verification code requested. If this email can receive messages, check your inbox and spam folder."
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthSplitLayout
      variant="light"
      backFallbackHref={registerHref}
      leftArtwork={AUTH_PORTRAIT_ARTWORK}
      topRight={
        <>
          <span className="text-xs sm:text-sm text-gray-500">
            Already have an account?
          </span>
          <Link
            href={loginHref}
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
                A 6-digit verification code has been requested for{" "}
                <span className="font-medium break-all text-gray-900">{email}</span>.
                Check your inbox and spam folder, and confirm the email spelling.
              </>
            ) : (
              "Enter the email address you registered with and your 6-digit verification code."
            )}
          </p>
        </div>

        {!queryEmail || editingEmail ? (
          <div className="flex w-full flex-col gap-1.5">
            <Label htmlFor="verifyEmailInput" className="text-xs font-medium text-gray-700">
              Registered Email Address
            </Label>
            <Input
              id="verifyEmailInput"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setManualEmail(e.target.value);
                setErrorMessage("");
              }}
              placeholder="you@example.com"
              className="h-10 rounded-lg border-gray-200 bg-white text-sm"
            />
          </div>
        ) : null}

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

        <div className="space-y-2 text-center text-xs text-gray-500 sm:text-sm">
          <p>Experiencing issues receiving the code?</p>
          <button
            type="button"
            onClick={handleResend}
            disabled={loading || resending || cooldownSeconds > 0}
            className="mt-1 font-medium text-gray-900 underline underline-offset-4 hover:text-[#335CFF] disabled:opacity-50"
          >
            {resending
              ? "Requesting..."
              : cooldownSeconds > 0
                ? `Resend code (${cooldownSeconds}s)`
                : "Resend code"}
          </button>
          <p className="text-xs text-gray-500">
            Mistyped your email?{" "}
            {queryEmail && !editingEmail ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditingEmail(true)}
                  className="font-medium text-gray-700 underline underline-offset-4 hover:text-[#335CFF]"
                >
                  Edit email here
                </button>{" "}
                or{" "}
              </>
            ) : null}
            <Link
              href={registerHref}
              className="font-medium text-[#335CFF] underline underline-offset-4 hover:text-[#294EE0]"
            >
              Register with a different address
            </Link>
          </p>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
