import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isPublicSupabaseConfigured } from "@/lib/env";
import {
  getOtterConversation,
  getOtterProviderStatus,
  isUserAuthorizedForOtterApi,
  listOtterConversations,
  submitOtterRecordingUrl,
} from "@/lib/providers/otter";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const otterPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("submit_recording"),
    audioUrl: z.string().trim().min(1, "Recording URL is required.").max(2000),
    title: z.string().trim().max(140).optional(),
  }),
  z.object({
    action: z.literal("fetch_conversation"),
    conversationId: z
      .string()
      .trim()
      .min(3, "Otter conversation ID is required.")
      .max(128),
  }),
]);

/**
 * Authenticated Otter.ai status & conversation listing/lookup endpoint.
 */
export async function GET(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to access Otter.ai imports." },
      { status: 401 }
    );
  }

  const status = getOtterProviderStatus();
  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversationId")?.trim();
  const wantsList = searchParams.get("list") === "1";

  if (!conversationId && !wantsList) {
    return NextResponse.json({ ok: true, status }, { status: 200 });
  }

  if (!status.configured) {
    return NextResponse.json(
      {
        ok: false,
        unconfigured: true,
        status,
        error:
          "Otter.ai Public API is not configured. Direct API imports require an Otter Enterprise workspace with OTTER_API_KEY configured on the server.",
      },
      { status: 503 }
    );
  }

  if (!isUserAuthorizedForOtterApi(user.id)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Your account is not authorized to access the shared Otter.ai Enterprise workspace. Use manual Otter .txt upload or paste instead.",
      },
      { status: 403 }
    );
  }

  if (conversationId) {
    const res = await getOtterConversation(conversationId);
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, unconfigured: res.unconfigured, error: res.error },
        { status: res.statusCode }
      );
    }
    return NextResponse.json(
      { ok: true, conversation: res.data },
      { status: 200 }
    );
  }

  const listRes = await listOtterConversations(15);
  if (!listRes.ok) {
    return NextResponse.json(
      { ok: false, unconfigured: listRes.unconfigured, error: listRes.error },
      { status: listRes.statusCode }
    );
  }

  return NextResponse.json(
    { ok: true, conversations: listRes.data },
    { status: 200 }
  );
}

/**
 * Authenticated Otter.ai submission or conversation transcript fetch endpoint.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to import from Otter.ai." },
      { status: 401 }
    );
  }

  const status = getOtterProviderStatus();
  if (!status.configured) {
    return NextResponse.json(
      {
        ok: false,
        unconfigured: true,
        error:
          "Otter.ai Public API is not configured. Direct API access requires an Otter Enterprise workspace with OTTER_API_KEY set on the server. Use manual Otter .txt upload or paste instead.",
      },
      { status: 503 }
    );
  }

  if (!isUserAuthorizedForOtterApi(user.id)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Your account is not authorized to access the shared Otter.ai Enterprise workspace. Use manual Otter .txt upload or paste instead.",
      },
      { status: 403 }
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

  const parsed = otterPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid Otter request." },
      { status: 400 }
    );
  }

  if (parsed.data.action === "submit_recording") {
    const res = await submitOtterRecordingUrl({
      audioUrl: parsed.data.audioUrl,
      title: parsed.data.title,
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error },
        { status: res.statusCode }
      );
    }
    return NextResponse.json(
      {
        ok: true,
        conversationId: res.data.conversationId,
        status: res.data.status,
      },
      { status: 202 }
    );
  }

  const convRes = await getOtterConversation(parsed.data.conversationId);
  if (!convRes.ok) {
    return NextResponse.json(
      { ok: false, error: convRes.error },
      { status: convRes.statusCode }
    );
  }

  return NextResponse.json(
    { ok: true, conversation: convRes.data },
    { status: 200 }
  );
}
