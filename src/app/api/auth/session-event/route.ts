import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { sendAuthNotificationEmail } from "@/lib/auth/auth-notifications";
import { signActivityCookieValue } from "@/lib/auth/session-activity-server";
import {
  ACTIVITY_COOKIE_NAME,
  getSessionInactivityTimeoutMs,
  LAST_LOGIN_EMAIL_COOKIE_NAME,
} from "@/lib/auth/session-timeout";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const sessionEventSchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("login"),
    provider: z.enum(["password", "google", "oauth"]).optional(),
    dedupeKey: z.string().trim().max(120).optional(),
  }),
  z.object({
    event: z.literal("logout"),
    reason: z.enum(["manual", "inactivity_timeout"]).default("manual"),
    dedupeKey: z.string().trim().max(120).optional(),
  }),
]);

/**
 * Authenticated security event endpoint for login/logout email notifications
 * and activity-cookie lifecycle management.
 *
 * - Always resolves the recipient strictly from `supabase.auth.getUser()` (never
 *   from client-supplied email/userId).
 * - Deduplicates repeated notifications.
 * - Never blocks login or logout on email delivery failures.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json({ ok: true, skipped: true }, { status: 200 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = sessionEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid session event." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const userName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    user.email.split("@")[0] ||
    null;
  const userAgent = request.headers.get("user-agent");
  const isHttps =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ||
    request.nextUrl.protocol === "https:";

  if (parsed.data.event === "login") {
    const dedupeKey =
      parsed.data.dedupeKey ||
      `${user.last_sign_in_at ?? ""}:${parsed.data.provider ?? "login"}`;
    const lastCookie = request.cookies.get(LAST_LOGIN_EMAIL_COOKIE_NAME)?.value;
    const alreadyNotified = Boolean(dedupeKey && lastCookie === dedupeKey);

    let notified = false;
    if (!alreadyNotified) {
      const res = await sendAuthNotificationEmail({
        type: "login",
        userId: user.id,
        email: user.email,
        userName,
        provider: parsed.data.provider ?? "password",
        userAgent,
        dedupeKey,
      });
      notified = res.sent;
    }

    const signedActivity = await signActivityCookieValue(user.id, Date.now());
    const response = NextResponse.json(
      { ok: true, notified, deduped: alreadyNotified },
      { status: 200 }
    );
    response.cookies.set(ACTIVITY_COOKIE_NAME, signedActivity, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: Math.ceil(getSessionInactivityTimeoutMs() / 1000) + 60,
    });
    if (dedupeKey) {
      response.cookies.set(LAST_LOGIN_EMAIL_COOKIE_NAME, dedupeKey, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 60 * 5,
      });
    }
    return response;
  }

  // Logout event: send email BEFORE clearing session cookies while user is identified
  const result = await sendAuthNotificationEmail({
    type: "logout",
    userId: user.id,
    email: user.email,
    userName,
    reason: parsed.data.reason,
    userAgent,
    dedupeKey: parsed.data.dedupeKey ?? null,
  });

  const response = NextResponse.json(
    { ok: true, notified: result.sent, deduped: Boolean(result.deduped) },
    { status: 200 }
  );
  response.cookies.set(ACTIVITY_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(LAST_LOGIN_EMAIL_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
  return response;
}
