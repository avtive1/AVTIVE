"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Info, KeyRound, Mail, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { requestPasswordReset } from "../auth.actions";
import { forgotPasswordSchema } from "../auth.schemas";
import { AuthSplitLayout } from "./AuthSplitLayout";

/**
 * Password reset request view matching Avtive.pdf Pages 5 and 22.
 */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const supabaseConfigured = isPublicSupabaseConfigured();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Please enter your email address."
      );
      return;
    }

    setLoading(true);
    try {
      const result = await requestPasswordReset(parsed.data.email);
      if (!result.ok) {
        setErrorMessage(result.formError);
        return;
      }

      setSuccessMessage(
        result.message ??
          "If an account exists for that email, a password reset link has been sent."
      );
    } finally {
      setLoading(false);
    }
  };

  if (successMessage) {
    return (
      <AuthSplitLayout variant="light" backFallbackHref="/login">
        <div className="flex flex-col items-center gap-6 text-center">
          <div className="flex size-16 items-center justify-center rounded-full border border-emerald-100 bg-emerald-50">
            <MailCheck className="size-7 text-emerald-600" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
              Check your email
            </h1>
            <p className="text-sm text-gray-500">{successMessage}</p>
          </div>
          <Link href="/login" className="w-full">
            <Button className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]">
              Back to Login
            </Button>
          </Link>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout variant="light" backFallbackHref="/login">
      <div className="flex flex-col items-center gap-6">
        <div className="flex size-16 items-center justify-center rounded-full border border-gray-100 bg-gray-50 shadow-2xs">
          <KeyRound className="size-6 text-gray-500" />
        </div>

        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            Reset Password
          </h1>
          <p className="text-sm text-gray-500">
            Enter your email to reset your password.
          </p>
        </div>

        <div className="h-px w-full bg-gray-100" />

        {!supabaseConfigured ? (
          <div
            role="status"
            className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
          >
            Password reset email delivery is not configured yet in this
            environment.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="resetEmail" className="flex items-center gap-1.5 text-xs font-medium text-gray-700">
              <span>Email Address</span>
              <span className="font-normal text-gray-400">(Required)</span>
              <Info className="size-3.5 text-gray-400" />
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="resetEmail"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMessage("");
                }}
                placeholder="Enter your email"
                aria-invalid={Boolean(errorMessage)}
                className="h-10 rounded-lg border-gray-200 bg-white pl-9 text-sm"
              />
            </div>

            {errorMessage ? (
              <p role="alert" className="text-xs font-medium text-red-500">
                {errorMessage}
              </p>
            ) : (
              <p className="flex items-center gap-1.5 text-[11px] text-gray-400">
                <Info className="size-3.5 shrink-0" />
                <span>Enter the email with which you&apos;ve registered.</span>
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="mt-1 h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            {loading ? "Sending..." : "Reset Password"}
          </Button>
        </form>

        <div className="text-center text-xs text-gray-500 sm:text-sm">
          <p>Don&apos;t have access anymore?</p>
          <Link
            href="/login"
            className="mt-1 inline-block font-medium text-gray-900 underline underline-offset-4 hover:text-[#335CFF]"
          >
            Back to Login
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
