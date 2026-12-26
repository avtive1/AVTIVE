"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Lock, Mail, UserCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isPublicSupabaseConfigured } from "@/lib/env";
import {
  buildAuthFlowHref,
  type AuthAttributionParams,
} from "../account-type-intent";
import { loginWithPassword } from "../auth.actions";
import { loginSchema } from "../auth.schemas";
import { AuthSplitLayout } from "./AuthSplitLayout";
import { SocialLoginButtons } from "./SocialLoginButtons";

type LoginFormProps = {
  initialError?: string;
  initialEmail?: string;
  nextPath?: string;
  attribution?: AuthAttributionParams;
};

/**
 * Login view matching Avtive.pdf Pages 3, 20, and 32.
 */
export function LoginForm({
  initialError = "",
  initialEmail = "",
  nextPath = "",
  attribution,
}: LoginFormProps) {
  const router = useRouter();
  const t = useTranslations("auth");
  const isWorkspaceInviteFlow = nextPath.startsWith("/workspaces/invite/");

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [keepLoggedIn, setKeepLoggedIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState(initialError);
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const [prevInitialError, setPrevInitialError] = useState(initialError);
  if (prevInitialError !== initialError) {
    setPrevInitialError(initialError);
    setFormError(initialError);
  }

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
      const result = await loginWithPassword({
        ...clientCheck.data,
        next: nextPath || undefined,
      });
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
      variant="cloud"
      showHandArtwork
      leftArtwork={{
        src: "/images/marketing/auth-hero-portrait.png",
        alt: "Professional checking her smartphone while holding coffee outside a modern building",
        width: 1024,
        height: 1536,
      }}
      topRight={
        <>
          <span className="text-xs sm:text-sm text-gray-500">
            {t("dontHaveAccount")}
          </span>
          <Link
            href={
              isWorkspaceInviteFlow
                ? buildAuthFlowHref("/register", {
                    accountType: "self",
                    next: nextPath,
                    email: initialEmail,
                    attribution,
                  })
                : buildAuthFlowHref("/signup", {
                    next: nextPath || null,
                    email: initialEmail || null,
                    attribution,
                  })
            }
            className="inline-flex h-8 items-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 sm:text-sm"
          >
            {t("register")}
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
            {t("loginTitle")}
          </h1>
          <p className="text-sm text-gray-500">
            {isWorkspaceInviteFlow
              ? t("loginInviteSubtitle")
              : t("loginSubtitle")}
          </p>
        </div>

        <SocialLoginButtons onError={setFormError} nextPath={nextPath || undefined} />

        {!supabaseConfigured ? (
          <Alert variant="warning" className="w-full text-xs">
            Authentication backend is not configured in this environment. Form
            validation runs locally; sign-in requires Supabase keys.
          </Alert>
        ) : null}

        {formError && !fieldErrors.email && !fieldErrors.password ? (
          <Alert variant="error" className="w-full text-xs">
            <p className="font-medium">{formError}</p>
            {unverifiedEmail ? (
              <Link
                href={
                  nextPath
                    ? `/verify-email?email=${encodeURIComponent(unverifiedEmail)}&next=${encodeURIComponent(nextPath)}`
                    : `/verify-email?email=${encodeURIComponent(unverifiedEmail)}`
                }
                className="mt-1 inline-block font-semibold text-[var(--avtive-primary)] underline underline-offset-4"
              >
                Enter verification code
              </Link>
            ) : null}
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="loginEmail" className="text-xs font-medium text-gray-700">
              {t("emailLabel")} <span className="text-[#335CFF]">*</span>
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
                placeholder={t("emailPlaceholder")}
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
              {t("passwordLabel")} <span className="text-[#335CFF]">*</span>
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
                placeholder={t("passwordPlaceholder")}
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
                className="size-4 rounded"
              />
              <label
                htmlFor="keepLoggedIn"
                className="cursor-pointer select-none text-xs text-gray-600 sm:text-sm"
              >
                {t("keepLoggedIn")}
              </label>
            </div>

            <Link
              href="/forgot-password"
              className="text-xs font-medium text-gray-700 underline underline-offset-4 hover:text-[#335CFF] sm:text-sm"
            >
              {t("forgotPassword")}
            </Link>
          </div>

          <Button
            type="submit"
            size="xl"
            loading={loading}
            className="mt-1 w-full rounded-lg"
          >
            {loading ? t("loggingIn") : t("login")}
          </Button>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
