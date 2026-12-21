"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { resolveCommitmentAssignment } from "@/features/reminders/commitment-assignment";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";
import {
  buildCardScanDedupeKey,
  normalizeEmail,
  normalizeHandle,
  normalizePhone,
  normalizeWebsiteUrl,
} from "./card-scanner.helpers";
import type { LinkedPlatformId } from "./integrations.types";

export type IntegrationActionResult = {
  ok: boolean;
  message: string;
  id?: string;
  duplicate?: boolean;
};

function missingTableNotice(error: { code?: string; message?: string }): string | null {
  if (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.message?.includes("schema cache")
  ) {
    return "Required database tables are not available yet. Please try again after setup completes.";
  }
  return null;
}

const linkedPlatformSchema = z.enum([
  "google",
  "linkedin",
  "instagram",
  "facebook",
  "x",
]);

const scannedContactSchema = z.object({
  name: z.string().trim().min(1, "Contact name is required.").max(120),
  title: z.string().trim().max(120).optional().or(z.literal("")),
  company: z.string().trim().max(120).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160)
    .optional()
    .or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  website: z
    .string()
    .trim()
    .max(200)
    .refine(
      (v) => !v || Boolean(normalizeWebsiteUrl(v)),
      "Please enter a valid website URL (e.g. https://example.com)."
    )
    .optional()
    .or(z.literal("")),
  handle: z.string().trim().max(120).optional().or(z.literal("")),
  location: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  cardScanImagePath: z.string().trim().max(300).optional().nullable(),
});

/**
 * Saves an OCR-scanned business card as a real `card_scan` connection
 * with deterministic normalized deduplication against existing connections.
 */
export async function saveScannedConnectionAction(
  input: z.infer<typeof scannedContactSchema>
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = scannedContactSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Please check the scanned contact details.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Your account is currently suspended." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action: "create",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to save scanned contacts in this workspace.",
    };
  }

  const data = parsed.data;
  const normalizedEmail = normalizeEmail(data.email);
  const normalizedPhone = normalizePhone(data.phone);
  const normalizedWebsite = normalizeWebsiteUrl(data.website);
  const normalizedHandle = normalizeHandle(data.handle);

  const dedupeKey = buildCardScanDedupeKey({
    email: normalizedEmail,
    phone: normalizedPhone,
    handle: normalizedHandle,
    name: data.name,
    company: data.company || null,
  });

  // Check for existing duplicate scan within the active workspace scope first
  const lookupBase = supabase
    .from("connections")
    .select("id, contact_name")
    .eq("user_id", user.id)
    .eq("dedupe_key", dedupeKey);
  const { data: existing, error: lookupError } = wsCtx.workspaceId
    ? await lookupBase.eq("workspace_id", wsCtx.workspaceId).maybeSingle()
    : await lookupBase.is("workspace_id", null).maybeSingle();

  if (lookupError) {
    return {
      ok: false,
      message: missingTableNotice(lookupError) ?? lookupError.message,
    };
  }

  if (existing) {
    return {
      ok: false,
      duplicate: true,
      id: existing.id,
      message: `${existing.contact_name} is already saved in your connections. Duplicate card scan prevented.`,
    };
  }

  const serverDept = wsCtx.workspaceId
    ? (wsCtx.departmentName?.trim() || null)
    : null;

  const insertPayload = {
    user_id: user.id,
    ...(wsCtx.workspaceId ? { workspace_id: wsCtx.workspaceId } : {}),
    ...(serverDept ? { department_name: serverDept } : {}),
    contact_name: data.name,
    contact_title: data.title || null,
    contact_company: data.company || null,
    contact_email: normalizedEmail || null,
    contact_phone: normalizedPhone || (data.phone?.trim() || null),
    contact_website: normalizedWebsite || null,
    contact_handle: normalizedHandle || (data.handle?.trim() || null),
    location: data.location || null,
    notes: data.notes || null,
    card_scan_image_path: data.cardScanImagePath ?? null,
    source: "card_scan",
    status: "pending",
    follow_up_status: "none",
    dedupe_key: dedupeKey,
  };

  const { data: inserted, error } = await supabase
    .from("connections")
    .insert(insertPayload)
    .select("id")
    .single();

  if (error) {
    const missingHandleCol =
      (error.code === "42703" || error.code === "PGRST204") &&
      (error.message?.includes("contact_handle") ?? false);

    if (missingHandleCol && !insertPayload.contact_handle) {
      const legacyPayload = { ...insertPayload };
      delete (legacyPayload as { contact_handle?: string | null }).contact_handle;
      const retry = await supabase
        .from("connections")
        .insert(legacyPayload)
        .select("id")
        .single();
      if (!retry.error && retry.data) {
        revalidatePath("/dashboard");
        revalidatePath("/dashboard/scanner");
        return {
          ok: true,
          id: retry.data.id,
          message: `${data.name} saved to your connections (source: Card scan).`,
        };
      }
    }

    if (missingHandleCol) {
      return {
        ok: false,
        message:
          "The card-matching SQL migration adding contact_handle has not been applied to Supabase yet.",
      };
    }

    if (error.code === "23505") {
      return {
        ok: false,
        duplicate: true,
        message: "This business card was already saved as a connection.",
      };
    }
    return {
      ok: false,
      message: missingTableNotice(error) ?? error.message,
    };
  }

  // Sync scanned business card into Contact Management as a captured contact (non-fatal if table not yet migrated)
  try {
    await supabase.from("contacts").insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      department_name: serverDept,
      connection_id: inserted.id,
      relationship_type: "captured_contact",
      full_name: data.name,
      title: data.title || null,
      company: data.company || null,
      email: normalizedEmail || null,
      phone: normalizedPhone || (data.phone?.trim() || null),
      website: normalizedWebsite || null,
      handle: normalizedHandle || (data.handle?.trim() || null),
      location: data.location || null,
      notes: data.notes || null,
      source: "card_scan",
    });
  } catch {
    // Non-fatal if contacts table is pending migration
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/scanner");
  revalidatePath("/contacts");
  return {
    ok: true,
    id: inserted.id,
    message: `${data.name} saved to your connections & contacts (source: Card scan).`,
  };
}

const meetingNoteSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Meeting title is required.").max(140),
  meetingDate: z.string().trim().min(1, "Meeting date is required."),
  connectionId: z.string().uuid().optional().nullable(),
  rawInput: z.string().trim().min(1, "Meeting notes content is required.").max(15000),
  structuredNotes: z.object({
    summary: z.string().trim().max(3000),
    keyPoints: z.array(z.string().trim().max(400)).max(20),
    actionItems: z.array(z.string().trim().max(400)).max(20),
    decisions: z.array(z.string().trim().max(400)).max(20),
    followUpQuestions: z.array(z.string().trim().max(400)).max(20),
    people: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          role: z.string().trim().max(120).optional(),
          contact: z.string().trim().max(160).optional(),
        })
      )
      .max(20)
      .optional(),
    opportunities: z.array(z.string().trim().max(400)).max(20).optional(),
    followUpSuggestions: z.array(z.string().trim().max(400)).max(20).optional(),
  }),
  providerUsed: z.string().trim().max(40).optional().nullable(),
});

export async function saveMeetingNoteAction(
  input: z.infer<typeof meetingNoteSchema>
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = meetingNoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review your meeting note fields.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const d = parsed.data;
  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "smart_notes",
      action: d.id ? "edit" : "create",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
      recordId: d.id ?? null,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to save Smart Notes in this workspace.",
    };
  }

  const isoDate = Number.isNaN(Date.parse(d.meetingDate))
    ? new Date().toISOString()
    : new Date(d.meetingDate).toISOString();

  if (d.id) {
    if (wsCtx.workspaceId) {
      const { data: existingNote } = await supabase
        .from("meeting_notes")
        .select("id, user_id, department_name")
        .eq("id", d.id)
        .eq("workspace_id", wsCtx.workspaceId)
        .maybeSingle();

      if (!existingNote) {
        return { ok: false, message: "Meeting note not found in this workspace." };
      }

      if (wsCtx.role === "member" && existingNote.user_id !== user.id) {
        return { ok: false, message: "Members can only edit their own Smart Notes." };
      }

      if (
        wsCtx.role === "manager" &&
        existingNote.user_id !== user.id &&
        ((existingNote.department_name ?? "").trim().toLowerCase() !==
          (wsCtx.departmentName ?? "").trim().toLowerCase() ||
          !(wsCtx.departmentName ?? "").trim())
      ) {
        return {
          ok: false,
          message: "Managers can only edit Smart Notes within their assigned department.",
        };
      }
    }

    let updateNoteQuery = supabase
      .from("meeting_notes")
      .update({
        title: d.title,
        meeting_date: isoDate,
        connection_id: d.connectionId ?? null,
        raw_input: d.rawInput,
        structured_notes: d.structuredNotes as unknown as Json,
        ai_people: (d.structuredNotes.people ?? []) as unknown as Json,
        ai_opportunities: (d.structuredNotes.opportunities ?? []) as unknown as Json,
        ai_follow_up_suggestions: (d.structuredNotes.followUpSuggestions ?? []) as unknown as Json,
        provider_used: d.providerUsed ?? "manual",
      })
      .eq("id", d.id);

    updateNoteQuery = wsCtx.workspaceId
      ? updateNoteQuery.eq("workspace_id", wsCtx.workspaceId)
      : updateNoteQuery.eq("user_id", user.id).is("workspace_id", null);

    const { error } = await updateNoteQuery;

    if (error) {
      return { ok: false, message: missingTableNotice(error) ?? error.message };
    }

    revalidatePath("/dashboard/notes");
    revalidatePath("/dashboard");
    return { ok: true, id: d.id, message: "Meeting notes updated." };
  }

  const { data: inserted, error } = await supabase
    .from("meeting_notes")
    .insert({
      user_id: user.id,
      ...(wsCtx.workspaceId ? { workspace_id: wsCtx.workspaceId } : {}),
      ...(wsCtx.workspaceId && wsCtx.departmentName?.trim()
        ? { department_name: wsCtx.departmentName.trim() }
        : {}),
      title: d.title,
      meeting_date: isoDate,
      connection_id: d.connectionId ?? null,
      raw_input: d.rawInput,
      structured_notes: d.structuredNotes as unknown as Json,
      ai_people: (d.structuredNotes.people ?? []) as unknown as Json,
      ai_opportunities: (d.structuredNotes.opportunities ?? []) as unknown as Json,
      ai_follow_up_suggestions: (d.structuredNotes.followUpSuggestions ?? []) as unknown as Json,
      provider_used: d.providerUsed ?? "manual",
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      message: error
        ? missingTableNotice(error) ?? error.message
        : "Could not save meeting notes.",
    };
  }

  revalidatePath("/dashboard/notes");
  return { ok: true, id: inserted.id, message: "Meeting notes saved." };
}

