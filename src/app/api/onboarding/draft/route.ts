import { NextResponse } from "next/server";
import { z } from "zod";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";

export const runtime = "nodejs";

const draftPatchSchema = z.object({
  source: z.enum(["resume", "linkedin", "manual"]).optional(),
  selectedTheme: z.string().trim().max(40).optional(),
  editedFields: z.record(z.string(), z.unknown()).optional(),
});

function isMissingDraftTable(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = (err.code ?? "").toUpperCase();
  const msg = (err.message ?? "").toLowerCase();
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    msg.includes("onboarding_resume_drafts") ||
    msg.includes("schema cache")
  );
}

/**
 * Authenticated, user-scoped persistent onboarding draft endpoint.
 * Strictly isolated via auth.uid() and RLS; never exposes another user's draft.
 */
export async function GET() {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json({ ok: true, draft: null }, { status: 200 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("onboarding_resume_drafts")
    .select("*")
    .eq("user_id", user.id)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (error) {
    if (isMissingDraftTable(error)) {
      return NextResponse.json({ ok: true, draft: null }, { status: 200 });
    }
    return NextResponse.json(
      { ok: false, error: "Unable to load onboarding draft." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, draft: data ?? null }, { status: 200 });
}

export async function PATCH(request: Request) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json({ ok: true, persisted: false }, { status: 200 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = draftPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid draft update." }, { status: 400 });
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data: existing } = await supabase
    .from("onboarding_resume_drafts")
    .select("user_id, source, selected_theme, edited_fields")
    .eq("user_id", user.id)
    .maybeSingle();

  const mergedEdited = {
    ...((existing?.edited_fields && typeof existing.edited_fields === "object" && !Array.isArray(existing.edited_fields))
      ? (existing.edited_fields as Record<string, unknown>)
      : {}),
    ...(parsed.data.editedFields ?? {}),
  };

  const { error } = await supabase.from("onboarding_resume_drafts").upsert(
    {
      user_id: user.id,
      source: parsed.data.source ?? existing?.source ?? "manual",
      selected_theme:
        parsed.data.selectedTheme ?? existing?.selected_theme ?? "basic-classic",
      edited_fields: mergedEdited as Json,
      expires_at: expiresAt,
      updated_at: now.toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    if (isMissingDraftTable(error)) {
      return NextResponse.json({ ok: true, persisted: false }, { status: 200 });
    }
    return NextResponse.json(
      { ok: false, error: "Unable to save onboarding draft." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, persisted: true }, { status: 200 });
}

export async function DELETE() {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { error } = await supabase
    .from("onboarding_resume_drafts")
    .delete()
    .eq("user_id", user.id);

  if (error && !isMissingDraftTable(error)) {
    return NextResponse.json(
      { ok: false, error: "Unable to clear onboarding draft." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
