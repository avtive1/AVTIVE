"use client";

import {
  getConfiguredOAuthProviders,
  getGoogleClientId,
  getPublicSupabaseEnv,
  isPublicSupabaseConfigured,
} from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { setBrowserSessionMode } from "@/lib/supabase/session-persistence";
import {
  clearPendingAccountType,
  readPendingAccountType,
  savePendingAccountType,
} from "./account-type-intent";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resolvePostAuthDestination,
  sanitizeRedirectPath,
  updatePasswordSchema,
  verifyOtpSchema,
} from "./auth.schemas";
import type { AccountType, AuthActionResult, OAuthProvider } from "./auth.types";
import {
  clearOtpResendCooldown,
  startOtpResendCooldown,
} from "./otp-cooldown";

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

function resolveBrowserAuthOrigin(): string {
  if (typeof window === "undefined") {
    return "https://www.avtive.app";
  }
  const hostname = (window.location?.hostname ?? "").toLowerCase();
  if (hostname === "avtive.app") {
    return "https://www.avtive.app";
  }
  return window.location.origin;
}

export async function registerWithEmail(input: {
  fullName: string;
  email: string;
  password: string;
  accountType: "self" | "team";
  next?: string;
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

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const safeNext = input.next ? sanitizeRedirectPath(input.next, "") : "";
  const isWorkspaceInviteFlow =
    safeNext.startsWith("/workspaces/invite/") ||
    safeNext.startsWith("/join-workspace/");
  const effectiveAccountType: AccountType = isWorkspaceInviteFlow
    ? "self"
    : parsed.data.accountType;

  // Server-side domain & DNS/MX deliverability check (rejects non-existent domains
  // and RFC 7505 Null MX domains such as abcemail.com before triggering signup mail).
  if (typeof fetch === "function") {
    try {
      const validateRes = await fetch("/api/auth/validate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      if (validateRes.status === 400) {
        const validateJson = (await validateRes.json().catch(() => ({}))) as {
          error?: string;
        };
        const msg =
          validateJson.error ||
          "Please enter a valid email address with an active mail domain.";
        return {
          ok: false,
          fieldErrors: { email: msg },
          formError: msg,
        };
      }
      if (validateRes.status === 429) {
        return {
          ok: false,
          formError: "Too many attempts right now. Please wait a moment and try again.",
        };
      }
    } catch {
      // Fail open on transient validation endpoint / network errors so valid users are not blocked.
    }
  }

  try {
    setBrowserSessionMode(true);
    const supabase = createClient();
    const callbackNext = safeNext || "/onboarding/photo";
    const callbackParams = new URLSearchParams({
      next: callbackNext,
      accountType: effectiveAccountType,
    });

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${resolveBrowserAuthOrigin()}/auth/callback?${callbackParams.toString()}`,
        data: {
          full_name: parsed.data.fullName,
          account_type: effectiveAccountType,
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
      clearPendingAccountType();
      return {
        ok: true,
        redirectTo: callbackNext,
      };
    }

    startOtpResendCooldown(normalizedEmail);
    const verifyParams = new URLSearchParams({ email: normalizedEmail });
    if (effectiveAccountType === "team") {
      verifyParams.set("accountType", "team");
    }
    if (safeNext) {
      verifyParams.set("next", safeNext);
    }

    return {
      ok: true,
      redirectTo: `/verify-email?${verifyParams.toString()}`,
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
  next?: string;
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

    const safeNext = input.next ? sanitizeRedirectPath(input.next, "") : "";
    notifySessionEventInBrowser({
      event: "login",
      provider: "password",
      dedupeKey: `${data.user.last_sign_in_at ?? ""}:password`,
    });
    if (safeNext && safeNext !== "/" && safeNext !== "/dashboard") {
      return {
        ok: true,
        redirectTo: safeNext,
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
  flow?: "signup" | "email";
  next?: string;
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
    const otpType = input.flow === "email" ? "email" : "signup";

    const { error: verifyError } = await supabase.auth.verifyOtp({
      email,
      token: parsed.data.token,
      type: otpType,
    });

    if (verifyError) {
      const errInfo = verifyError as {
        message?: string;
        status?: number;
        code?: string;
      };
      const errCode = (errInfo.code ?? "").toLowerCase();
      const errMsg = (errInfo.message ?? "").toLowerCase();

      if (
        errInfo.status === 429 ||
        errCode.includes("rate_limit") ||
        errMsg.includes("rate limit") ||
        errMsg.includes("too many")
      ) {
        const msg = formatSafeAuthError(
          errInfo,
          "Too many verification attempts. Please wait a moment and try again."
        );
        return { ok: false, fieldErrors: { token: msg }, formError: msg };
      }

      if (
        errCode === "otp_expired" ||
        errMsg.includes("expired")
      ) {
        const msg =
          "This verification code has expired. Please request a new 6-digit code.";
        return { ok: false, fieldErrors: { token: msg }, formError: msg };
      }

      if (
        errMsg.includes("already") ||
        errMsg.includes("used") ||
        errMsg.includes("confirmed")
      ) {
        const msg =
          "This verification code has already been used or your email is already verified. Try logging in or request a new code.";
        return { ok: false, fieldErrors: { token: msg }, formError: msg };
      }

      const msg = formatSafeAuthError(
        errInfo,
        "Invalid, expired, or already-used verification code. Check the latest 6-digit code or request a new one."
      );
      return {
        ok: false,
        fieldErrors: { token: msg },
        formError: msg,
      };
    }

    const pendingAtVerify = readPendingAccountType();
    if (pendingAtVerify === "team") {
      await supabase.auth
        .updateUser({ data: { account_type: "team" } })
        .catch(() => {});
    }

    clearOtpResendCooldown(email);
    clearPendingAccountType();
    const safeNext = input.next ? sanitizeRedirectPath(input.next, "") : "";

    return {
      ok: true,
      redirectTo: safeNext || "/onboarding/photo",
      message: "Email verified successfully.",
    };
  } catch {
    return {
      ok: false,
      formError: "Verification failed. Please try again.",
    };
  }
}

export async function resendVerificationOtp(
  email: string,
  options?: { next?: string; accountType?: AccountType }
): Promise<AuthActionResult> {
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

  const safeNext = options?.next ? sanitizeRedirectPath(options.next, "") : "";

  try {
    const supabase = createClient();
    const callbackNext = safeNext || "/onboarding/photo";
    const callbackParams = new URLSearchParams({ next: callbackNext });
    if (options?.accountType) {
      callbackParams.set("accountType", options.accountType);
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: trimmed,
      options: {
        emailRedirectTo: `${resolveBrowserAuthOrigin()}/auth/callback?${callbackParams.toString()}`,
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

    startOtpResendCooldown(trimmed);
    const verifyParams = new URLSearchParams({ email: trimmed });
    if (options?.accountType === "team") {
      verifyParams.set("accountType", "team");
    }
    if (safeNext) {
      verifyParams.set("next", safeNext);
    }

    return {
      ok: true,
      redirectTo: `/verify-email?${verifyParams.toString()}`,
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

/**
 * Exchanges a Google Identity Services ID token with Supabase Auth using the
 * matching raw nonce (Supabase verifies SHA-256(rawNonce) === id_token.nonce),
 * preserves onboarding account-type intent for incomplete accounts without
 * overwriting completed accounts, and resolves the sanitized post-auth route.
 */
export async function signInWithGoogleIdToken(input: {
  credential: string;
  nonce: string;
  next?: string;
  accountType?: AccountType;
}): Promise<AuthActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: UNCONFIGURED_AUTH_MESSAGE };
  }

  const configured = getConfiguredOAuthProviders();
  if (!configured.google || !getGoogleClientId()) {
    return {
      ok: false,
      formError: "Google sign-in is not configured for this environment.",
    };
  }

  const credential = typeof input.credential === "string" ? input.credential.trim() : "";
  const rawNonce = typeof input.nonce === "string" ? input.nonce : "";
  if (!credential) {
    return {
      ok: false,
      formError: "Google sign-in was cancelled or did not return a valid credential.",
    };
  }
  if (!rawNonce) {
    return {
      ok: false,
      formError: "Security nonce is missing. Please try signing in with Google again.",
    };
  }

  try {
    setBrowserSessionMode(true);
    const supabase = createClient();

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: credential,
      nonce: rawNonce,
    });

    if (error || !data.user) {
      const lowered = (error?.message ?? "").toLowerCase();
      if (lowered.includes("nonce")) {
        return {
          ok: false,
          formError:
            "Google sign-in security check failed. Please click the Google button to try again.",
        };
      }
      if (lowered.includes("not enabled") || lowered.includes("provider is not enabled")) {
        return {
          ok: false,
          formError:
            "Google sign-in is not enabled in Supabase Auth yet. Enable the Google provider in your Supabase Dashboard under Authentication -> Providers.",
        };
      }
      return {
        ok: false,
        formError: formatSafeAuthError(
          error as { message?: string; status?: number; code?: string } | null,
          "Unable to sign in with Google right now. Please try again."
        ),
      };
    }

    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    const safeNext = input.next ? sanitizeRedirectPath(input.next, "") : "";
    const isWorkspaceInviteFlow =
      safeNext.startsWith("/workspaces/invite/") ||
      safeNext.startsWith("/join-workspace/");
    const requestedAccountType = isWorkspaceInviteFlow
      ? "self"
      : input.accountType === "team" || input.accountType === "self"
        ? input.accountType
        : readPendingAccountType();

    // Never allow an unverified Google identity to bypass email verification.
    if (!data.user.email_confirmed_at && data.user.email) {
      const normalizedEmail = data.user.email.trim().toLowerCase();
      await supabase.auth
        .signInWithOtp({
          email: normalizedEmail,
          options: { shouldCreateUser: false },
        })
        .catch(() => {});
      const verifyParams = new URLSearchParams({
        email: normalizedEmail,
        flow: "email",
      });
      if (input.next) {
        verifyParams.set("next", sanitizeRedirectPath(input.next, "/onboarding/photo"));
      }
      if (requestedAccountType === "team") {
        verifyParams.set("accountType", "team");
      }
      return {
        ok: true,
        redirectTo: `/verify-email?${verifyParams.toString()}`,
      };
    }

    // Persist onboarding intent ("self" | "team") only for accounts that have
    // not completed onboarding yet; never overwrite completed accounts.
    if (requestedAccountType && !meta.onboarding_completed) {
      await supabase.auth
        .updateUser({ data: { account_type: requestedAccountType } })
        .catch(() => {});
    }

    clearPendingAccountType();

    notifySessionEventInBrowser({
      event: "login",
      provider: "google",
      dedupeKey: `${data.user.last_sign_in_at ?? ""}:google`,
    });

    const redirectTo = resolvePostAuthDestination(
      input.next,
      meta,
      "/onboarding/photo"
    );

    return { ok: true, redirectTo };
  } catch {
    return {
      ok: false,
      formError: "Unable to complete Google sign-in right now. Please try again.",
    };
  }
}

export async function signInWithOAuthProvider(
  provider: OAuthProvider,
  options?: { next?: string; accountType?: AccountType }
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
    const safeNext = options?.next
      ? sanitizeRedirectPath(options.next, "/onboarding/photo")
      : "/onboarding/photo";
    const isWorkspaceInviteFlow =
      safeNext.startsWith("/workspaces/invite/") ||
      safeNext.startsWith("/join-workspace/");
    const callbackParams = new URLSearchParams({ next: safeNext });
    if (isWorkspaceInviteFlow) {
      callbackParams.set("accountType", "self");
    } else if (options?.accountType === "team" || options?.accountType === "self") {
      savePendingAccountType(options.accountType);
      callbackParams.set("accountType", options.accountType);
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${resolveBrowserAuthOrigin()}/auth/callback?${callbackParams.toString()}`,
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

function notifySessionEventInBrowser(
  payload:
    | { event: "login"; provider: "password" | "google" | "oauth"; dedupeKey?: string }
    | { event: "logout"; reason: "manual" | "inactivity_timeout"; dedupeKey?: string }
): void {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  try {
    void fetch("/api/auth/session-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // Non-blocking: never fail login/logout on notification errors
  }
}

export async function signOutUser(options?: {
  reason?: "manual" | "inactivity_timeout";
  notify?: boolean;
}): Promise<void> {
  setBrowserSessionMode(true);
  if (!isPublicSupabaseConfigured()) {
    return;
  }

  // Send logout email BEFORE clearing Supabase auth cookies so the server can
  // still identify the authenticated user. Internal cleanup calls pass notify: false.
  if (
    options?.notify !== false &&
    typeof window !== "undefined" &&
    typeof fetch === "function"
  ) {
    try {
      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller
        ? window.setTimeout(() => controller.abort(), 3000)
        : null;
      await fetch("/api/auth/session-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        signal: controller?.signal,
        body: JSON.stringify({
          event: "logout",
          reason: options?.reason ?? "manual",
        }),
      }).catch(() => {});
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    } catch {
      // Never block sign-out if email notification fails
    }
  }

  const supabase = createClient();
  await supabase.auth.signOut();
}
