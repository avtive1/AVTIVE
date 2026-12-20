"use client";

import {
  getConfiguredOAuthProviders,
  getPublicSupabaseEnv,
  isPublicSupabaseConfigured,
} from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { setBrowserSessionMode } from "@/lib/supabase/session-persistence";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  updatePasswordSchema,
  verifyOtpSchema,
} from "./auth.schemas";
import type { AuthActionResult, OAuthProvider } from "./auth.types";

const UNCONFIGURED_AUTH_MESSAGE =
  "Authentication service is not configured yet. Configure Supabase environment variables to continue.";

const REGISTRATION_CONFLICT_MESSAGE =
  "We couldn't complete registration with this email. If you already have an account, please log in or use Forgot Password.";

function formatSafeAuthError(
  error: { message?: string; status?: number; code?: string } | null | undefined,
  fallback: string
): string {
  const lowered = (error?.message ?? "").toLowerCase();
  const code = (error?.code ?? "").toLowerCase();

  if (
    error?.status === 429 ||
    code.includes("rate_limit") ||
    lowered.includes("rate limit") ||
    lowered.includes("too many") ||
    lowered.includes("for security purposes")
  ) {
    return "Too many attempts right now. Please wait a moment and try again.";
  }
  if (
    code === "email_address_not_authorized" ||
    lowered.includes("not authorized")
  ) {
    return "This email address is not authorized to receive verification emails right now. Please use another email or contact support.";
  }
  if (code === "email_address_invalid" || lowered.includes("invalid email")) {
    return "Please enter a valid email address.";
  }
  if (code === "weak_password" || lowered.includes("password should")) {
    return "Password does not meet security requirements. Use at least 8 characters with 1 uppercase letter, 1 lowercase letter, and 1 number.";
  }
  if (
    code === "signup_disabled" ||
    code === "email_provider_disabled" ||
    lowered.includes("signups not allowed") ||
    lowered.includes("email logins are disabled")
  ) {
    return "New account registration is currently unavailable. Please try again later.";
  }
  if (
    code.includes("redirect") ||
    lowered.includes("redirect") ||
    lowered.includes("invalid redirect")
  ) {
    return "Authentication redirect is not allowed for this site URL. Please contact support.";
  }
  if (
    code === "otp_expired" ||
    lowered.includes("token has expired") ||
    lowered.includes("otp expired")
  ) {
    return "This verification code has expired. Please request a new 6-digit code.";
  }
  if (
    code === "unexpected_failure" ||
    lowered.includes("error sending") ||
    lowered.includes("smtp") ||
    lowered.includes("mailer")
  ) {
    return "We couldn't dispatch the verification email right now. Please wait a moment and try again.";
  }
  return fallback;
}

