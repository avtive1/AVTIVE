import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { dispatchUserNotification } from "@/features/notifications/notifications.server";
import { publicRecommendationSubmissionSchema } from "@/features/recommendations/recommendations.schemas";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { extractTrustedClientIp } from "@/lib/security/client-ip";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveRateKey(request: NextRequest): string {
  const ip = extractTrustedClientIp(request);
  return crypto
    .createHash("sha256")
    .update(`rec-submit:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Public recommendation submission endpoint (`POST /api/public/recommendations`).
 * Calls `service_role`-only rate-limited RPC `submit_public_recommendation`.
 * Every submitted recommendation enters `pending_approval` and is never auto-published.
 */
export async function POST(request: NextRequest) {
  if (!isServerSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Recommendation submission service is not configured on the server." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = publicRecommendationSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please review your recommendation." },
      { status: 400 }
    );
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(parsed.data.token)
    .digest("hex");

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("submit_public_recommendation", {
    p_token_hash: tokenHash,
    p_rate_key: resolveRateKey(request),
    p_recommender_name: parsed.data.recommenderName,
    p_recommender_position: parsed.data.recommenderPosition,
    p_rating: parsed.data.rating,
    p_content: parsed.data.content,
  });

  if (error) {
    return NextResponse.json(
      { error: "Could not submit your recommendation right now." },
      { status: 500 }
    );
  }

  const payload =
    data && typeof data === "object"
      ? (data as {
          ok?: boolean;
          error?: string;
          status?: string;
          recommendation_id?: string;
          owner_user_id?: string;
        })
      : null;

  const succeeded =
    payload?.status === "pending_approval" || payload?.ok === true;

  if (!succeeded) {
    const code = payload?.status ?? payload?.error;
    const status =
      code === "rate_limited"
        ? 429
        : code === "already_submitted"
          ? 409
          : code === "expired"
            ? 410
            : 400;
    const message =
      code === "rate_limited"
        ? "Too many submissions from your connection. Please try again later."
        : code === "already_submitted"
          ? "A recommendation has already been submitted for this invitation link."
          : code === "expired"
            ? "This recommendation invitation link has expired."
            : "This recommendation link is invalid or no longer active.";
    return NextResponse.json({ error: message }, { status });
  }

  // `submit_public_recommendation` inserts the in-app notification atomically when
  // enabled in `notification_preferences`; dispatch optional email channel here.
  if (payload?.owner_user_id) {
    await dispatchUserNotification({
      userId: payload.owner_user_id,
      category: "networking",
      type: "recommendation_submitted",
      title: "New Recommendation Received",
      body: `${parsed.data.recommenderName} submitted a ${parsed.data.rating}-star recommendation awaiting your approval.`,
      skipInApp: true,
    }).catch(() => {});
  }

  return NextResponse.json(
    {
      ok: true,
      id: payload?.recommendation_id ?? null,
      status: payload?.status ?? "pending_approval",
      message:
        "Thank you! Your recommendation has been submitted and is pending the profile owner's approval.",
    },
    { status: 201 }
  );
}
