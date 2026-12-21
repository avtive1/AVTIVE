import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import type { ConnectionSource, FollowUpDeliveryStatus } from "@/features/leads/leads.types";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type {
  ContactLinkedNote,
  ContactLinkedReminder,
  ContactRecord,
  ContactRelationshipType,
  ContactTag,
} from "./contacts.types";

export type ContactsWorkspaceBundle = {
  profile: UserProfileBundle;
  contacts: ContactRecord[];
  tags: ContactTag[];
  tablesReady: boolean;
  permissions: {
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canExport: boolean;
  };
};

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.message?.includes("schema cache") === true
  );
}

export async function getContactsWorkspaceBundle(): Promise<ContactsWorkspaceBundle> {
  const profile = await getFullUserProfile();
  const ws = profile.activeWorkspace;
  const scopedWorkspaceId = ws.isPersonal ? null : ws.id;
  const wsCtx = scopedWorkspaceId
    ? await resolveActiveWorkspaceContext(profile.userId)
    : null;
  const permissions = {
    canView: hasModulePermission({
      role: ws.role,
      isPersonal: ws.isPersonal,
      module: "contacts",
      action: "view",
      moduleOverrides: ws.modulePermissions,
      viewerShares: wsCtx?.viewerShares,
    }),
    canCreate: hasModulePermission({
      role: ws.role,
      isPersonal: ws.isPersonal,
      module: "contacts",
      action: "create",
      moduleOverrides: ws.modulePermissions,
      viewerShares: wsCtx?.viewerShares,
    }),
    canEdit: hasModulePermission({
      role: ws.role,
      isPersonal: ws.isPersonal,
      module: "contacts",
      action: "edit",
      moduleOverrides: ws.modulePermissions,
      viewerShares: wsCtx?.viewerShares,
    }),
    canDelete: hasModulePermission({
      role: ws.role,
      isPersonal: ws.isPersonal,
      module: "contacts",
      action: "delete",
      moduleOverrides: ws.modulePermissions,
      viewerShares: wsCtx?.viewerShares,
    }),
    canExport: hasModulePermission({
      role: ws.role,
      isPersonal: ws.isPersonal,
      module: "contacts",
      action: "export",
      moduleOverrides: ws.modulePermissions,
      viewerShares: wsCtx?.viewerShares,
    }),
  };

  if (!isPublicSupabaseConfigured() || !permissions.canView) {
    return {
      profile,
      contacts: [],
      tags: [],
      tablesReady: true,
      permissions,
    };
  }

  const supabase = await createClient();

  const contactsQuery = supabase
    .from("contacts")
    .select(
      "id, user_id, workspace_id, department_name, connection_id, matched_avtive_user_id, relationship_type, full_name, title, company, email, phone, website, handle, location, category, notes, source, is_disconnected, disconnected_at, created_at, updated_at"
    )
    .order("updated_at", { ascending: false })
    .limit(300);

  const tagsQuery = supabase
    .from("contact_tags")
    .select("id, workspace_id, name, color")
    .order("name", { ascending: true });

  const connectionsQuery = supabase
    .from("connections")
    .select("id, status, follow_up_status")
    .limit(300);

  const notesQuery = supabase
    .from("meeting_notes")
    .select("id, connection_id, title, meeting_date, structured_notes")
    .order("meeting_date", { ascending: false })
    .limit(200);

  const remindersQuery = supabase
    .from("reminders")
    .select("id, connection_id, contact_id, title, remind_at, status, reminder_type")
    .order("remind_at", { ascending: true })
    .limit(200);

  const [contactsRes, tagsRes, connectionsRes, notesRes, remindersRes] =
    await Promise.all([
      scopedWorkspaceId
        ? contactsQuery.eq("workspace_id", scopedWorkspaceId)
        : contactsQuery.eq("user_id", profile.userId).is("workspace_id", null),
      scopedWorkspaceId
        ? tagsQuery.eq("workspace_id", scopedWorkspaceId)
        : tagsQuery.eq("user_id", profile.userId).is("workspace_id", null),
      scopedWorkspaceId
        ? connectionsQuery.eq("workspace_id", scopedWorkspaceId)
        : connectionsQuery.eq("user_id", profile.userId).is("workspace_id", null),
      scopedWorkspaceId
        ? notesQuery.eq("workspace_id", scopedWorkspaceId)
        : notesQuery.eq("user_id", profile.userId).is("workspace_id", null),
      scopedWorkspaceId
        ? remindersQuery.eq("workspace_id", scopedWorkspaceId)
        : remindersQuery.eq("user_id", profile.userId).is("workspace_id", null),
    ]);

  if (isMissingTableError(contactsRes.error)) {
    return {
      profile,
      contacts: [],
      tags: [],
      tablesReady: false,
      permissions,
    };
  }

  const tags: ContactTag[] = (tagsRes.data ?? []).map((row) => ({
    id: row.id,
    workspaceId: row.workspace_id,
    name: row.name,
    color: row.color || "#335CFF",
  }));
  const tagMap = new Map(tags.map((tag) => [tag.id, tag]));

  // Defense-in-depth server-side scoping for Manager department isolation, Member ownership,
  // and Viewer explicit shares (mirrors Postgres RLS).
  const callerDeptLower = (wsCtx?.departmentName ?? "").trim().toLowerCase();
  const visibleContactRows = (contactsRes.data ?? []).filter((row) => {
    if (!scopedWorkspaceId) return true;
    if (ws.role === "owner" || ws.role === "admin") return true;
    if (ws.role === "manager") {
      if (row.user_id === profile.userId) return true;
      const rowDept = (row.department_name ?? "").trim().toLowerCase();
      return Boolean(callerDeptLower && rowDept && rowDept === callerDeptLower);
    }
    if (ws.role === "member") {
      return row.user_id === profile.userId;
    }
    if (ws.role === "viewer") {
      return hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "view",
        viewerShares: wsCtx?.viewerShares,
        recordId: row.id,
      });
    }
    return false;
  });

  const contactIds = visibleContactRows.map((row) => row.id);
  const tagLinksByContact = new Map<string, ContactTag[]>();
  if (contactIds.length > 0) {
    const assignmentsRes = await supabase
      .from("contact_tag_assignments")
      .select("contact_id, tag_id")
      .in("contact_id", contactIds);

    for (const row of assignmentsRes.data ?? []) {
      const tag = tagMap.get(row.tag_id);
      if (!tag) continue;
      const list = tagLinksByContact.get(row.contact_id) ?? [];
      list.push(tag);
      tagLinksByContact.set(row.contact_id, list);
    }
  }

  const connectionStatusMap = new Map<
    string,
    { status: "pending" | "accepted" | "rejected"; followUpStatus: FollowUpDeliveryStatus }
  >();
  for (const row of connectionsRes.data ?? []) {
    connectionStatusMap.set(row.id, {
      status: (row.status as "pending" | "accepted" | "rejected") || "pending",
      followUpStatus: (row.follow_up_status as FollowUpDeliveryStatus) || "none",
    });
  }

  const notesByConnection = new Map<string, ContactLinkedNote[]>();
  for (const row of notesRes.data ?? []) {
    if (!row.connection_id) continue;
    const structured =
      row.structured_notes && typeof row.structured_notes === "object"
        ? (row.structured_notes as Record<string, unknown>)
        : {};
    const summary =
      typeof structured.summary === "string" ? structured.summary.trim() : "";
    const list = notesByConnection.get(row.connection_id) ?? [];
    list.push({
      id: row.id,
      title: row.title,
      meetingDate: row.meeting_date,
      summary,
    });
    notesByConnection.set(row.connection_id, list);
  }

  const remindersByContact = new Map<string, ContactLinkedReminder[]>();
  const remindersByConnection = new Map<string, ContactLinkedReminder[]>();
  for (const row of remindersRes.data ?? []) {
    const item: ContactLinkedReminder = {
      id: row.id,
      title: row.title ?? "Reminder",
      dueAt: row.remind_at,
      status: row.status,
      reminderType: row.reminder_type,
    };
    if (row.contact_id) {
      const list = remindersByContact.get(row.contact_id) ?? [];
      list.push(item);
      remindersByContact.set(row.contact_id, list);
    }
    if (row.connection_id) {
      const list = remindersByConnection.get(row.connection_id) ?? [];
      list.push(item);
      remindersByConnection.set(row.connection_id, list);
    }
  }

  const contacts: ContactRecord[] = visibleContactRows.map((row) => {
    const connMeta = row.connection_id
      ? connectionStatusMap.get(row.connection_id)
      : undefined;
    const directReminders = remindersByContact.get(row.id) ?? [];
    const connReminders = row.connection_id
      ? remindersByConnection.get(row.connection_id) ?? []
      : [];
    const seenRem = new Set<string>();
    const linkedReminders = [...directReminders, ...connReminders].filter((r) => {
      if (seenRem.has(r.id)) return false;
      seenRem.add(r.id);
      return true;
    });

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      connectionId: row.connection_id,
      matchedUserId: row.matched_avtive_user_id,
      relationshipType:
        row.relationship_type === "confirmed_avtive_connection"
          ? ("confirmed_avtive_connection" as ContactRelationshipType)
          : ("captured_contact" as ContactRelationshipType),
      fullName: row.full_name,
      title: row.title ?? "",
      company: row.company ?? "",
      email: row.email ?? "",
      phone: row.phone ?? "",
      website: row.website ?? "",
      handle: row.handle ?? "",
      location: row.location ?? "",
      category: row.category ?? "",
      notes: row.notes ?? "",
      source: (row.source as ConnectionSource) || "manual",
      isDisconnected: Boolean(row.is_disconnected),
      disconnectedAt: row.disconnected_at,
      tags: tagLinksByContact.get(row.id) ?? [],
      followUpStatus: connMeta?.followUpStatus ?? "none",
      connectionStatus: connMeta?.status ?? null,
      linkedNotes: row.connection_id
        ? notesByConnection.get(row.connection_id) ?? []
        : [],
      linkedReminders,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  return {
    profile,
    contacts,
    tags,
    tablesReady: true,
    permissions,
  };
}