export async function deleteMeetingNoteAction(
  noteId: string
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(noteId).success) {
    return { ok: false, message: "Invalid note identifier." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "smart_notes",
      action: "delete",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
      recordId: noteId,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to delete Smart Notes in this workspace.",
    };
  }

  if (wsCtx.workspaceId) {
    const { data: existingNote } = await supabase
      .from("meeting_notes")
      .select("id, user_id, department_name")
      .eq("id", noteId)
      .eq("workspace_id", wsCtx.workspaceId)
      .maybeSingle();

    if (!existingNote) {
      return { ok: false, message: "Meeting note not found in this workspace." };
    }

    if (wsCtx.role === "member" && existingNote.user_id !== user.id) {
      return { ok: false, message: "Members can only delete their own Smart Notes." };
    }

    if (
      wsCtx.role === "manager" &&
      existingNote.user_id !== user.id &&
      ((existingNote.department_name ?? "").trim().toLowerCase() !==
        (wsCtx.departmentName ?? "").trim().toLowerCase() ||
        !(wsCtx.departmentName ?? "").trim())
    ) {
      return {
        ok: false,
        message: "Managers can only delete Smart Notes within their assigned department.",
      };
    }
  }

  const { error } = await supabase
    .from("meeting_notes")
    .delete()
    .eq("id", noteId);

  if (error) {
    return { ok: false, message: missingTableNotice(error) ?? error.message };
  }

  revalidatePath("/dashboard/notes");
  return { ok: true, message: "Meeting note deleted." };
}

const personalReminderSchema = z.object({
  personName: z.string().trim().min(1, "Person name is required.").max(120),
  title: z.string().trim().max(160).optional().or(z.literal("")),
  remindAt: z.string().trim().min(1, "Date and time are required."),
});

