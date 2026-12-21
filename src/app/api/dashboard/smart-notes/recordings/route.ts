import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import {
  isPublicSupabaseConfigured,
  isServerSupabaseAdminConfigured,
} from "@/lib/env";
import { transcribeMeetingAudio } from "@/lib/providers/ai";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB
const NORMALIZED_AUDIO_MIMES: Record<string, string> = {
  "audio/webm": "audio/webm",
  "video/webm": "audio/webm",
  "audio/ogg": "audio/ogg",
  "audio/mp4": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-m4a": "audio/x-m4a",
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
};

function sanitizeAudioName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return cleaned || "meeting-recording.webm";
}

/**
 * Issues a short-lived (120s) signed playback URL for an authorized private meeting recording
 * (`GET /api/dashboard/smart-notes/recordings?id=<recordingId>`). Never returns a public URL.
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
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json({ error: "Account suspended." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "Valid recording id is required." },
      { status: 400 }
    );
  }

  // RLS strictly validates the caller owns the recording or holds active workspace permission
  const { data: row, error: fetchErr } = await supabase
    .from("meeting_recordings")
    .select("id, user_id, workspace_id, meeting_note_id, storage_path, mime_type, retention_expires_at")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !row || !row.storage_path) {
    return NextResponse.json(
      { error: "Recording not found." },
      { status: 404 }
    );
  }

  if (row.workspace_id) {
    const wsCtx = await resolveActiveWorkspaceContext(user.id);
    if (
      wsCtx.workspaceId !== row.workspace_id ||
      !hasModulePermission({
        role: wsCtx.role,
        module: "smart_notes",
        action: "view",
        moduleOverrides: wsCtx.modulePermissions,
        viewerShares: wsCtx.viewerShares,
        recordId: row.meeting_note_id ?? row.id,
      })
    ) {
      return NextResponse.json(
        { error: "You do not have permission to access this meeting recording." },
        { status: 403 }
      );
    }
  } else if (row.user_id !== user.id) {
    return NextResponse.json(
      { error: "Recording not found." },
      { status: 404 }
    );
  }

  if (
    row.retention_expires_at &&
    Date.parse(row.retention_expires_at) <= Date.now()
  ) {
    return NextResponse.json(
      { error: "This recording has reached its 90-day retention expiry." },
      { status: 410 }
    );
  }

  const storageClient =
    row.user_id !== user.id && isServerSupabaseAdminConfigured()
      ? createAdminClient()
      : supabase;
  const { data: signed, error: signErr } = await storageClient.storage
    .from("meeting-recordings")
    .createSignedUrl(row.storage_path, 120);

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: "Unable to create temporary playback URL." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      signedUrl: signed.signedUrl,
      mimeType: row.mime_type,
      expiresInSeconds: 120,
    },
    { status: 200 }
  );
}

/**
 * Private AI Notetaker audio recording upload & transcription endpoint (`POST /api/dashboard/smart-notes/recordings`).
 * Enforces explicit participant consent (`consentConfirmed === "true"`), private storage (`meeting-recordings`),
 * 90-day retention tracking, and never returns public recording URLs.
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
      { error: "Please sign in to save meeting recordings." },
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
      { error: "You do not have permission to record meetings in this workspace." },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart form payload." },
      { status: 400 }
    );
  }

  const consentConfirmed = formData.get("consentConfirmed") === "true";
  if (!consentConfirmed) {
    return NextResponse.json(
      {
        error:
          "Explicit participant recording consent confirmation is required before storing a meeting recording.",
      },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Please provide a recorded audio file." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Recording must be between 1 byte and 25 MB." },
      { status: 400 }
    );
  }

  const rawMime = (file.type || "audio/webm").split(";")[0].trim().toLowerCase();
  const baseMime = NORMALIZED_AUDIO_MIMES[rawMime];
  if (!baseMime) {
    return NextResponse.json(
      { error: `Unsupported audio format (${rawMime || "unknown"}).` },
      { status: 400 }
    );
  }

  const durationRaw = Number(formData.get("durationSeconds") ?? 0);
  const durationSeconds =
    Number.isFinite(durationRaw) && durationRaw >= 0 && durationRaw <= 28800
      ? Math.round(durationRaw)
      : null;

  const rawConnectionId = String(formData.get("connectionId") ?? "").trim();
  const connectionId = z.string().uuid().safeParse(rawConnectionId).success
    ? rawConnectionId
    : null;

  const rawConsentNote = String(formData.get("consentNote") ?? "").trim().slice(0, 300);

  const safeName = sanitizeAudioName(file.name || "meeting-recording.webm");
  const storagePath = `${user.id}/${Date.now()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage
    .from("meeting-recordings")
    .upload(storagePath, buffer, {
      contentType: baseMime,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      {
        error:
          uploadError.message ||
          "Unable to upload recording to private meeting storage. Confirm the latest V1 migration has been applied.",
      },
      { status: 500 }
    );
  }

  const now = new Date();
  const retentionExpiresAt = new Date(
    now.getTime() + 90 * 24 * 60 * 60 * 1000
  ).toISOString();

  // Attempt transcription via configured AI provider (honest fallback if unconfigured)
  const transcription = await transcribeMeetingAudio({
    buffer,
    mimeType: baseMime === "video/webm" ? "audio/webm" : baseMime,
    fileName: safeName,
  });

  const recordingStatus = transcription.ok
    ? "transcribed"
    : transcription.unconfigured
      ? "transcription_unavailable"
      : "failed";

  const baseInsertPayload = {
    user_id: user.id,
    workspace_id: wsCtx.workspaceId,
    connection_id: connectionId,
    storage_path: storagePath,
    mime_type: baseMime,
    file_size_bytes: file.size,
    duration_seconds: durationSeconds,
    consent_confirmed: true,
    consent_confirmed_at: now.toISOString(),
    consent_note:
      rawConsentNote ||
      "User confirmed all meeting participants were informed and consented prior to recording.",
    transcript: transcription.ok ? transcription.transcript : null,
    status: recordingStatus,
    retention_expires_at: retentionExpiresAt,
  };

  let { data: inserted, error: dbError } = await supabase
    .from("meeting_recordings")
    .insert({
      ...baseInsertPayload,
      ...(wsCtx.workspaceId && wsCtx.departmentName?.trim()
        ? { department_name: wsCtx.departmentName.trim() }
        : {}),
    } as typeof baseInsertPayload)
    .select(
      "id, mime_type, file_size_bytes, duration_seconds, consent_confirmed_at, status, retention_expires_at, created_at"
    )
    .single();

  // Graceful compatibility before Migration #15 adds `department_name` to `meeting_recordings`
  if (
    dbError &&
    (dbError.code === "42703" ||
      dbError.code === "PGRST204" ||
      (dbError.message ?? "").includes("department_name"))
  ) {
    const fallback = await supabase
      .from("meeting_recordings")
      .insert(baseInsertPayload)
      .select(
        "id, mime_type, file_size_bytes, duration_seconds, consent_confirmed_at, status, retention_expires_at, created_at"
      )
      .single();
    inserted = fallback.data;
    dbError = fallback.error;
  }

  if (dbError || !inserted) {
    // Best-effort cleanup of uploaded private file if DB insert failed
    await supabase.storage.from("meeting-recordings").remove([storagePath]);
    return NextResponse.json(
      {
        error:
          dbError?.message ||
          "Unable to persist meeting recording metadata. Ensure V1 migrations are applied.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      recording: {
        id: inserted.id,
        mimeType: inserted.mime_type,
        fileSizeBytes: inserted.file_size_bytes,
        durationSeconds: inserted.duration_seconds,
        consentConfirmedAt: inserted.consent_confirmed_at,
        status: inserted.status,
        retentionExpiresAt: inserted.retention_expires_at,
        createdAt: inserted.created_at,
      },
      transcript: transcription.ok ? transcription.transcript : null,
      transcriptionProvider: transcription.ok ? transcription.provider : null,
      transcriptionNotice: transcription.ok ? null : transcription.error,
    },
    { status: 201 }
  );
}

/**
 * Deletes a private meeting recording owned by the authenticated user (and removes its storage object).
 */
