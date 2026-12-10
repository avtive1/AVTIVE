import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { publicLeadSubmitSchema } from "@/features/leads/leads.schemas";
import { normalizePublicLeadSource } from "@/features/leads/leads.types";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Public visitor lead submission endpoint (`POST /api/public/leads`).
 * Uses the tightly scoped `submit_public_lead` Postgres RPC for sliding-window rate limiting,
 * offline idempotency deduplication, pending connection creation, and follow-up job scheduling.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = publicLeadSubmitSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Please review the submitted details.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const normalizedSource = normalizePublicLeadSource(data.source);
  const ipHash = sha256Hex(extractClientIp(request)).slice(0, 24);
  const rateKey = `lead:${data.slug}:${ipHash}`;

  const responseToken = crypto.randomBytes(24).toString("hex");
  const responseTokenHash = sha256Hex(responseToken);

  try {
    const supabase = await createClient();
    const { data: rpcResult, error } = await supabase.rpc("submit_public_lead", {
      p_slug: data.slug,
      p_rate_key: rateKey,
      p_source: normalizedSource,
      p_client_submission_id: data.clientSubmissionId,
      p_visitor_name: data.visitorName,
      p_visitor_email: data.visitorEmail || null,
      p_visitor_phone: data.visitorPhone || null,
      p_location: data.location || null,
      p_custom_fields: data.customFields,
      p_communication_consent: data.communicationConsent,
      p_submitted_offline_at: data.submittedOfflineAt ?? null,
      p_response_token_hash: responseTokenHash,
    });

    if (error) {
      if (
        error.code === "PGRST202" ||
        error.code === "42883" ||
        error.code === "PGRST205" ||
        error.code === "42P01"
      ) {
        return NextResponse.json(
          {
            error:
              "Lead capture database migration (Stage 4) is awaiting approval and push to Supabase.",
          },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: "Could not submit your details right now. Please try again." },
        { status: 500 }
      );
    }

    const result = (rpcResult ?? {}) as {
      status?: string;
      submission_id?: string;
      connection_id?: string;
      follow_up_scheduled?: boolean;
    };

    switch (result.status) {
      case "created":
        return NextResponse.json(
          {
            status: "created",
            submissionId: result.submission_id ?? null,
            connectionId: result.connection_id ?? null,
            followUpScheduled: Boolean(result.follow_up_scheduled),
            responseUrl: `/c/${responseToken}`,
          },
          { status: 201 }
        );
      case "duplicate":
        return NextResponse.json(
          {
            status: "duplicate",
            submissionId: result.submission_id ?? null,
            connectionId: result.connection_id ?? null,
          },
          { status: 200 }
        );
      case "rate_limited":
        return NextResponse.json(
          {
            error:
              "Too many submissions from this connection. Please wait a few minutes before retrying.",
          },
          { status: 429 }
        );
      case "disabled":
        return NextResponse.json(
          { error: "Lead capture is currently disabled on this digital card." },
          { status: 403 }
        );
      case "not_found":
        return NextResponse.json(
          { error: "This digital card could not be found or is private." },
          { status: 404 }
        );
      default:
        return NextResponse.json(
          { error: "Unable to process submission." },
          { status: 400 }
        );
    }
  } catch {
    return NextResponse.json(
      { error: "Unexpected error while submitting your contact details." },
      { status: 500 }
    );
  }
}
