import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { parseAccountTypeParam } from "@/features/auth/account-type-intent";
import {
  resolvePostAuthDestination,
  sanitizeRedirectPath,
} from "@/features/auth/auth.schemas";
import { sendAuthNotificationEmail } from "@/lib/auth/auth-notifications";
import { signActivityCookieValue } from "@/lib/auth/session-activity-server";
import {
  ACTIVITY_COOKIE_NAME,
  getSessionInactivityTimeoutMs,
  LAST_LOGIN_EMAIL_COOKIE_NAME,
} from "@/lib/auth/session-timeout";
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
        // Never grant direct protected access if the provider returned an unverified email.
        if (typeParam !== "recovery" && data.user && !data.user.email_confirmed_at && data.user.email) {
          const verifyParams = new URLSearchParams({
            email: data.user.email.trim().toLowerCase(),
            flow: "email",
          });
          if (nextPath) verifyParams.set("next", nextPath);
          if (requestedAccountType === "team") {
            verifyParams.set("accountType", "team");
          }
          return NextResponse.redirect(`${origin}/verify-email?${verifyParams.toString()}`);
        }
        const resolvedNext = resolvePostAuthDestination(nextPath, meta, defaultNext);
        const redirectResponse = NextResponse.redirect(`${origin}${resolvedNext}`);

        if (data.user && typeParam !== "recovery") {
          const isHttps = origin.startsWith("https://");
          const signedActivity = await signActivityCookieValue(data.user.id, Date.now());
          redirectResponse.cookies.set(ACTIVITY_COOKIE_NAME, signedActivity, {
            httpOnly: true,
            sameSite: "lax",
            secure: isHttps,
            path: "/",
            maxAge: Math.ceil(getSessionInactivityTimeoutMs() / 1000) + 60,
          });
          if (data.user.email) {
            const dedupeKey = `${data.user.last_sign_in_at ?? ""}:oauth`;
            const userName =
              (typeof meta.full_name === "string" && meta.full_name.trim()) ||
              (typeof meta.name === "string" && meta.name.trim()) ||
              data.user.email.split("@")[0] ||
              null;
            await sendAuthNotificationEmail({
              type: "login",
              userId: data.user.id,
              email: data.user.email,
              userName,
              provider: "oauth",
              userAgent: request.headers.get("user-agent"),
              dedupeKey,
            }).catch(() => {});
            redirectResponse.cookies.set(LAST_LOGIN_EMAIL_COOKIE_NAME, dedupeKey, {
              httpOnly: true,
              sameSite: "lax",
              secure: isHttps,
              path: "/",
              maxAge: 60 * 5,
            });
          }
        }
        return redirectResponse;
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
        const resolvedNext = resolvePostAuthDestination(nextPath, meta, defaultNext);
        return NextResponse.redirect(`${origin}${resolvedNext}`);
      }
    }
  } catch {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