export async function createPersonalReminderAction(
  input: z.infer<typeof personalReminderSchema>
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = personalReminderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please complete the reminder details.",
    };
  }

  const remindMs = Date.parse(parsed.data.remindAt);
  if (Number.isNaN(remindMs)) {
    return { ok: false, message: "Please choose a valid reminder date and time." };
  }
  if (remindMs < Date.now() - 60_000) {
    return {
      ok: false,
      message: "Reminder time must be in the future.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "follow_ups",
      action: "create",
      moduleOverrides: wsCtx.modulePermissions,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to create reminders in this workspace.",
    };
  }
  const remindIso = new Date(remindMs).toISOString();
  const { data: reminder, error: remError } = await supabase
    .from("reminders")
    .insert({
      user_id: user.id,
      ...(wsCtx.workspaceId ? { workspace_id: wsCtx.workspaceId } : {}),
      reminder_type: "personal",
      person_name: parsed.data.personName,
      title:
        parsed.data.title?.trim() ||
        `Meeting with ${parsed.data.personName}`,
      remind_at: remindIso,
      status: "scheduled",
    })
    .select("id")
    .single();

  if (remError || !reminder) {
    return {
      ok: false,
      message: remError
        ? missingTableNotice(remError) ?? remError.message
        : "Could not create reminder.",
    };
  }

  const { error: jobError } = await supabase.from("scheduled_jobs").insert({
    user_id: user.id,
    workspace_id: wsCtx.workspaceId,
    job_type: "personal_reminder",
    reminder_id: reminder.id,
    idempotency_key: `personal-rem:${reminder.id}`,
    scheduled_for: remindIso,
    status: "pending",
    payload: {
      person_name: parsed.data.personName,
      title: parsed.data.title?.trim() || `Meeting with ${parsed.data.personName}`,
      reminder_id: reminder.id,
    },
  });

  if (jobError) {
    await supabase
      .from("reminders")
      .delete()
      .eq("id", reminder.id)
      .eq("user_id", user.id);

    return {
      ok: false,
      message: missingTableNotice(jobError) ?? jobError.message,
    };
  }

  revalidatePath("/dashboard/reminders");
  return {
    ok: true,
    id: reminder.id,
    message: `Reminder scheduled for ${parsed.data.personName}.`,
  };
}

export async function cancelReminderAction(
  reminderId: string
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(reminderId).success) {
    return { ok: false, message: "Invalid reminder ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  let cancelRemQuery = supabase
    .from("reminders")
    .update({ status: "cancelled" })
    .eq("id", reminderId);

  cancelRemQuery = wsCtx.workspaceId
    ? cancelRemQuery.eq("workspace_id", wsCtx.workspaceId)
    : cancelRemQuery
        .is("workspace_id", null)
        .or(`user_id.eq.${user.id},assigned_to_user_id.eq.${user.id}`);

  const { error } = await cancelRemQuery;

  if (error) {
    return { ok: false, message: missingTableNotice(error) ?? error.message };
  }

  await supabase
    .from("scheduled_jobs")
    .update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("reminder_id", reminderId)
    .eq("status", "pending");

  revalidatePath("/dashboard/reminders");
  return { ok: true, message: "Reminder cancelled." };
}

/**
 * Marks a reminder (and any linked AI commitment) as completed.
 */
export async function completeReminderAction(
  reminderId: string
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(reminderId).success) {
    return { ok: false, message: "Invalid reminder ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const now = new Date().toISOString();
  let completeRemQuery = supabase
    .from("reminders")
    .update({ status: "completed", completed_at: now })
    .eq("id", reminderId);

  completeRemQuery = wsCtx.workspaceId
    ? completeRemQuery.eq("workspace_id", wsCtx.workspaceId)
    : completeRemQuery
        .is("workspace_id", null)
        .or(`user_id.eq.${user.id},assigned_to_user_id.eq.${user.id}`);

  const { error } = await completeRemQuery;

  if (error) {
    return { ok: false, message: missingTableNotice(error) ?? error.message };
  }

  await supabase
    .from("scheduled_jobs")
    .update({ status: "cancelled", processed_at: now })
    .eq("reminder_id", reminderId)
    .eq("status", "pending");

  await supabase
    .from("ai_action_items")
    .update({ status: "completed", updated_at: now })
    .eq("reminder_id", reminderId);

  revalidatePath("/dashboard/reminders");
  revalidatePath("/dashboard");
  return { ok: true, message: "Reminder marked as completed." };
}

const DB_COMMITMENT_CATEGORY_MAP = {
  send_file: "send_document",
  send_document: "send_document",
  send_portfolio: "send_portfolio",
  share_proposal: "share_proposal",
  make_introduction: "contact_connection",
  contact_connection: "contact_connection",
  schedule_follow_up: "schedule_next_conversation",
  schedule_next_conversation: "schedule_next_conversation",
  general: "follow_up",
  follow_up: "follow_up",
} as const;

const confirmCommitmentsSchema = z.object({
  meetingNoteId: z.string().uuid().optional().nullable(),
  connectionId: z.string().uuid().optional().nullable(),
  personName: z.string().trim().min(1).max(120),
  commitments: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(400),
        category: z
          .enum([
            "send_file",
            "send_document",
            "send_portfolio",
            "schedule_follow_up",
            "schedule_next_conversation",
            "make_introduction",
            "contact_connection",
            "share_proposal",
            "general",
            "follow_up",
          ])
          .default("follow_up"),
        responsibleParty: z.enum(["self", "counterparty", "unassigned"]),
        responsibleLabel: z.string().trim().max(120).optional(),
        dueAt: z.string().trim().min(1),
      })
    )
    .min(1)
    .max(15),
});

