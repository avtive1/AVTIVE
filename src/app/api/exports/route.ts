import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import {
  generateCsv,
  generatePdfBuffer,
  generateZipBuffer,
  type PdfSection,
  type ZipEntryInput,
} from "@/lib/export/generators";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const exportRequestSchema = z.object({
  modules: z
    .array(
      z.enum([
        "contacts",
        "connection_history",
        "smart_notes",
        "transcripts",
      ])
    )
    .min(1, "Select at least one data module to export."),
  format: z.enum(["csv", "pdf", "zip"]),
});

/**
 * Generates a private workspace-scoped data export in CSV, PDF, or ZIP (`POST /api/exports`).
 * Enforces `contacts:export` / `smart_notes:view` workspace permissions, stores output in the
 * private `data-exports` bucket (24h expiry), and explicitly excludes raw audio recordings.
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
      { error: "Please sign in to export data." },
      { status: 401 }
    );
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return NextResponse.json(
      { error: "Account is suspended." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = exportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid export selection." },
      { status: 400 }
    );
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const { modules, format } = parsed.data;

  // Enforce workspace-level export permissions
  const needsContactsPerm =
    modules.includes("contacts") || modules.includes("connection_history");
  const needsNotesPerm =
    modules.includes("smart_notes") || modules.includes("transcripts");

  if (
    wsCtx.workspaceId &&
    needsContactsPerm &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action: "export",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return NextResponse.json(
      { error: "You do not have permission to export contacts from this workspace." },
      { status: 403 }
    );
  }

  if (
    wsCtx.workspaceId &&
    needsNotesPerm &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "smart_notes",
      action: "view",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return NextResponse.json(
      { error: "You do not have permission to export Smart Notes from this workspace." },
      { status: 403 }
    );
  }

  const scopedWorkspaceId = wsCtx.workspaceId;

  const contactRows: Record<string, unknown>[] = [];
  const connectionRows: Record<string, unknown>[] = [];
  const noteRows: Record<string, unknown>[] = [];
  const transcriptRows: Record<string, unknown>[] = [];

  if (modules.includes("contacts")) {
    const q = supabase
      .from("contacts")
      .select(
        "full_name, title, company, email, phone, website, location, category, relationship_type, source, is_disconnected, notes, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(1000);
    const { data } = scopedWorkspaceId
      ? await q.eq("workspace_id", scopedWorkspaceId)
      : await q.eq("user_id", user.id).is("workspace_id", null);
    for (const r of data ?? []) {
      contactRows.push({
        full_name: r.full_name,
        title: r.title ?? "",
        company: r.company ?? "",
        email: r.email ?? "",
        phone: r.phone ?? "",
        website: r.website ?? "",
        location: r.location ?? "",
        category: r.category ?? "",
        relationship_type: r.relationship_type,
        source: r.source,
        disconnected: r.is_disconnected ? "yes" : "no",
        notes: r.notes ?? "",
        created_at: r.created_at,
      });
    }
  }

  if (modules.includes("connection_history")) {
    const q = supabase
      .from("connections")
      .select(
        "contact_name, contact_title, contact_company, contact_email, contact_phone, location, source, status, follow_up_status, meeting_at, created_at"
      )
      .order("meeting_at", { ascending: false })
      .limit(1000);
    const { data } = scopedWorkspaceId
      ? await q.eq("workspace_id", scopedWorkspaceId)
      : await q.eq("user_id", user.id).is("workspace_id", null);
    for (const r of data ?? []) {
      connectionRows.push({
        contact_name: r.contact_name,
        title: r.contact_title ?? "",
        company: r.contact_company ?? "",
        email: r.contact_email ?? "",
        phone: r.contact_phone ?? "",
        location: r.location ?? "",
        source: r.source,
        status: r.status,
        follow_up_status: r.follow_up_status,
        meeting_at: r.meeting_at,
        created_at: r.created_at,
      });
    }
  }

  if (modules.includes("smart_notes")) {
    const q = supabase
      .from("meeting_notes")
      .select("title, meeting_date, structured_notes, provider_used, created_at")
      .order("meeting_date", { ascending: false })
      .limit(500);
    const { data } = scopedWorkspaceId
      ? await q.eq("workspace_id", scopedWorkspaceId)
      : await q.eq("user_id", user.id).is("workspace_id", null);
    for (const r of data ?? []) {
      const sn =
        r.structured_notes && typeof r.structured_notes === "object"
          ? (r.structured_notes as Record<string, unknown>)
          : {};
      noteRows.push({
        title: r.title,
        meeting_date: r.meeting_date,
        summary: typeof sn.summary === "string" ? sn.summary : "",
        key_points: Array.isArray(sn.keyPoints)
          ? sn.keyPoints.join(" | ")
          : "",
        action_items: Array.isArray(sn.actionItems)
          ? sn.actionItems.join(" | ")
          : "",
        provider: r.provider_used ?? "manual",
        created_at: r.created_at,
      });
    }
  }

  if (modules.includes("transcripts")) {
    const q = supabase
      .from("meeting_recordings")
      .select(
        "id, duration_seconds, consent_confirmed_at, status, transcript, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(300);
    const { data } = scopedWorkspaceId
      ? await q.eq("workspace_id", scopedWorkspaceId)
      : await q.eq("user_id", user.id).is("workspace_id", null);
    for (const r of data ?? []) {
      transcriptRows.push({
        recording_id: r.id,
        recorded_at: r.created_at,
        duration_seconds: r.duration_seconds ?? 0,
        consent_confirmed_at: r.consent_confirmed_at,
        status: r.status,
        transcript: r.transcript ?? "(Transcript unavailable)",
      });
    }
  }

  const timestamp = new Date().toISOString().slice(0, 10);
  const pdfSections: PdfSection[] = [];
  if (modules.includes("contacts")) {
    pdfSections.push({
      heading: `Contacts (${contactRows.length})`,
      lines: contactRows.map(
        (c) =>
          `${c.full_name}${c.company ? ` (${c.company})` : ""} - ${c.email || "No email"} | ${c.phone || "No phone"} [${c.relationship_type}]`
      ),
    });
  }
  if (modules.includes("connection_history")) {
    pdfSections.push({
      heading: `Connection History (${connectionRows.length})`,
      lines: connectionRows.map(
        (c) =>
          `${c.contact_name} via ${c.source} (${c.status}) - ${c.email || ""} ${c.phone || ""} on ${String(c.meeting_at).slice(0, 10)}`
      ),
    });
  }
  if (modules.includes("smart_notes")) {
    pdfSections.push({
      heading: `Smart Notes (${noteRows.length})`,
      lines: noteRows.map(
        (n) =>
          `${n.title} (${String(n.meeting_date).slice(0, 10)}): ${n.summary || "No summary"}`
      ),
    });
  }
  if (modules.includes("transcripts")) {
    pdfSections.push({
      heading: `AI Notetaker Transcripts (${transcriptRows.length})`,
      lines: transcriptRows.map(
        (t) =>
          `Recording ${String(t.recorded_at).slice(0, 10)} (${t.status}): ${String(t.transcript).slice(0, 400)}`
      ),
    });
  }

  let fileBuffer: Buffer;
  let mimeType: string;
  let fileName: string;

  if (format === "pdf") {
    fileBuffer = generatePdfBuffer({
      title: "Avtive Workspace Data Export",
      subtitle: `Exported on ${new Date().toUTCString()} | Raw audio recordings excluded by default`,
      sections: pdfSections,
    });
    mimeType = "application/pdf";
    fileName = `avtive-export-${timestamp}.pdf`;
  } else if (format === "csv") {
    const combinedRows: Record<string, unknown>[] = [
      ...contactRows.map((r) => ({ module: "contacts", ...r })),
      ...connectionRows.map((r) => ({ module: "connection_history", ...r })),
      ...noteRows.map((r) => ({ module: "smart_notes", ...r })),
      ...transcriptRows.map((r) => ({ module: "transcripts", ...r })),
    ];
    const headerSet = new Set<string>(["module"]);
    for (const row of combinedRows) {
      Object.keys(row).forEach((k) => headerSet.add(k));
    }
    fileBuffer = Buffer.from(
      generateCsv(Array.from(headerSet), combinedRows),
      "utf8"
    );
    mimeType = "text/csv; charset=utf-8";
    fileName = `avtive-export-${timestamp}.csv`;
  } else {
    const zipEntries: ZipEntryInput[] = [
      {
        name: "manifest.json",
        content: JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            workspaceId: scopedWorkspaceId ?? "personal",
            modules,
            rawAudioIncluded: false,
            counts: {
              contacts: contactRows.length,
              connection_history: connectionRows.length,
              smart_notes: noteRows.length,
              transcripts: transcriptRows.length,
            },
          },
          null,
          2
        ),
      },
      {
        name: "summary.pdf",
        content: generatePdfBuffer({
          title: "Avtive Workspace Export Archive",
          subtitle: `Exported on ${new Date().toUTCString()} | Raw audio excluded by default`,
          sections: pdfSections,
        }),
      },
    ];
    if (modules.includes("contacts")) {
      zipEntries.push({
        name: "contacts.csv",
        content: generateCsv(
          [
            "full_name",
            "title",
            "company",
            "email",
            "phone",
            "website",
            "location",
            "category",
            "relationship_type",
            "source",
            "disconnected",
            "notes",
            "created_at",
          ],
          contactRows
        ),
      });
    }
    if (modules.includes("connection_history")) {
      zipEntries.push({
        name: "connection_history.csv",
        content: generateCsv(
          [
            "contact_name",
            "title",
            "company",
            "email",
            "phone",
            "location",
            "source",
            "status",
            "follow_up_status",
            "meeting_at",
            "created_at",
          ],
          connectionRows
        ),
      });
    }
    if (modules.includes("smart_notes")) {
      zipEntries.push({
        name: "smart_notes.csv",
        content: generateCsv(
          [
            "title",
            "meeting_date",
            "summary",
            "key_points",
            "action_items",
            "provider",
            "created_at",
          ],
          noteRows
        ),
      });
    }
    if (modules.includes("transcripts")) {
      zipEntries.push({
        name: "transcripts.csv",
        content: generateCsv(
          [
            "recording_id",
            "recorded_at",
            "duration_seconds",
            "consent_confirmed_at",
            "status",
            "transcript",
          ],
          transcriptRows
        ),
      });
    }

    fileBuffer = generateZipBuffer(zipEntries);
    mimeType = "application/zip";
    fileName = `avtive-export-${timestamp}.zip`;
  }

  const storagePath = `${user.id}/${Date.now()}-${fileName}`;
  const { error: uploadError } = await supabase.storage
    .from("data-exports")
    .upload(storagePath, fileBuffer, {
      contentType: mimeType.split(";")[0],
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      {
        error:
          uploadError.message ||
          "Could not store export archive. Confirm the latest V1 migration has been applied.",
      },
      { status: 500 }
    );
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const { data: inserted, error: dbErr } = await supabase
    .from("export_requests")
    .insert({
      user_id: user.id,
      workspace_id: scopedWorkspaceId,
      scope: modules as unknown as Json,
      format,
      status: "completed",
      storage_path: storagePath,
      file_name: fileName,
      file_size_bytes: fileBuffer.length,
      expires_at: expiresAt,
    })
    .select("id, format, status, file_name, file_size_bytes, expires_at, created_at")
    .single();

  if (dbErr || !inserted) {
    await supabase.storage.from("data-exports").remove([storagePath]);
    return NextResponse.json(
      { error: dbErr?.message || "Failed to record export request." },
      { status: 500 }
    );
  }

  const { data: signed } = await supabase.storage
    .from("data-exports")
    .createSignedUrl(storagePath, 300, { download: fileName });

  return NextResponse.json(
    {
      ok: true,
      exportRequest: {
        id: inserted.id,
        modules,
        format: inserted.format,
        status: inserted.status,
        fileName: inserted.file_name,
        fileSizeBytes: inserted.file_size_bytes,
        expiresAt: inserted.expires_at,
        createdAt: inserted.created_at,
      },
      downloadUrl: signed?.signedUrl ?? null,
    },
    { status: 201 }
  );
}
