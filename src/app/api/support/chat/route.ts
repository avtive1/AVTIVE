import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { generateSupportAssistantReply } from "@/lib/providers/ai";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supportChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Enter a support question.")
    .max(2000, "Message must be 2,000 characters or fewer."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(6000),
      })
    )
    .max(12)
    .default([]),
});

/**
 * Dedicated Customer Support Chatbot endpoint (`POST /api/support/chat`).
 * Strictly isolated from user contacts, Smart Notes, recordings, and workspace data (SUP.01–SUP.03).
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
      { error: "Please sign in to chat with Avtive Support." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = supportChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message." },
      { status: 400 }
    );
  }

  // Deliberately passes ZERO user workspace, contact, or note records
  const result = await generateSupportAssistantReply({
    message: parsed.data.message,
    history: parsed.data.history,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, unconfigured: result.unconfigured },
      { status: result.unconfigured ? 503 : 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    provider: result.provider,
    reply: result.reply,
  });
}
