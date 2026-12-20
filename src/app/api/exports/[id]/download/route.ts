import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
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
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  const { data: row, error } = await supabase
    .from("export_requests")
    .select("id, workspace_id, storage_path, file_name, expires_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !row || !row.storage_path) {
    return NextResponse.json({ error: "Export not found." }, { status: 404 });
  }

  // Re-verify active workspace membership before allowing workspace export download
  if (row.workspace_id) {
    const [{ data: membership }, { data: ws }] = await Promise.all([
      supabase
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", row.workspace_id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("workspaces")
        .select("status, archived_at")
        .eq("id", row.workspace_id)
        .maybeSingle(),
    ]);
    if (
      !membership?.role ||
      !ws ||
      ws.archived_at ||
      (ws.status && ws.status !== "active")
    ) {
      return NextResponse.json(
        { error: "Workspace access is no longer active for this export." },
        { status: 403 }
      );
    }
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
