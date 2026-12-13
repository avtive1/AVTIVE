"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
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

  // Check for existing duplicate scan first
  const { data: existing, error: lookupError } = await supabase
    .from("connections")
    .select("id, contact_name")
    .eq("user_id", user.id)
    .eq("dedupe_key", dedupeKey)
    .maybeSingle();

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

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const insertPayload = {
    user_id: user.id,
    ...(wsCtx.workspaceId ? { workspace_id: wsCtx.workspaceId } : {}),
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

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/scanner");
  return {
    ok: true,
    id: inserted.id,
    message: `${data.name} saved to your connections (source: Card scan).`,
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
  const isoDate = Number.isNaN(Date.parse(d.meetingDate))
    ? new Date().toISOString()
    : new Date(d.meetingDate).toISOString();

  if (d.id) {
    const { error } = await supabase
      .from("meeting_notes")
      .update({
        title: d.title,
        meeting_date: isoDate,
        connection_id: d.connectionId ?? null,
        raw_input: d.rawInput,
        structured_notes: d.structuredNotes as unknown as Json,
        provider_used: d.providerUsed ?? "manual",
      })
      .eq("id", d.id)
      .eq("user_id", user.id);

    if (error) {
      return { ok: false, message: missingTableNotice(error) ?? error.message };
    }

    revalidatePath("/dashboard/notes");
    return { ok: true, id: d.id, message: "Meeting notes updated." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const { data: inserted, error } = await supabase
    .from("meeting_notes")
    .insert({
      user_id: user.id,
      ...(wsCtx.workspaceId ? { workspace_id: wsCtx.workspaceId } : {}),
      title: d.title,
      meeting_date: isoDate,
      connection_id: d.connectionId ?? null,
      raw_input: d.rawInput,
      structured_notes: d.structuredNotes as unknown as Json,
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

  const { error } = await supabase
    .from("meeting_notes")
    .delete()
    .eq("id", noteId)
    .eq("user_id", user.id);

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

  const { error } = await supabase
    .from("reminders")
    .update({ status: "cancelled" })
    .eq("id", reminderId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, message: missingTableNotice(error) ?? error.message };
  }

  await supabase
    .from("scheduled_jobs")
    .update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("reminder_id", reminderId)
    .eq("user_id", user.id)
    .eq("status", "pending");

  revalidatePath("/dashboard/reminders");
  return { ok: true, message: "Reminder cancelled." };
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
