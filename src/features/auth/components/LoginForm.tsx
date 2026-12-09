"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { loginWithPassword } from "../auth.actions";
import { loginSchema } from "../auth.schemas";
import { AuthSplitLayout } from "./AuthSplitLayout";
import { SocialLoginButtons } from "./SocialLoginButtons";

type LoginFormProps = {
  initialError?: string;
};

/**
 * Login view matching Avtive.pdf Pages 3, 20, and 32.
 */
export function LoginForm({ initialError = "" }: LoginFormProps) {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keepLoggedIn, setKeepLoggedIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState(initialError);
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const supabaseConfigured = isPublicSupabaseConfigured();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");
    setUnverifiedEmail("");

    const clientCheck = loginSchema.safeParse({
      email,
      password,
      keepLoggedIn,
    });

    if (!clientCheck.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of clientCheck.error.issues) {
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
      const result = await loginWithPassword(clientCheck.data);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        setUnverifiedEmail(result.needsVerificationEmail ?? "");
        return;
      }

      router.push(result.redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      variant="light"
      topRight={
        <>
          <span className="text-xs sm:text-sm text-gray-500">
            Don&apos;t have an account?
          </span>
          <Link
            href="/register"
            className="inline-flex h-8 items-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 sm:text-sm"
          >
            Register
          </Link>
        </>
      }
    >
      <div className="flex flex-col items-center gap-6">
        <div className="flex size-16 items-center justify-center rounded-full border border-gray-100 bg-gray-50 shadow-2xs">
          <UserCheck className="size-6 text-gray-500" />
        </div>

        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            Login to your account
          </h1>
          <p className="text-sm text-gray-500">Enter your details to login.</p>
        </div>

        <SocialLoginButtons onError={setFormError} />

        {!supabaseConfigured ? (
          <div
            role="status"
            className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
          >
            Authentication backend is not configured in this environment. Form
            validation runs locally; sign-in requires Supabase keys.
          </div>
        ) : null}

        {formError && !fieldErrors.email && !fieldErrors.password ? (
          <div
            role="alert"
            className="w-full rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600"
          >
            <p>{formError}</p>
            {unverifiedEmail ? (
              <Link
                href={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
                className="mt-1 inline-block font-semibold text-[#335CFF] underline underline-offset-4"
              >
                Enter verification code
              </Link>
            ) : null}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="loginEmail" className="text-xs font-medium text-gray-700">
              Email Address <span className="text-[#335CFF]">*</span>
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="loginEmail"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: "" }));
                  setFormError("");
                }}
                placeholder="Enter your email"
                aria-invalid={Boolean(fieldErrors.email)}
                className="h-10 rounded-lg border-gray-200 bg-white pl-9 text-sm"
              />
            </div>
            {fieldErrors.email ? (
              <p className="text-xs font-medium text-red-500">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="loginPassword" className="text-xs font-medium text-gray-700">
              Password <span className="text-[#335CFF]">*</span>
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="loginPassword"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, password: "" }));
                  setFormError("");
                }}
                placeholder="Enter your password"
                aria-invalid={Boolean(fieldErrors.password)}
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
            {fieldErrors.password ? (
              <p className="text-xs font-medium text-red-500">{fieldErrors.password}</p>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2">
              <Checkbox
                id="keepLoggedIn"
                checked={keepLoggedIn}
                onCheckedChange={(checked) => setKeepLoggedIn(checked === true)}
                className="size-4 rounded border-gray-300 data-checked:border-[#335CFF] data-checked:bg-[#335CFF]"
              />
              <label
                htmlFor="keepLoggedIn"
                className="cursor-pointer select-none text-xs text-gray-600 sm:text-sm"
              >
                Keep me logged in
              </label>
            </div>

            <Link
              href="/forgot-password"
              className="text-xs font-medium text-gray-700 underline underline-offset-4 hover:text-[#335CFF] sm:text-sm"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="mt-1 h-11 w-full rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0]"
          >
            {loading ? "Logging in..." : "Login"}
          </Button>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
