"use server";

import { revalidatePath } from "next/cache";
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
  const isEditing = Boolean(parsed.data.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action: isEditing ? "edit" : "create",
      moduleOverrides: wsCtx.modulePermissions,
    })
  ) {
    return {
      ok: false,
      message: isEditing
        ? "You do not have permission to edit contacts in this workspace."
        : "You do not have permission to create contacts in this workspace.",
    };
  }

  const d = parsed.data;
  const now = new Date().toISOString();
  const normalizedEmail = normalizeEmail(d.email) ?? (d.email?.trim() || null);
  const normalizedPhone = normalizePhone(d.phone) ?? (d.phone?.trim() || null);
  const normalizedWebsite = normalizeWebsiteUrl(d.website) ?? null;

  if (d.id) {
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

  const { data: inserted, error } = await supabase
    .from("contacts")
    .insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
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
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to delete contacts in this workspace.",
    };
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

export async function disconnectContactAction(
  contactId: string,
  disconnect: boolean
): Promise<ContactActionResult> {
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
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to manage connections in this workspace.",
    };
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

  revalidatePath("/contacts");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: disconnect
      ? "Connection disconnected. Contact record preserved for your history."
      : "Connection restored.",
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
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to edit contact tags in this workspace.",
    };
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
