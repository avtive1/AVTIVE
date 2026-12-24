import { NextResponse, type NextRequest } from "next/server";
import { signActivityCookieValue } from "@/lib/auth/session-activity-server";
import {
  ACTIVITY_COOKIE_NAME,
  getSessionInactivityTimeoutMinutes,
  getSessionInactivityTimeoutMs,
} from "@/lib/auth/session-timeout";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Updates the HMAC-signed `avtive_activity_ts` HttpOnly cookie on genuine user
 * interaction so server-side inactivity checks stay synchronized with the client.
 * Background polling MUST NOT call this endpoint.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json({ ok: true, skipped: true }, { status: 200 });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const nowMs = Date.now();
    const signedValue = await signActivityCookieValue(user.id, nowMs);
    const isHttps =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ||
      request.nextUrl.protocol === "https:";

    const response = NextResponse.json(
      {
        ok: true,
        lastActivityMs: nowMs,
        timeoutMinutes: getSessionInactivityTimeoutMinutes(),
      },
      { status: 200 }
    );

    response.cookies.set(ACTIVITY_COOKIE_NAME, signedValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: Math.ceil(getSessionInactivityTimeoutMs() / 1000) + 60,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to record session activity." },
      { status: 500 }
    );
  }
}