export async function DELETE(request: NextRequest) {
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
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json({ error: "Account suspended." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "Valid recording id is required." },
      { status: 400 }
    );
  }

  const { data: row, error: fetchErr } = await supabase
    .from("meeting_recordings")
    .select("id, storage_path, user_id, workspace_id, meeting_note_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !row) {
    return NextResponse.json(
      { error: "Recording not found." },
      { status: 404 }
    );
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (row.workspace_id) {
    if (
      wsCtx.workspaceId !== row.workspace_id ||
      !hasModulePermission({
        role: wsCtx.role,
        module: "smart_notes",
        action: "delete",
        moduleOverrides: wsCtx.modulePermissions,
        viewerShares: wsCtx.viewerShares,
        recordId: row.meeting_note_id ?? row.id,
      })
    ) {
      return NextResponse.json(
        { error: "You do not have permission to delete this meeting recording." },
        { status: 403 }
      );
    }
  } else if (row.user_id !== user.id || wsCtx.workspaceId !== null) {
    return NextResponse.json(
      { error: "Recording not found in your active workspace." },
      { status: 404 }
    );
  }

  const storageClient =
    row.user_id !== user.id && isServerSupabaseAdminConfigured()
      ? createAdminClient()
      : supabase;
  await storageClient.storage
    .from("meeting-recordings")
    .remove([row.storage_path]);
  const { error: delErr } = await supabase
    .from("meeting_recordings")
    .delete()
    .eq("id", id);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