function zodFieldErrors(
  issues: { path: (string | number)[]; message: string }[]
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

export async function registerWithEmail(input: {
  fullName: string;
  email: string;
  password: string;
  accountType: "self" | "team";
}): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      formError: parsed.error.issues[0]?.message ?? "Please review your details.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_AUTH_MESSAGE };
  }

  try {
    setBrowserSessionMode(true);
    const supabase = createClient();
    const normalizedEmail = parsed.data.email.trim().toLowerCase();

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding/photo`,
        data: {
          full_name: parsed.data.fullName,
          account_type: parsed.data.accountType,
        },
      },
    });

    if (error) {
      const lowered = (error.message ?? "").toLowerCase();
      const code = ((error as { code?: string }).code ?? "").toLowerCase();
      if (
        code === "user_already_exists" ||
        code === "email_exists" ||
        lowered.includes("already registered") ||
        lowered.includes("already exists") ||
        lowered.includes("already been registered")
      ) {
        return {
          ok: false,
          fieldErrors: { email: REGISTRATION_CONFLICT_MESSAGE },
          formError: REGISTRATION_CONFLICT_MESSAGE,
          showRecoveryLinks: true,
        };
      }

      return {
        ok: false,
        formError: formatSafeAuthError(
          error as { message?: string; status?: number; code?: string },
          "Unable to create your account right now. Please try again."
        ),
      };
    }

    // Supabase returns an obfuscated user object with an empty identities array when
    // an email is already registered and email confirmation is enabled.
    const isObfuscatedExistingAccount =
      !data.user ||
      !Array.isArray(data.user.identities) ||
      data.user.identities.length === 0;

    if (!data.session && isObfuscatedExistingAccount) {
      return {
        ok: false,
        fieldErrors: { email: REGISTRATION_CONFLICT_MESSAGE },
        formError: REGISTRATION_CONFLICT_MESSAGE,
        showRecoveryLinks: true,
      };
    }

    if (data.session) {
      return {
        ok: true,
        redirectTo: "/onboarding/photo",
      };
    }

    return {
      ok: true,
      redirectTo: `/verify-email?email=${encodeURIComponent(normalizedEmail)}`,
    };
  } catch {
    return {
      ok: false,
      formError: "Unable to create account. Please try again.",
    };
  }
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
  keepLoggedIn: boolean;
}): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      formError: parsed.error.issues[0]?.message ?? "Invalid login details.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_AUTH_MESSAGE };
  }

  try {
    // Apply browser session-only vs persistent cookie policy before sign-in writes auth cookies.
    setBrowserSessionMode(parsed.data.keepLoggedIn);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
    });

    if (error || !data.user) {
      const lowered = (error?.message ?? "").toLowerCase();
      if (lowered.includes("email not confirmed")) {
        const normalizedEmail = parsed.data.email.toLowerCase();
        return {
          ok: false,
          formError: "Please verify your email address before signing in.",
          needsVerificationEmail: normalizedEmail,
        };
      }

      if (
        error?.status === 429 ||
        lowered.includes("rate limit") ||
        lowered.includes("too many")
      ) {
        return {
          ok: false,
          formError: "Too many sign-in attempts. Please wait a moment and try again.",
        };
      }

      if (
        lowered.includes("invalid login credentials") ||
        lowered.includes("invalid credentials")
      ) {
        return {
          ok: false,
          fieldErrors: { password: "Incorrect email or password." },
          formError: "Invalid email or password.",
        };
      }

      return {
        ok: false,
        formError: formatSafeAuthError(
          error as { message?: string; status?: number; code?: string },
          "Unable to sign in right now. Please try again."
        ),
      };
    }

    const onboardingCompleted = Boolean(
      data.user.user_metadata?.onboarding_completed
    );
    const hasAvatar = Boolean(
      typeof data.user.user_metadata?.avatar_url === "string" &&
        data.user.user_metadata.avatar_url.trim()
    );

    return {
      ok: true,
      redirectTo: onboardingCompleted
        ? "/dashboard"
        : hasAvatar
          ? "/onboarding/welcome"
          : "/onboarding/photo",
    };
  } catch {
    return {
      ok: false,
      formError: "Something went wrong. Please try again.",
    };
  }
}

export async function verifyEmailOtp(input: {
  email: string;
  token: string;
}): Promise<AuthActionResult> {
  const parsed = verifyOtpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      formError: parsed.error.issues[0]?.message ?? "Invalid verification code.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_AUTH_MESSAGE };
  }

  try {
    const supabase = createClient();
    const email = parsed.data.email.toLowerCase();

    const { error: signupError } = await supabase.auth.verifyOtp({
      email,
      token: parsed.data.token,
      type: "signup",
    });

    if (signupError) {
      const signupErrInfo = signupError as {
        message?: string;
        status?: number;
        code?: string;
      };
      const signupCode = (signupErrInfo.code ?? "").toLowerCase();
      const signupMsg = (signupErrInfo.message ?? "").toLowerCase();

      // Do not burn a second rate-limited verifyOtp attempt when rate-limited or expired.
      if (
        signupErrInfo.status === 429 ||
        signupCode.includes("rate_limit") ||
        signupMsg.includes("rate limit") ||
        signupMsg.includes("too many")
      ) {
        const msg = formatSafeAuthError(
          signupErrInfo,
          "Too many verification attempts. Please wait a moment and try again."
        );
        return { ok: false, fieldErrors: { token: msg }, formError: msg };
      }
      if (
        signupCode === "otp_expired" ||
        signupMsg.includes("expired")
      ) {
        const msg =
          "This verification code has expired. Please request a new 6-digit code.";
        return { ok: false, fieldErrors: { token: msg }, formError: msg };
      }

      const { error: emailOtpError } = await supabase.auth.verifyOtp({
        email,
        token: parsed.data.token,
        type: "email",
      });

      if (emailOtpError) {
        const emailErrInfo = emailOtpError as {
          message?: string;
          status?: number;
          code?: string;
        };
        const msg = formatSafeAuthError(
          emailErrInfo,
          "Invalid or expired verification code."
        );
        return {
          ok: false,
          fieldErrors: { token: msg },
          formError: msg,
        };
      }
    }

    return {
      ok: true,
      redirectTo: "/onboarding/photo",
      message: "Email verified successfully.",
    };
  } catch {
    return {
      ok: false,
      formError: "Verification failed. Please try again.",
    };
  }
}

export async function resendVerificationOtp(email: string): Promise<AuthActionResult> {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed) {
    return {
      ok: false,
      formError: "Email address is missing. Please register again.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_AUTH_MESSAGE };
  }

  try {
    const supabase = createClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: trimmed,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding/photo`,
      },
    });

    if (error) {
      return {
        ok: false,
        formError: formatSafeAuthError(
          error as { message?: string; status?: number; code?: string },
          "Unable to resend verification code right now. Please try again."
        ),
      };
    }

    return {
      ok: true,
      redirectTo: `/verify-email?email=${encodeURIComponent(trimmed)}`,
      message:
        "Verification code requested. If this email can receive messages, check your inbox and spam folder.",
    };
  } catch {
    return {
      ok: false,
      formError: "Failed to resend verification code.",
    };
  }
}

