import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { generateStructuredMeetingNotes } from "@/lib/providers/ai";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const smartNotesRequestSchema = z.object({
  title: z.string().trim().min(1, "Meeting title is required.").max(140),
  rawInput: z
    .string()
    .trim()
    .min(10, "Please enter at least 10 characters of meeting content.")
    .max(15000, "Meeting content must be 15,000 characters or fewer."),
  connectionName: z.string().trim().max(120).optional().nullable(),
});

/**
 * Authenticated AI meeting notes generation endpoint (`POST /api/dashboard/smart-notes`).
 * Strictly requires a configured AI provider (`GEMINI_API_KEY` or `OPENAI_API_KEY`);
 * never fabricates meeting notes when unconfigured.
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
      { error: "Please sign in to generate Smart Notes." },
      { status: 401 }
    );
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json({ error: "Account suspended." }, { status: 403 });
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "smart_notes",
      action: "create",
      moduleOverrides: wsCtx.modulePermissions,
    })
  ) {
    return NextResponse.json(
      { error: "You do not have permission to generate Smart Notes in this workspace." },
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

  const parsed = smartNotesRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid meeting content." },
      { status: 400 }
    );
  }

  const result = await generateStructuredMeetingNotes({
    title: parsed.data.title,
    rawInput: parsed.data.rawInput,
    connectionName: parsed.data.connectionName ?? null,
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
      notes: result.notes,
    },
    { status: 200 }
  );
}
