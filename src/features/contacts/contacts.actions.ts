"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  normalizeEmail,
  normalizePhone,
  normalizeWebsiteUrl,
} from "@/features/dashboard/card-scanner.helpers";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  contactTagSchema,
  createOrUpdateContactSchema,
  type ContactTagInput,
  type CreateOrUpdateContactInput,
} from "./contacts.schemas";

export type ContactActionResult<T = undefined> =
  | { ok: true; data?: T; message: string }
  | { ok: false; message: string };

function missingTableMessage(error: { code?: string; message?: string }): string | null {
  if (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.message?.includes("schema cache")
  ) {
    return "Contact Management requires applying the latest V1 database migration.";
  }
  return null;
}

function isSameDepartment(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = (a ?? "").trim().toLowerCase();
  const right = (b ?? "").trim().toLowerCase();
  return Boolean(left && right && left === right);
}

/**
 * Enforces server-side workspace role, department, ownership, and Viewer explicit-share
 * boundaries on a specific contact row before mutating it (defense-in-depth alongside RLS).
 */
async function assertCanMutateContactRow(options: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  contactId: string;
  action: "edit" | "delete";
  wsCtx: Awaited<ReturnType<typeof resolveActiveWorkspaceContext>>;
}): Promise<
  | { ok: true; row: { id: string; user_id: string; connection_id: string | null; department_name: string | null } }
  | { ok: false; message: string }
> {
  const { supabase, userId, contactId, action, wsCtx } = options;

  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action,
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
      recordId: contactId,
    })
  ) {
    return {
      ok: false,
      message:
        action === "delete"
          ? "You do not have permission to delete this contact in this workspace."
          : "You do not have permission to edit this contact in this workspace.",
    };
  }

  const baseSelect = supabase
    .from("contacts")
    .select("id, user_id, connection_id, department_name")
    .eq("id", contactId);

  const { data: row, error } = wsCtx.workspaceId
    ? await baseSelect.eq("workspace_id", wsCtx.workspaceId).maybeSingle()
    : await baseSelect.eq("user_id", userId).is("workspace_id", null).maybeSingle();

  if (error || !row) {
    return { ok: false, message: "Contact not found in your active workspace." };
  }

  if (wsCtx.workspaceId) {
    if (wsCtx.role === "member" && row.user_id !== userId) {
      return {
        ok: false,
        message: "Members can only modify their own workspace contacts.",
      };
    }

    if (
      wsCtx.role === "manager" &&
      row.user_id !== userId &&
      !isSameDepartment(wsCtx.departmentName, row.department_name)
    ) {
      return {
        ok: false,
        message:
          "Managers can only modify contacts within their assigned department.",
      };
    }
  }

  return { ok: true, row };
}

export async function saveContactAction(
  input: CreateOrUpdateContactInput
): Promise<ContactActionResult<{ id: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = createOrUpdateContactSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Please review contact fields.",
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
  const now = new Date().toISOString();
  const normalizedEmail = normalizeEmail(d.email) ?? (d.email?.trim() || null);
  const normalizedPhone = normalizePhone(d.phone) ?? (d.phone?.trim() || null);
  const normalizedWebsite = normalizeWebsiteUrl(d.website) ?? null;

  if (d.id) {
    const authz = await assertCanMutateContactRow({
      supabase,
      userId: user.id,
      contactId: d.id,
      action: "edit",
      wsCtx,
    });
    if (!authz.ok) {
      return { ok: false, message: authz.message };
    }

    const updateQuery = supabase
      .from("contacts")
      .update({
        full_name: d.fullName,
        title: d.title || null,
        company: d.company || null,
        email: normalizedEmail,
        phone: normalizedPhone,
        website: normalizedWebsite,
        handle: d.handle || null,
        location: d.location || null,
        category: d.category || null,
        notes: d.notes || null,
        relationship_type: d.relationshipType,
        updated_at: now,
      })
      .eq("id", d.id);

    const { error } = wsCtx.workspaceId
      ? await updateQuery.eq("workspace_id", wsCtx.workspaceId)
      : await updateQuery.eq("user_id", user.id).is("workspace_id", null);

    if (error) {
      return {
        ok: false,
        message: missingTableMessage(error) ?? error.message,
      };
    }

    revalidatePath("/contacts");
    revalidatePath("/dashboard");
    return {
      ok: true,
      data: { id: d.id },
      message: `${d.fullName} updated.`,
    };
  }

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
      message: "You do not have permission to create contacts in this workspace.",
    };
  }

  // Always stamp authoritative server-resolved department_name (never client-supplied)
  const serverDepartmentName = wsCtx.workspaceId
    ? (wsCtx.departmentName?.trim() || null)
    : null;

  const { data: inserted, error } = await supabase
    .from("contacts")
    .insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      department_name: serverDepartmentName,
      full_name: d.fullName,
      title: d.title || null,
      company: d.company || null,
      email: normalizedEmail,
      phone: normalizedPhone,
      website: normalizedWebsite,
      handle: d.handle || null,
      location: d.location || null,
      category: d.category || null,
      notes: d.notes || null,
      relationship_type: d.relationshipType,
      source: d.source,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      message:
        (error ? missingTableMessage(error) ?? error.message : null) ??
        "Unable to save contact.",
    };
  }

  revalidatePath("/contacts");
  revalidatePath("/dashboard");
  return {
    ok: true,
    data: { id: inserted.id },
    message: `${d.fullName} added to your contacts.`,
  };
}