export async function requestPasswordReset(email: string): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email });
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      formError: parsed.error.issues[0]?.message ?? "Please enter a valid email.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_AUTH_MESSAGE };
  }

  try {
    const response = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: parsed.data.email.toLowerCase() }),
    });

    const data = (await response.json()) as { error?: string; message?: string };
    if (!response.ok) {
      return {
        ok: false,
        fieldErrors: { email: data.error || "Unable to request password reset." },
        formError: data.error || "Unable to request password reset.",
      };
    }

    return {
      ok: true,
      redirectTo: "/forgot-password",
      message:
        data.message ||
        "If an account exists for that email, a password reset link has been sent.",
    };
  } catch {
    return {
      ok: false,
      formError: "Failed to send password reset request.",
    };
  }
}

export async function updateUserPassword(input: {
  password: string;
  confirmPassword: string;
}): Promise<AuthActionResult> {
  const parsed = updatePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      formError: parsed.error.issues[0]?.message ?? "Please review your password.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_AUTH_MESSAGE };
  }

  try {
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      return {
        ok: false,
        formError: (error.message ?? "").toLowerCase().includes("session")
          ? "Your password reset link has expired or is invalid. Please request a new reset link."
          : formatSafeAuthError(
              error as { message?: string; status?: number; code?: string },
              "Failed to update password."
            ),
      };
    }

    // Clear the temporary recovery session so signing in again with the new password is clean
    await supabase.auth.signOut().catch(() => {});

    return {
      ok: true,
      redirectTo: "/login",
      message: "Password updated successfully.",
    };
  } catch {
    return {
      ok: false,
      formError: "Something went wrong. Please try again.",
    };
  }
}

export async function signInWithOAuthProvider(
  provider: OAuthProvider
): Promise<AuthActionResult> {
  const configured = getConfiguredOAuthProviders();
  const isEnabled =
    (provider === "google" && configured.google) ||
    (provider === "apple" && configured.apple) ||
    (provider === "linkedin_oidc" && configured.linkedin);

  if (!isEnabled) {
    return {
      ok: false,
      formError: "This social sign-in provider is not configured.",
    };
  }

  try {
    const { url, publishableKey } = getPublicSupabaseEnv();
    const settingsRes = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
    }).catch(() => null);

    if (settingsRes?.ok) {
      const settings = (await settingsRes.json()) as {
        external?: Record<string, boolean>;
      };
      const externalKey =
        provider === "linkedin_oidc" ? "linkedin_oidc" : provider;
      if (settings.external && settings.external[externalKey] === false) {
        const providerLabel =
          provider === "google"
            ? "Google"
            : provider === "apple"
              ? "Apple"
              : "LinkedIn";
        return {
          ok: false,
          formError: `${providerLabel} sign-in is not enabled in Supabase Auth yet. Enable the ${providerLabel} provider in your Supabase Dashboard under Authentication -> Providers.`,
        };
      }
    }

    setBrowserSessionMode(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/onboarding/photo`,
      },
    });

    if (error || !data?.url) {
      return {
        ok: false,
        formError: formatSafeAuthError(
          error as { message?: string; status?: number; code?: string } | null,
          "Unable to start social sign-in. Please try again."
        ),
      };
    }

    return { ok: true, redirectTo: data.url };
  } catch {
    return {
      ok: false,
      formError: "Unable to start social sign-in. Please try again.",
    };
  }
}

export async function signOutUser(): Promise<void> {
  setBrowserSessionMode(true);
  if (!isPublicSupabaseConfigured()) {
    return;
  }

  const supabase = createClient();
  await supabase.auth.signOut();
}
