"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isPublicSupabaseConfigured } from "@/lib/env";
import {
  buildAuthFlowHref,
  extractAttributionParams,
  getServerPendingAccountType,
  parseAccountTypeParam,
  readPendingAccountType,
  savePendingAccountType,
  subscribePendingAccountType,
} from "../account-type-intent";
import { registerWithEmail } from "../auth.actions";
import type { AccountType } from "../auth.types";
import {
  evaluatePasswordStrength,
  registerSchema,
  sanitizeRedirectPath,
} from "../auth.schemas";
import { AuthSplitLayout } from "./AuthSplitLayout";
import { SocialLoginButtons } from "./SocialLoginButtons";

/**
 * Registration view matching Avtive.pdf Pages 2, 19, and 31.
 */
export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");
  const invitedEmailParam = (searchParams.get("email") ?? "").trim();
  const isWorkspaceInviteFlow = nextPath.startsWith("/workspaces/invite/");
  const queryAccountType = parseAccountTypeParam(
    searchParams.get("accountType")
  );
  const storedAccountType = useSyncExternalStore(
    subscribePendingAccountType,
    readPendingAccountType,
    getServerPendingAccountType
  );
  const accountType: AccountType = isWorkspaceInviteFlow
    ? "self"
    : (queryAccountType ?? storedAccountType ?? "self");

  useEffect(() => {
    if (!isWorkspaceInviteFlow && queryAccountType) {
      savePendingAccountType(queryAccountType);
    }
  }, [isWorkspaceInviteFlow, queryAccountType]);

  const attribution = extractAttributionParams(searchParams);

  const loginHref = buildAuthFlowHref("/login", {
    next: nextPath || null,
    email: invitedEmailParam || null,
    attribution,
  });
  const signupHref = buildAuthFlowHref("/signup", {
    accountType,
    next: nextPath || null,
    email: invitedEmailParam || null,
    attribution,
  });

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(invitedEmailParam);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [showRecoveryLinks, setShowRecoveryLinks] = useState(false);
  const [loading, setLoading] = useState(false);

  const supabaseConfigured = isPublicSupabaseConfigured();
  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");
    setShowRecoveryLinks(false);

    const normalizedEmail = email.trim().toLowerCase();
    const clientCheck = registerSchema.safeParse({
      fullName,
      email: normalizedEmail,
      password,
      accountType,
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
      const result = await registerWithEmail({
        ...clientCheck.data,
        next: nextPath || undefined,
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        setShowRecoveryLinks(Boolean(result.showRecoveryLinks));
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
      backFallbackHref={isWorkspaceInviteFlow ? "/" : signupHref}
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
          <UserPlus className="size-6 text-gray-500" />
        </div>

        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            Create a new account
          </h1>
          <p className="text-sm text-gray-500">
            {isWorkspaceInviteFlow
              ? "Create your Avtive account to accept your workspace invitation."
              : accountType === "team"
                ? "Create your Avtive account to set up your digital card and team workspace."
                : "Create your Avtive account to get your free digital business card."}
          </p>
          {!isWorkspaceInviteFlow ? (
            <div className="pt-1">
              <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-600">
                <span>
                  Selected:{" "}
                  <strong className="font-semibold text-gray-900">
                    {accountType === "team" ? "My Team" : "My Self"}
                  </strong>
                </span>
                <Link
                  href={signupHref}
                  className="font-medium text-[#335CFF] underline underline-offset-2 hover:text-[#294EE0]"
                >
                  Change
                </Link>
              </span>
            </div>
          ) : null}
        </div>

        <SocialLoginButtons
          onError={setFormError}
          nextPath={nextPath || undefined}
          accountType={accountType}
        />

        {!supabaseConfigured ? (
          <Alert variant="warning" className="w-full text-xs">
            Authentication backend is not configured in this environment. Form
            validation works locally; live sign-up requires Supabase keys.
          </Alert>
        ) : null}

        {formError &&
        (showRecoveryLinks ||
          (!fieldErrors.email && !fieldErrors.password && !fieldErrors.fullName)) ? (
          <Alert variant="error" className="w-full text-xs">
            <p className="font-medium leading-relaxed">{formError}</p>
            {showRecoveryLinks ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <Link
                  href={loginHref}
                  className="font-semibold text-[var(--avtive-primary)] underline underline-offset-4 hover:text-[var(--avtive-primary-hover)]"
                >
                  Log in
                </Link>
                <span aria-hidden="true" className="text-red-300">
                  •
                </span>
                <Link
                  href="/forgot-password"
                  className="font-semibold text-[var(--avtive-primary)] underline underline-offset-4 hover:text-[var(--avtive-primary-hover)]"
                >
                  Forgot Password
                </Link>
              </div>
            ) : null}
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fullName" className="text-xs font-medium text-gray-700">
              Full Name <span className="text-[#335CFF]">*</span>
            </Label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                maxLength={100}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, fullName: "" }));
                }}
                placeholder="Enter your full name"
                aria-invalid={Boolean(fieldErrors.fullName)}
                className="h-10 rounded-lg border-gray-200 bg-white pl-9 text-sm"
              />
            </div>
            {fieldErrors.fullName ? (
              <p className="text-xs font-medium text-red-500">{fieldErrors.fullName}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email" className="text-xs font-medium text-gray-700">
              Email Address <span className="text-[#335CFF]">*</span>
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: "" }));
                  setFormError("");
                  setShowRecoveryLinks(false);
                }}
                placeholder="Enter your email"
                aria-invalid={Boolean(fieldErrors.email)}
                className="h-10 rounded-lg border-gray-200 bg-white pl-9 text-sm"
              />
            </div>
            {fieldErrors.email && !showRecoveryLinks ? (
              <p className="text-xs font-medium text-red-500">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password" className="text-xs font-medium text-gray-700">
              Password <span className="text-[#335CFF]">*</span>
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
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

            <p className="flex items-center gap-1.5 text-[11px] text-gray-500">
              <AlertCircle className="size-3.5 shrink-0 text-gray-400" />
              <span>
                Must contain 1 uppercase, 1 lowercase, 1 number, min. 8 characters.
              </span>
            </p>

            {password.length > 0 ? (
              <div className="mt-1 space-y-2">
                <div className="grid grid-cols-4 gap-1.5" aria-label="Password strength">
                  {[1, 2, 3, 4].map((step) => {
                    const active = strength.score >= step;
                    const colorClass =
                      strength.score <= 1
                        ? "bg-red-500"
                        : strength.score <= 3
                          ? "bg-amber-500"
                          : "bg-emerald-500";
                    return (
                      <div
                        key={step}
                        className={`h-1 rounded-full transition-colors ${
                          active ? colorClass : "bg-gray-200"
                        }`}
                      />
                    );
                  })}
                </div>

                <p className="text-xs font-medium text-gray-700">
                  {strength.isStrong
                    ? "Strong password. All requirements met:"
                    : "Weak password. Must contain at least:"}
                </p>

                <ul className="space-y-1 text-xs text-gray-600">
                  <li className="flex items-center gap-1.5">
                    {strength.hasUppercase ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <X className="size-3.5 text-gray-400" />
                    )}
                    <span>At least 1 uppercase letter</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    {strength.hasLowercase ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <X className="size-3.5 text-gray-400" />
                    )}
                    <span>At least 1 lowercase letter</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    {strength.hasNumber ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <X className="size-3.5 text-gray-400" />
                    )}
                    <span>At least 1 number</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    {strength.hasMinLength ? (
                      <Check className="size-3.5 text-emerald-500" />
                    ) : (
                      <X className="size-3.5 text-gray-400" />
                    )}
                    <span>At least 8 characters</span>
                  </li>
                </ul>
              </div>
            ) : null}

            {fieldErrors.password ? (
              <p role="alert" className="text-xs font-medium text-red-500">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            size="xl"
            loading={loading}
            className="mt-1 w-full rounded-lg"
          >
            {loading ? "Creating Account..." : "Register"}
          </Button>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
