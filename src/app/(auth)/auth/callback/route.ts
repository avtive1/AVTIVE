import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { isPublicSupabaseConfigured } from "@/lib/env";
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
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedHost) {
    const protocol = forwardedProto || url.protocol.replace(":", "") || "https";
    return `${protocol}://${forwardedHost}`;
  }

  const host = request.headers.get("host");
  if (host) {
    return `${url.protocol}//${host}`;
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
  const oauthError = searchParams.get("error");
  const oauthDescription = searchParams.get("error_description") ?? "";

  if (oauthError) {
    const errorCode = oauthDescription.toLowerCase().includes("not enabled")
      ? "google_not_configured"
      : "auth_callback_failed";
    return NextResponse.redirect(`${origin}/login?error=${errorCode}`);
  }

  const defaultNext =
    typeParam === "recovery" ? "/update-password" : "/onboarding/welcome";
  const nextPath = sanitizeRedirectPath(rawNext, defaultNext);

  if (!isPublicSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=auth_not_configured`);
  }

  try {
    const supabase = await createClient();

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const onboardingCompleted = Boolean(
          data.user?.user_metadata?.onboarding_completed
        );
        const resolvedNext =
          nextPath === "/onboarding/welcome" && onboardingCompleted
            ? "/dashboard"
            : nextPath;
        return NextResponse.redirect(`${origin}${resolvedNext}`);
      }
    }

    if (tokenHash && typeParam && ALLOWED_OTP_TYPES.has(typeParam as EmailOtpType)) {
      const { error } = await supabase.auth.verifyOtp({
        type: typeParam as EmailOtpType,
        token_hash: tokenHash,
      });
      if (!error) {
        return NextResponse.redirect(`${origin}${nextPath}`);
      }
    }
  } catch {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
