import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import {
  getOtterConversation,
  getOtterProviderStatus,
  verifyOtterWebhookSignature,
} from "@/lib/providers/otter";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database.types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const otterWebhookSchema = z.object({
  event: z.string().trim().min(1),
  conversation_id: z.string().trim().min(3).max(128).optional(),
  data: z
    .object({
      conversation_id: z.string().trim().min(3).max(128).optional(),
      id: z.string().trim().min(3).max(128).optional(),
      user_id: z.string().uuid().optional(),
      workspace_id: z.string().uuid().optional().nullable(),
    })
    .optional(),
  user_id: z.string().uuid().optional(),
});

/**
 * Verified Otter.ai webhook receiver listening for `conversation.completed`.
 * Validates HMAC-SHA256 webhook signature, fetches the authoritative transcript
 * server-side from Otter's Public API, and inserts idempotently into `meeting_notes`.
 */
export async function POST(request: NextRequest) {
  const otterStatus = getOtterProviderStatus();
  if (!otterStatus.webhookConfigured) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Otter.ai webhook secret (OTTER_WEBHOOK_SECRET) is not configured on this server.",
      },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signatureHeader =
    request.headers.get("x-otter-signature") ??
    request.headers.get("x-webhook-signature") ??
    request.headers.get("x-hub-signature-256");

  if (!verifyOtterWebhookSignature(rawBody, signatureHeader)) {
    return NextResponse.json(
      { ok: false, error: "Invalid or missing Otter webhook signature." },
      { status: 401 }
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON webhook payload." },
      { status: 400 }
    );
  }

  const parsed = otterWebhookSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Malformed Otter webhook event payload." },
      { status: 400 }
    );
  }

  if (parsed.data.event !== "conversation.completed") {
    return NextResponse.json(
      { ok: true, ignored: true, event: parsed.data.event },
      { status: 200 }
    );
  }

  const conversationId =
    parsed.data.conversation_id ??
    parsed.data.data?.conversation_id ??
    parsed.data.data?.id ??
    "";

  if (!conversationId) {
    return NextResponse.json(
      { ok: false, error: "Missing conversation_id in Otter webhook payload." },
      { status: 400 }
    );
  }

  const targetUserId =
    parsed.data.user_id ??
    parsed.data.data?.user_id ??
    process.env.OTTER_DEFAULT_USER_ID?.trim() ??
    "";

  if (!z.string().uuid().safeParse(targetUserId).success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No valid Avtive user_id was mapped for this Otter webhook event.",
      },
      { status: 422 }
    );
  }

  if (!isServerSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "SUPABASE_SECRET_KEY is required to persist server-side Otter webhook imports.",
      },
      { status: 503 }
    );
  }

  // Always fetch authoritative transcript server-side via Otter API
  const convRes = await getOtterConversation(conversationId);
  if (!convRes.ok) {
    return NextResponse.json(
      { ok: false, error: convRes.error },
      { status: convRes.statusCode }
    );
  }

  const conv = convRes.data;
  if (!conv.transcriptText.trim()) {
    return NextResponse.json(
      { ok: false, error: "Otter conversation returned no transcript text." },
      { status: 422 }
    );
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("meeting_notes")
    .select("id")
    .eq("user_id", targetUserId)
    .eq("external_source", "otter")
    .eq("external_id", conversationId)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { ok: true, duplicate: true, noteId: existing.id },
      { status: 200 }
    );
  }

  const structuredNotes = {
    summary: conv.summary,
    keyPoints: conv.insights,
    actionItems: conv.actionItems,
    decisions: [] as string[],
    followUpQuestions: [] as string[],
  };

  const requestedWorkspaceId = parsed.data.data?.workspace_id ?? null;
  let validatedWorkspaceId: string | null = null;
  if (requestedWorkspaceId) {
    const [{ data: membership }, { data: wsMeta }] = await Promise.all([
      admin
        .from("workspace_members")
        .select("workspace_id")
        .eq("workspace_id", requestedWorkspaceId)
        .eq("user_id", targetUserId)
        .maybeSingle(),
      admin
        .from("workspaces")
        .select("is_personal")
        .eq("id", requestedWorkspaceId)
        .maybeSingle(),
    ]);

    if (!membership) {
      return NextResponse.json(
        {
          ok: false,
          error: "Target user is not a member of the specified workspace.",
        },
        { status: 403 }
      );
    }
    // Personal workspace records always store workspace_id = null so they appear in Personal views
    validatedWorkspaceId = wsMeta?.is_personal ? null : requestedWorkspaceId;
  }

  const { data: inserted, error: insertError } = await admin
    .from("meeting_notes")
    .insert({
      user_id: targetUserId,
      workspace_id: validatedWorkspaceId,
      title: conv.title.slice(0, 140),
      meeting_date: conv.createdAt ?? new Date().toISOString(),
      raw_input: conv.transcriptText.slice(0, 15000),
      structured_notes: structuredNotes as unknown as Json,
      provider_used: "otter",
      external_source: "otter",
      external_id: conversationId,
    })
    .select("id")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json(
        { ok: true, duplicate: true },
        { status: 200 }
      );
    }
    console.error("[webhooks/otter] failed to save meeting note", {
      code: insertError.code ?? "unknown",
    });
    return NextResponse.json(
      { ok: false, error: "Unable to save Otter meeting note." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { ok: true, duplicate: false, noteId: inserted.id },
    { status: 201 }
  );
}