/**
 * Confirms AI-extracted meeting commitments, persists `ai_action_items`, and schedules
 * automatic `ai_commitment` reminders strictly following Blueprint responsibility rules (REM.01–REM.06).
 */
export async function confirmAiCommitmentsAction(
  input: z.infer<typeof confirmCommitmentsSchema>
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = confirmCommitmentsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review the commitments.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const d = parsed.data;

  // Check if the linked connection corresponds to a confirmed Avtive user
  let counterpartyUserId: string | null = null;
  let linkedContactId: string | null = null;
  if (d.connectionId) {
    const { data: contactRow } = await supabase
      .from("contacts")
      .select("id, matched_avtive_user_id, relationship_type")
      .eq("connection_id", d.connectionId)
      .maybeSingle();
    if (contactRow) {
      linkedContactId = contactRow.id;
      if (
        contactRow.relationship_type === "confirmed_avtive_connection" &&
        contactRow.matched_avtive_user_id
      ) {
        counterpartyUserId = contactRow.matched_avtive_user_id;
      }
    }
  }

  let remindersCreated = 0;
  let trackedOnly = 0;

  for (const item of d.commitments) {
    const dbCategory = DB_COMMITMENT_CATEGORY_MAP[item.category];
    const parsedDue = Date.parse(item.dueAt);
    const dueIso = Number.isNaN(parsedDue)
      ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      : new Date(parsedDue).toISOString();

    const assignment = resolveCommitmentAssignment({
      ownerUserId: user.id,
      counterpartyUserId,
      responsibleParty: item.responsibleParty,
    });

    let reminderId: string | null = null;

    if (assignment.shouldCreateReminder && assignment.assignedToUserId) {
      const { data: rem, error: remErr } = await supabase
        .from("reminders")
        .insert({
          user_id: user.id,
          workspace_id: wsCtx.workspaceId,
          reminder_type: "ai_commitment",
          connection_id: d.connectionId ?? null,
          source_note_id: d.meetingNoteId ?? null,
          contact_id: linkedContactId,
          assigned_to_user_id: assignment.assignedToUserId,
          commitment_category: dbCategory,
          person_name: d.personName,
          title: item.description.slice(0, 160),
          remind_at: dueIso,
          status: "scheduled",
        })
        .select("id")
        .single();

      if (remErr) {
        return {
          ok: false,
          message: missingTableNotice(remErr) ?? remErr.message,
        };
      }

      if (rem) {
        reminderId = rem.id;
        remindersCreated += 1;
        // Keep `scheduled_jobs.user_id = user.id` to satisfy RLS (`scheduled_jobs_insert_own`)
        // while recording `assigned_to_user_id` in payload for verified cron notification dispatch.
        const { error: jobErr } = await supabase.from("scheduled_jobs").insert({
          user_id: user.id,
          workspace_id: wsCtx.workspaceId,
          job_type: "commitment_reminder",
          connection_id: d.connectionId ?? null,
          reminder_id: rem.id,
          idempotency_key: `commitment-rem:${rem.id}`,
          scheduled_for: dueIso,
          status: "pending",
          payload: {
            person_name: d.personName,
            title: item.description.slice(0, 160),
            commitment_category: dbCategory,
            assigned_to_user_id: assignment.assignedToUserId,
            reminder_id: rem.id,
          },
        });
        if (jobErr) {
          await supabase.from("reminders").delete().eq("id", rem.id);
          return {
            ok: false,
            message: missingTableNotice(jobErr) ?? jobErr.message,
          };
        }
      }
    } else {
      trackedOnly += 1;
    }

    const { error: actionErr } = await supabase.from("ai_action_items").insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      meeting_note_id: d.meetingNoteId ?? null,
      connection_id: d.connectionId ?? null,
      contact_id: linkedContactId,
      description: item.description,
      category: dbCategory,
      responsible_party: item.responsibleParty,
      responsible_label: item.responsibleLabel || null,
      assigned_to_user_id: assignment.assignedToUserId,
      due_at: dueIso,
      status: "confirmed",
      reminder_id: reminderId,
    });

    if (actionErr) {
      if (reminderId) {
        await supabase
          .from("scheduled_jobs")
          .delete()
          .eq("reminder_id", reminderId);
        await supabase.from("reminders").delete().eq("id", reminderId);
      }
      return {
        ok: false,
        message: missingTableNotice(actionErr) ?? actionErr.message,
      };
    }
  }

  revalidatePath("/dashboard/notes");
  revalidatePath("/dashboard/reminders");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message:
      remindersCreated > 0
        ? `Scheduled ${remindersCreated} commitment reminder(s)${
            trackedOnly > 0
              ? ` and tracked ${trackedOnly} non-assigned counterparty commitment(s)`
              : ""
          }.`
        : `Saved ${trackedOnly} tracked commitment(s). Counterparty items for non-Avtive contacts are never misassigned as your reminders.`,
  };
}

