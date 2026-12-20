import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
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

function matchesExpectedMagicBytes(buffer: Buffer, mime: string): boolean {
  if (buffer.length === 0) return false;
  if (mime === "application/pdf") {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46
    );
  }
  if (mime === "image/png") {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mime === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (
    mime ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    // DOCX is a ZIP container: PK\x03\x04
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    );
  }
  if (mime === "text/plain") {
    // Reject binary files containing NUL bytes
    return !buffer.subarray(0, 1024).includes(0x00);
  }
  return false;
}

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
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json(
      { ok: false, error: "Account suspended." },
      { status: 403 }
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
  if (!matchesExpectedMagicBytes(buffer, file.type)) {
    return NextResponse.json(
      {
        ok: false,
        error: "File content does not match the declared attachment type.",
      },
      { status: 400 }
    );
  }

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

/**
 * Deletes a user-owned private follow-up attachment (`DELETE /api/leads/attachments?path=...`).
 */
export async function DELETE(request: NextRequest) {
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
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json(
      { ok: false, error: "Account suspended." },
      { status: 403 }
    );
  }

  const storagePath = request.nextUrl.searchParams.get("path")?.trim() ?? "";
  if (
    !storagePath ||
    storagePath.includes("..") ||
    storagePath.includes("\\") ||
    !storagePath.startsWith(`${user.id}/`)
  ) {
    return NextResponse.json(
      { ok: false, error: "Invalid attachment path." },
      { status: 400 }
    );
  }

  const { error } = await supabase.storage
    .from("follow-up-attachments")
    .remove([storagePath]);

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "Could not remove attachment." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
