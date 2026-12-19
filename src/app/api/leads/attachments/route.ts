import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
  "text/plain",
]);

/**
 * Private Follow-Up Email Attachment upload endpoint (`POST /api/leads/attachments`).
 * Stores files strictly in the private `follow-up-attachments` bucket scoped to user UUID.
 */
export async function POST(request: NextRequest) {
  if (!isPublicSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase backend is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    !hasModulePermission({
      role: wsCtx.role,
      isPersonal: wsCtx.isPersonal,
      module: "follow_ups",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return NextResponse.json(
      { ok: false, error: "Insufficient permissions for follow-up attachments." },
      { status: 403 }
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "Attachment file is required." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Attachment must be between 1 byte and 10 MB." },
      { status: 400 }
    );
  }

  if (!ALLOWED_MIMES.has(file.type)) {
    return NextResponse.json(
      { ok: false, error: "Supported attachment formats: PDF, DOCX, PNG, JPEG, or TXT." },
      { status: 400 }
    );
  }

  const safeName = file.name
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 100) || "attachment";
  const storagePath = `${user.id}/${randomUUID()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabase.storage
    .from("follow-up-attachments")
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "Could not upload attachment." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      attachment: {
        name: file.name.slice(0, 160),
        path: storagePath,
        size: file.size,
        mimeType: file.type,
      },
    },
    { status: 201 }
  );
}
