import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { parseAccountTypeParam } from "@/features/auth/account-type-intent";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { getSiteUrl, isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function resolveRequestOrigin(request: NextRequest): string {
  const url = new URL(request.url);
  let allowedHost: string | null = null;

  try {
    const configured = new URL(getSiteUrl());
    allowedHost = configured.host.toLowerCase();
  } catch {
    allowedHost = null;
  }

  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const rawForwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const safeProto =
    rawForwardedProto === "http" || rawForwardedProto === "https"
      ? rawForwardedProto
      : url.protocol.replace(":", "") || "https";

  // Normalize bare apex avtive.app to the single canonical www.avtive.app origin
  const isApexAvtive =
    forwardedHost?.toLowerCase() === "avtive.app" ||
    url.hostname.toLowerCase() === "avtive.app";
  if (isApexAvtive) {
    return "https://www.avtive.app";
  }
  // or the actual request host (prevents open redirect via spoofed proxy headers).
  if (
    forwardedHost &&
    /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(forwardedHost) &&
    (forwardedHost.toLowerCase() === url.host.toLowerCase() ||
      (allowedHost !== null && forwardedHost.toLowerCase() === allowedHost))
  ) {
    return `${safeProto}://${forwardedHost}`;
  }

  if (allowedHost && url.hostname === "localhost" && !allowedHost.startsWith("localhost")) {
    return `${safeProto}://${allowedHost}`;
  }

  return url.origin;
}

/**
 * Handles OAuth PKCE code exchange and email verification callbacks from Supabase Auth.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = resolveRequestOrigin(request);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const rawNext = searchParams.get("next");
  const requestedAccountType = parseAccountTypeParam(
    searchParams.get("accountType")
  );
  const oauthError = searchParams.get("error");
  const oauthDescription = searchParams.get("error_description") ?? "";

  if (oauthError) {
    const errorCode = oauthDescription.toLowerCase().includes("not enabled")
      ? "google_not_configured"
      : "auth_callback_failed";
    const safeNext = sanitizeRedirectPath(rawNext, "");
    const nextParam = safeNext ? `&next=${encodeURIComponent(safeNext)}` : "";
    return NextResponse.redirect(`${origin}/login?error=${errorCode}${nextParam}`);
  }

  const defaultNext =
    typeParam === "recovery" ? "/update-password" : "/onboarding/photo";
  const nextPath = sanitizeRedirectPath(rawNext, defaultNext);

  function resolvePostAuthDestination(userMetadata?: Record<string, unknown>) {
    const onboardingCompleted = Boolean(userMetadata?.onboarding_completed);
    const hasAvatar = Boolean(
      typeof userMetadata?.avatar_url === "string" &&
        userMetadata.avatar_url.trim()
    );
    const isOnboardingEntry =
      nextPath === "/onboarding/photo" || nextPath === "/onboarding/welcome";

    if (isOnboardingEntry && onboardingCompleted) {
      return "/dashboard";
    }
    if (nextPath === "/onboarding/photo" && hasAvatar) {
      return "/onboarding/welcome";
    }
    return nextPath;
  }

  if (!isPublicSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=auth_not_configured`);
  }

  try {
    const supabase = await createClient();

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
        // Persist onboarding intent ("self" | "team") only for accounts that have
        // not completed onboarding yet; never grants any workspace role/permission.
        if (requestedAccountType && !meta.onboarding_completed) {
          await supabase.auth
            .updateUser({ data: { account_type: requestedAccountType } })
            .catch(() => {});
        }
        const resolvedNext = resolvePostAuthDestination(meta);
        return NextResponse.redirect(`${origin}${resolvedNext}`);
      }
    }

    if (tokenHash && typeParam && ALLOWED_OTP_TYPES.has(typeParam as EmailOtpType)) {
      const { data, error } = await supabase.auth.verifyOtp({
        type: typeParam as EmailOtpType,
        token_hash: tokenHash,
      });
      if (!error) {
        const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
        if (requestedAccountType && !meta.onboarding_completed) {
          await supabase.auth
            .updateUser({ data: { account_type: requestedAccountType } })
            .catch(() => {});
        }
        const resolvedNext = resolvePostAuthDestination(meta);
        return NextResponse.redirect(`${origin}${resolvedNext}`);
      }
    }
  } catch {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