export async function deleteContactAction(
  contactId: string
): Promise<ContactActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(contactId).success) {
    return { ok: false, message: "Invalid contact identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const authz = await assertCanMutateContactRow({
    supabase,
    userId: user.id,
    contactId,
    action: "delete",
    wsCtx,
  });
  if (!authz.ok) {
    return { ok: false, message: authz.message };
  }

  const delQuery = supabase.from("contacts").delete().eq("id", contactId);
  const { error } = wsCtx.workspaceId
    ? await delQuery.eq("workspace_id", wsCtx.workspaceId)
    : await delQuery.eq("user_id", user.id).is("workspace_id", null);

  if (error) {
    return {
      ok: false,
      message: missingTableMessage(error) ?? error.message,
    };
  }

  revalidatePath("/contacts");
  revalidatePath("/dashboard");
  return { ok: true, message: "Contact deleted." };
}

/**
 * Disconnects or restores a contact while preserving BOTH the contact record and
 * linked connection history (zero data loss) and synchronizing connection status &
 * pending automated follow-ups.
 */
export async function disconnectContactAction(
  contactId: string,
  disconnect: boolean
): Promise<ContactActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(contactId).success) {
    return { ok: false, message: "Invalid contact identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const authz = await assertCanMutateContactRow({
    supabase,
    userId: user.id,
    contactId,
    action: "edit",
    wsCtx,
  });
  if (!authz.ok) {
    return { ok: false, message: authz.message };
  }

  const now = new Date().toISOString();
  const updateQuery = supabase
    .from("contacts")
    .update({
      is_disconnected: disconnect,
      disconnected_at: disconnect ? now : null,
      updated_at: now,
    })
    .eq("id", contactId);

  const { error } = wsCtx.workspaceId
    ? await updateQuery.eq("workspace_id", wsCtx.workspaceId)
    : await updateQuery.eq("user_id", user.id).is("workspace_id", null);

  if (error) {
    return {
      ok: false,
      message: missingTableMessage(error) ?? error.message,
    };
  }

  // Synchronize linked connection status & cancel pending follow-ups without deleting records
  if (authz.row.connection_id) {
    const connUpdate = supabase
      .from("connections")
      .update(
        disconnect
          ? {
              status: "rejected",
              follow_up_status: "cancelled",
              updated_at: now,
            }
          : {
              status: "accepted",
              updated_at: now,
            }
      )
      .eq("id", authz.row.connection_id);

    await (wsCtx.workspaceId
      ? connUpdate.eq("workspace_id", wsCtx.workspaceId)
      : connUpdate.eq("user_id", user.id).is("workspace_id", null));

    if (disconnect) {
      await Promise.all([
        supabase
          .from("scheduled_jobs")
          .update({ status: "cancelled", updated_at: now })
          .eq("connection_id", authz.row.connection_id)
          .eq("status", "pending"),
        supabase
          .from("reminders")
          .update({ status: "cancelled", updated_at: now })
          .eq("connection_id", authz.row.connection_id)
          .eq("status", "scheduled"),
      ]);
    }
  }

  revalidatePath("/contacts");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: disconnect
      ? "Connection disconnected. Contact and connection history preserved."
      : "Connection restored and synchronized.",
  };
}

