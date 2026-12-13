import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectionResponseSchema } from "@/features/leads/leads.schemas";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

const RESPOND_RATE_WINDOW_MS = 60_000;
const RESPOND_RATE_MAX_REQUESTS = 20;
const respondRateBuckets = new Map<string, number[]>();

function extractClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isRespondRateLimited(key: string): boolean {
  const now = Date.now();
  const cutoff = now - RESPOND_RATE_WINDOW_MS;

  if (respondRateBuckets.size > 500) {
    for (const [bucketKey, timestamps] of respondRateBuckets.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        respondRateBuckets.delete(bucketKey);
      } else {
        respondRateBuckets.set(bucketKey, recent);
      }
    }
  }

  const recent = (respondRateBuckets.get(key) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= RESPOND_RATE_MAX_REQUESTS) {
    respondRateBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  respondRateBuckets.set(key, recent);
  return false;
}

/**
 * Public recipient connection response endpoint (`POST /api/public/connections/respond`).
 * Allows a visitor who connected with a card owner to explicitly Accept or Reject the connection.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const ipKey = sha256Hex(extractClientIp(request)).slice(0, 24);
  if (isRespondRateLimited(ipKey)) {
    return NextResponse.json(
      {
        error:
          "Too many requests from this connection. Please wait a minute before trying again.",
      },
      { status: 429 }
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

  const parsed = connectionResponseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid response payload." },
      { status: 400 }
    );
  }

  const tokenHash = sha256Hex(parsed.data.token);

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("respond_to_connection", {
      p_token_hash: tokenHash,
      p_decision: parsed.data.decision,
    });

    if (error) {
      return NextResponse.json(
        { error: "Unable to update connection status right now." },
        { status: 500 }
      );
    }

    const result = (data ?? {}) as {
      status?: string;
      decision?: string;
      owner_name?: string;
      contact_name?: string;
    };

    if (result.status === "not_found") {
      return NextResponse.json(
        { error: "This connection link is invalid or has expired." },
        { status: 404 }
      );
    }

    if (result.status !== "updated") {
      return NextResponse.json(
        { error: "Unable to record your decision." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        status: "updated",
        decision: result.decision,
        ownerName: result.owner_name ?? "Avtive Member",
        contactName: result.contact_name ?? "",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unexpected error updating connection status." },
      { status: 500 }
    );
  }
}
