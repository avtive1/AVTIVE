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