export async function createContactTagAction(
  input: ContactTagInput
): Promise<ContactActionResult<{ id: string; name: string; color: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = contactTagSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid tag.",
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
      module: "contacts",
      action: "create",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to create tags in this workspace.",
    };
  }

  const { data: inserted, error } = await supabase
    .from("contact_tags")
    .insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      name: parsed.data.name,
      color: parsed.data.color,
    })
    .select("id, name, color")
    .single();

  if (error || !inserted) {
    if (error?.code === "23505") {
      return { ok: false, message: `Tag "${parsed.data.name}" already exists.` };
    }
    return {
      ok: false,
      message:
        (error ? missingTableMessage(error) ?? error.message : null) ??
        "Unable to create tag.",
    };
  }

  revalidatePath("/contacts");
  return {
    ok: true,
    data: inserted,
    message: `Tag "${inserted.name}" created.`,
  };
}

export async function renameContactTagAction(input: {
  tagId: string;
  name: string;
  color: string;
}): Promise<ContactActionResult<{ id: string; name: string; color: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(input.tagId).success) {
    return { ok: false, message: "Invalid tag identifier." };
  }

  const parsed = contactTagSchema.safeParse({
    name: input.name,
    color: input.color,
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid tag details.",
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
      module: "contacts",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to edit tags in this workspace.",
    };
  }

  const updateBase = supabase
    .from("contact_tags")
    .update({
      name: parsed.data.name,
      color: parsed.data.color,
    })
    .eq("id", input.tagId);

  const { data: updated, error } = await (wsCtx.workspaceId
    ? updateBase.eq("workspace_id", wsCtx.workspaceId)
    : updateBase.eq("user_id", user.id).is("workspace_id", null)
  )
    .select("id, name, color")
    .maybeSingle();

  if (error || !updated) {
    if (error?.code === "23505") {
      return { ok: false, message: `Tag "${parsed.data.name}" already exists.` };
    }
    return {
      ok: false,
      message:
        (error ? missingTableMessage(error) ?? error.message : null) ??
        "Tag not found or you do not have permission to rename it.",
    };
  }

  revalidatePath("/contacts");
  return {
    ok: true,
    data: updated,
    message: `Tag updated to "${updated.name}".`,
  };
}

export async function deleteContactTagAction(
  tagId: string
): Promise<ContactActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }
  if (!z.string().uuid().safeParse(tagId).success) {
    return { ok: false, message: "Invalid tag identifier." };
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
      module: "contacts",
      action: "delete",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to delete tags in this workspace.",
    };
  }

  const deleteBase = supabase.from("contact_tags").delete().eq("id", tagId);
  const { error } = wsCtx.workspaceId
    ? await deleteBase.eq("workspace_id", wsCtx.workspaceId)
    : await deleteBase.eq("user_id", user.id).is("workspace_id", null);

  if (error) {
    return {
      ok: false,
      message: missingTableMessage(error) ?? error.message,
    };
  }

  revalidatePath("/contacts");
  return {
    ok: true,
    message: "Tag deleted.",
  };
}

export async function toggleContactTagAction(input: {
  contactId: string;
  tagId: string;
  assign: boolean;
}): Promise<ContactActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  const authz = await assertCanMutateContactRow({
    supabase,
    userId: user.id,
    contactId: input.contactId,
    action: "edit",
    wsCtx,
  });
  if (!authz.ok) {
    return { ok: false, message: authz.message };
  }

  if (input.assign) {
    const { error } = await supabase.from("contact_tag_assignments").upsert(
      {
        contact_id: input.contactId,
        tag_id: input.tagId,
      },
      { onConflict: "contact_id,tag_id" }
    );
    if (error) {
      return { ok: false, message: missingTableMessage(error) ?? error.message };
    }
  } else {
    const { error } = await supabase
      .from("contact_tag_assignments")
      .delete()
      .eq("contact_id", input.contactId)
      .eq("tag_id", input.tagId);
    if (error) {
      return { ok: false, message: missingTableMessage(error) ?? error.message };
    }
  }

  revalidatePath("/contacts");
  return {
    ok: true,
    message: input.assign ? "Tag assigned." : "Tag removed.",
  };
}
