import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import { getUserConnectionsAndMetrics } from "@/features/leads/leads.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { generateAvtiveAssistantReply } from "@/lib/providers/ai";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const assistantRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question for the Avtive assistant.")
    .max(2000, "Message must be 2,000 characters or fewer."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      })
    )
    .max(12)
    .default([]),
});

/**
 * Authenticated Avtive AI Assistant endpoint (`POST /api/dashboard/assistant`).
 * Scopes user context strictly to the authenticated user's own records via RLS.
 * Returns honest 503 when no server AI provider credentials are configured.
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
      { error: "Please sign in to use the Avtive assistant." },
      { status: 401 }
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

  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message payload." },
      { status: 400 }
    );
  }

  const [profile, connectionsBundle, remindersRes, notesRes] =
    await Promise.all([
      getFullUserProfile(),
      getUserConnectionsAndMetrics(user.id),
      supabase
        .from("reminders")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "scheduled"),
      supabase
        .from("meeting_notes")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
    ]);

  const result = await generateAvtiveAssistantReply({
    message: parsed.data.message,
    history: parsed.data.history,
    userContext: {
      name: profile.card.name,
      title: profile.card.title,
      organization: profile.card.organization,
      profileCompletionPercent: profile.profileCompletionPercent,
      publicSlug: profile.card.usernameSlug,
      entitledTier: profile.entitledTier,
      totalConnections: connectionsBundle.connections.length,
      pendingConnectionsCount: connectionsBundle.connections.filter(
        (c) => c.status === "pending"
      ).length,
      upcomingRemindersCount: remindersRes.count ?? 0,
      savedNotesCount: notesRes.count ?? 0,
      recentConnections: connectionsBundle.connections.slice(0, 5).map((c) => ({
        name: c.contactName,
        source: c.source,
        status: c.status,
        date: c.meetingAt,
      })),
    },
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        unconfigured: result.unconfigured,
      },
      { status: result.unconfigured ? 503 : 502 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      provider: result.provider,
      reply: result.reply,
    },
    { status: 200 }
  );
}
