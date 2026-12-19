import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Issues a fresh short-lived (60s) signed download URL for a user-owned private export (`GET /api/exports/[id]/download`).
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid export ID." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: row, error } = await supabase
    .from("export_requests")
    .select("id, storage_path, file_name, expires_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !row || !row.storage_path) {
    return NextResponse.json({ error: "Export not found." }, { status: 404 });
  }

  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return NextResponse.json(
      { error: "This export link has expired. Generate a new export." },
      { status: 410 }
    );
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from("data-exports")
    .createSignedUrl(row.storage_path, 60, {
      download: row.file_name || "avtive-export",
    });

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: "Unable to create secure download link." },
      { status: 500 }
    );
  }

  return NextResponse.redirect(signed.signedUrl);
}
