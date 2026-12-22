import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { waitlistUnsubscribeSchema } from "@/features/marketing/waitlist.schemas";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { extractTrustedClientIp } from "@/lib/security/client-ip";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  classifySupabaseRpcError,
  sanitizeDiagnosticMessage,
} from "@/lib/supabase/rpc-diagnostics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Server-side marketing waitlist unsubscribe handler
 * (`POST /api/marketing/unsubscribe` and legacy alias `POST /api/unsubscribe`).
 *
 * Supports both:
 * - Signed cryptographic `token` generated for new waitlist emails
 * - Backward-compatible legacy `userId` links sent by the previous website
 *   (matched against `legacy_source_id` or UUID `id` in `marketing_waitlist_leads`)
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = waitlistUnsubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ??
          "Invalid unsubscribe request parameters.",
      },
      { status: 400 }
    );
  }

  if (!isServerSupabaseAdminConfigured()) {
    console.error("[marketing/unsubscribe] server admin client misconfigured", {
      category: "missing_config",
    });
    return NextResponse.json(
      {
        ok: false,
        error:
          "Unsubscribe service is temporarily unavailable on this environment.",
      },
      { status: 503 }
    );
  }

  const clientIp = extractTrustedClientIp(request);
  const ipHash = sha256Hex(clientIp).slice(0, 24);
  const rateKey = `unsubscribe:${ipHash}`;

  const { token, userId, reason } = parsed.data;

  try {
    const admin = createAdminClient();

    const { data: rateData, error: rateError } = await admin.rpc(
      "check_public_rate_limit",
      {
        p_bucket_key: rateKey,
        p_max_hits: 15,
        p_window_seconds: 600,
      }
    );

    if (
      !rateError &&
      rateData &&
      typeof rateData === "object" &&
      "allowed" in rateData &&
      (rateData as { allowed?: boolean }).allowed === false
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many requests. Please wait a few minutes and try again.",
        },
        { status: 429 }
      );
    }

    let lookupQuery = admin
      .from("marketing_waitlist_leads")
      .select("id, is_subscribed");

    if (token) {
      lookupQuery = lookupQuery.eq("unsubscribe_token_hash", sha256Hex(token));
    } else if (userId) {
      if (UUID_REGEX.test(userId)) {
        lookupQuery = lookupQuery.or(
          `id.eq.${userId},legacy_source_id.eq.${userId}`
        );
      } else {
        lookupQuery = lookupQuery.eq("legacy_source_id", userId);
      }
    }

    const { data: subscriber, error: lookupError } =
      await lookupQuery.maybeSingle();

    if (lookupError) {
      const diagnosed = classifySupabaseRpcError(lookupError);
      console.error("[marketing/unsubscribe] lookup failed", {
        category: diagnosed.category,
        code: diagnosed.code,
        message: diagnosed.sanitizedMessage,
      });
      return NextResponse.json(
        {
          ok: false,
          error:
            diagnosed.category === "missing_migration"
              ? "Waitlist preference service is awaiting database activation."
              : "Could not process your unsubscribe request right now.",
        },
        { status: diagnosed.httpStatus }
      );
    }

    if (!subscriber) {
      return NextResponse.json(
        {
          ok: false,
          error: "We could not find a matching waitlist subscription for this link.",
        },
        { status: 404 }
      );
    }

    if (!subscriber.is_subscribed) {
      return NextResponse.json(
        {
          ok: true,
          alreadyUnsubscribed: true,
          message: "You are already unsubscribed from Avtive marketing emails.",
        },
        { status: 200 }
      );
    }

    const { error: updateError } = await admin
      .from("marketing_waitlist_leads")
      .update({
        is_subscribed: false,
        unsubscribe_reason: reason || null,
        unsubscribed_at: new Date().toISOString(),
      })
      .eq("id", subscriber.id);

    if (updateError) {
      const diagnosed = classifySupabaseRpcError(updateError);
      console.error("[marketing/unsubscribe] update failed", {
        category: diagnosed.category,
        code: diagnosed.code,
        message: diagnosed.sanitizedMessage,
      });
      return NextResponse.json(
        {
          ok: false,
          error: "Failed to save your unsubscribe preference. Please try again.",
        },
        { status: diagnosed.httpStatus }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        alreadyUnsubscribed: false,
        message: "Successfully unsubscribed from Avtive marketing emails.",
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[marketing/unsubscribe] unexpected server exception", {
      category: "unexpected_exception",
      message: sanitizeDiagnosticMessage(err),
    });
    return NextResponse.json(
      { ok: false, error: "Unexpected error processing unsubscribe request." },
      { status: 500 }
    );
  }
}
