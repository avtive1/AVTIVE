"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateUserPassword } from "../auth.actions";
import { updatePasswordSchema } from "../auth.schemas";
import { AUTH_PORTRAIT_ARTWORK, AuthSplitLayout } from "./AuthSplitLayout";

export function UpdatePasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");

    const parsed = updatePasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setLoading(true);
    try {
      const result = await updateUserPassword(parsed.data);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        return;
      }

      setSuccess(true);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <AuthSplitLayout variant="light" backFallbackHref="/login" leftArtwork={AUTH_PORTRAIT_ARTWORK}>
        <div className="flex flex-col items-center gap-6 text-center">
          <div className="flex size-16 items-center justify-center rounded-full border border-emerald-100 bg-emerald-50">
            <CheckCircle2 className="size-7 text-emerald-600" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
              Password Updated
            </h1>
            <p className="text-sm text-gray-500">
              Your password has been updated. You can now sign in with your new
              password.
            </p>
          </div>
          <Button
            type="button"
            onClick={() => router.push("/login")}
            className="h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            Go to Login
          </Button>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout variant="light" backFallbackHref="/login" leftArtwork={AUTH_PORTRAIT_ARTWORK}>
      <div className="flex flex-col items-center gap-6">
        <div className="flex size-16 items-center justify-center rounded-full border border-gray-100 bg-gray-50 shadow-2xs">
          <KeyRound className="size-6 text-gray-500" />
        </div>

        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            Create New Password
          </h1>
          <p className="text-sm text-gray-500">
            Enter your new password below to complete recovery.
          </p>
        </div>

        {formError ? (
          <div
            role="alert"
            className="w-full space-y-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600"
          >
            <p>{formError}</p>
            {formError.toLowerCase().includes("reset link") ? (
              <Link
                href="/forgot-password"
                className="inline-block font-semibold text-[#335CFF] underline underline-offset-4"
              >
                Request a new reset link
              </Link>
            ) : null}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newPassword" className="text-xs font-medium text-gray-700">
              New Password <span className="text-[#335CFF]">*</span>
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="newPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                aria-invalid={Boolean(fieldErrors.password)}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, password: "" }));
                }}
                placeholder="Enter new password"
                className="h-10 rounded-lg border-gray-200 bg-white pr-10 pl-9 text-sm"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p className="text-[11px] text-gray-500">
              Must contain at least 8 characters, 1 uppercase letter, 1 lowercase
              letter, and 1 number.
            </p>
            {fieldErrors.password ? (
              <p role="alert" className="text-xs font-medium text-red-500">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirmNewPassword" className="text-xs font-medium text-gray-700">
              Confirm Password <span className="text-[#335CFF]">*</span>
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="confirmNewPassword"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
                }}
                placeholder="Confirm new password"
                className="h-10 rounded-lg border-gray-200 bg-white pr-10 pl-9 text-sm"
              />
              <button
                type="button"
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {fieldErrors.confirmPassword ? (
              <p role="alert" className="text-xs font-medium text-red-500">
                {fieldErrors.confirmPassword}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="mt-1 h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            {loading ? "Updating..." : "Reset Password"}
          </Button>
        </form>

        <p className="text-xs text-gray-500">
          Remember your password?{" "}
          <Link href="/login" className="font-medium text-[#335CFF] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