const pendingReminderSettingsSchema = z.object({
  enabled: z.boolean(),
  delayMinutes: z.number().int().min(5).max(10080),
});

export async function savePendingReminderPreferencesAction(
  input: z.infer<typeof pendingReminderSettingsSchema>
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = pendingReminderSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Delay must be between 5 minutes and 7 days (10,080 minutes).",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const { error } = await supabase.from("user_settings").upsert(
    {
      user_id: user.id,
      pending_connection_reminder_enabled: parsed.data.enabled,
      pending_connection_reminder_delay_minutes: parsed.data.delayMinutes,
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return { ok: false, message: missingTableNotice(error) ?? error.message };
  }

  revalidatePath("/dashboard/reminders");
  return {
    ok: true,
    message: "Pending connection reminder preferences saved.",
  };
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(notificationId).success) {
    return { ok: false, message: "Invalid notification ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Unauthorized" };
  }

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, message: missingTableNotice(error) ?? error.message };
  }

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Notification marked as read." };
}

export async function markAllNotificationsReadAction(): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Unauthorized" };
  }

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);

  if (error) {
    return { ok: false, message: missingTableNotice(error) ?? error.message };
  }

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "All notifications marked as read." };
}

export async function disconnectLinkedAccountAction(
  provider: LinkedPlatformId
): Promise<IntegrationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsedProvider = linkedPlatformSchema.safeParse(provider);
  if (!parsedProvider.success) {
    return { ok: false, message: "Unsupported linked account provider." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const validProvider = parsedProvider.data;

  // Verify sole-identity lock BEFORE mutating any database rows
  const identities = user.identities ?? [];
  const matchingIdentity = identities.find(
    (id) =>
      id.provider === validProvider ||
      (validProvider === "linkedin" && id.provider === "linkedin_oidc")
  );

  if (matchingIdentity && identities.length <= 1) {
    return {
      ok: false,
      message:
        "Cannot disconnect your sole sign-in provider. Add email/password sign-in first.",
    };
  }

  if (matchingIdentity) {
    const { error: unlinkError } = await supabase.auth.unlinkIdentity(
      matchingIdentity
    );
    if (unlinkError) {
      return { ok: false, message: unlinkError.message };
    }
  }

  // Delete from linked_accounts (cascades to linked_account_secrets)
  const { error } = await supabase
    .from("linked_accounts")
    .delete()
    .eq("user_id", user.id)
    .eq("provider", validProvider);

  if (error && !missingTableNotice(error)) {
    revalidatePath("/dashboard/linked-accounts");
    return { ok: false, message: error.message };
  }

  revalidatePath("/dashboard/linked-accounts");
  return { ok: true, message: `Disconnected ${validProvider} account.` };
}
