import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectionResponseSchema } from "@/features/leads/leads.schemas";
import { dispatchUserNotification } from "@/features/notifications/notifications.server";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { extractTrustedClientIp } from "@/lib/security/client-ip";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  classifySupabaseRpcError,
  sanitizeDiagnosticMessage,
} from "@/lib/supabase/rpc-diagnostics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Public recipient connection response endpoint (`POST /api/public/connections/respond`).
 * Uses the server-only Supabase admin client (`service_role`) for durable Postgres rate limiting
 * and single-use `respond_to_connection` execution so tokens cannot be replayed by workspace members.
 */
export async function POST(request: NextRequest) {
  if (!isServerSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Connection response service is not configured on the server. Please try again later.",
      },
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

  const parsed = connectionResponseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid response payload." },
      { status: 400 }
    );
  }

  const ipHash = sha256Hex(extractTrustedClientIp(request)).slice(0, 24);
  const tokenHash = sha256Hex(parsed.data.token);

  try {
    const admin = createAdminClient();

    const { data: rateData, error: rateError } = await admin.rpc(
      "check_public_rate_limit",
      {
        p_bucket_key: `conn-respond:${ipHash}`,
        p_max_hits: 20,
        p_window_seconds: 60,
      }
    );

    if (
      !rateError &&
      rateData &&
      typeof rateData === "object" &&
      (rateData as { allowed?: boolean }).allowed === false
    ) {
      return NextResponse.json(
        {
          error:
            "Too many requests from this connection. Please wait a minute before trying again.",
        },
        { status: 429 }
      );
    }

    const { data, error, status: rpcStatus } = await admin.rpc(
      "respond_to_connection",
      {
        p_token_hash: tokenHash,
        p_decision: parsed.data.decision,
      }
    );

    if (error) {
      const diagnosed = classifySupabaseRpcError(error, rpcStatus);
      console.error("[public/connections/respond] respond_to_connection failed", {
        category: diagnosed.category,
        code: diagnosed.code,
        upstreamStatus: diagnosed.upstreamStatus,
        message: diagnosed.sanitizedMessage,
      });
      return NextResponse.json(
        { error: "Unable to update connection status right now." },
        { status: diagnosed.httpStatus }
      );
    }

    const result = (data ?? {}) as {
      status?: string;
      decision?: string;
      owner_user_id?: string;
      connection_id?: string;
      owner_name?: string;
      contact_name?: string;
    };

    if (result.status === "not_found") {
      return NextResponse.json(
        { error: "This connection link is invalid or has expired." },
        { status: 404 }
      );
    }

    if (result.status === "expired") {
      return NextResponse.json(
        { error: "This connection response link has expired." },
        { status: 410 }
      );
    }

    if (result.status === "already_responded") {
      return NextResponse.json(
        {
          status: "already_responded",
          decision: result.decision,
          error: "A response has already been recorded for this connection.",
        },
        { status: 409 }
      );
    }

    if (result.status !== "updated") {
      return NextResponse.json(
        { error: "Unable to record your decision." },
        { status: 400 }
      );
    }

    if (result.owner_user_id) {
      const contactLabel = result.contact_name || "A contact";
      const decisionLabel = result.decision || parsed.data.decision;
      await dispatchUserNotification({
        userId: result.owner_user_id,
        category: "networking",
        type: "connection_responded",
        title: `${contactLabel} ${decisionLabel} your connection`,
        body: `${contactLabel} marked your connection request as ${decisionLabel}.`,
        connectionId: result.connection_id ?? null,
        skipInApp: true,
      }).catch(() => {});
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
  } catch (err) {
    console.error("[public/connections/respond] unexpected exception", {
      category: "unexpected_exception",
      message: sanitizeDiagnosticMessage(err),
    });
    return NextResponse.json(
      { error: "Unexpected error updating connection status." },
      { status: 500 }
    );
  }
}
