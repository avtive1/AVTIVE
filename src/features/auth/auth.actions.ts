"use client";

import {
  getConfiguredOAuthProviders,
  getPublicSupabaseEnv,
  isPublicSupabaseConfigured,
} from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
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
    const supabase = createClient();
    const normalizedEmail = parsed.data.email.toLowerCase();

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding/welcome`,
        data: {
          full_name: parsed.data.fullName,
          account_type: parsed.data.accountType,
        },
      },
    });

    if (error) {
      const lowered = error.message.toLowerCase();
      if (lowered.includes("already registered") || lowered.includes("already exists")) {
        return {
          ok: false,
          fieldErrors: { email: "Email already exists" },
          formError: "Email already exists",
        };
      }

      return {
        ok: false,
        formError: error.message || "Unable to create account.",
      };
    }

    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        ok: false,
        fieldErrors: { email: "Email already exists" },
        formError: "Email already exists",
      };
    }

    if (data.session) {
      return {
        ok: true,
        redirectTo: "/onboarding/welcome",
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

      return {
        ok: false,
        fieldErrors: { password: "Incorrect Password" },
        formError: "Invalid email or password.",
      };
    }

    const onboardingCompleted = Boolean(
      data.user.user_metadata?.onboarding_completed
    );

    return {
      ok: true,
      redirectTo: onboardingCompleted ? "/dashboard" : "/onboarding/welcome",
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
      const { error: emailOtpError } = await supabase.auth.verifyOtp({
        email,
        token: parsed.data.token,
        type: "email",
      });

      if (emailOtpError) {
        return {
          ok: false,
          fieldErrors: { token: "Invalid or expired verification code." },
          formError: "Invalid or expired verification code.",
        };
      }
    }

    return {
      ok: true,
      redirectTo: "/onboarding/welcome",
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
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding/welcome`,
      },
    });

    if (error) {
      return {
        ok: false,
        formError: error.message || "Unable to resend verification code.",
      };
    }

    return {
      ok: true,
      redirectTo: `/verify-email?email=${encodeURIComponent(trimmed)}`,
      message: "A new verification code has been sent to your email.",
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
        formError:
          error.message === "Auth session missing!"
            ? "Your password reset link has expired or is invalid. Please request a new reset link."
            : error.message || "Failed to update password.",
      };
    }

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

    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/onboarding/welcome`,
      },
    });

    if (error || !data?.url) {
      return {
        ok: false,
        formError:
          error?.message || "Unable to start social sign-in. Please try again.",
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
  if (!isPublicSupabaseConfigured()) {
    return;
  }

  const supabase = createClient();
  await supabase.auth.signOut();
}
