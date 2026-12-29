import { createHash } from "node:crypto";
import { cache } from "react";
import {
  isPublicSupabaseConfigured,
  isServerSupabaseAdminConfigured,
} from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  normalizeWorkspaceRole,
  sanitizeModulePermissions,
} from "./permissions";
import { deriveUniqueWorkspaceSlug } from "./workspaces.schemas";
import type {
  WorkspaceInvitationRecord,
  WorkspaceInvitationStatus,
  WorkspaceInvitePreview,
  WorkspaceJoinRequestRecord,
  WorkspaceJoinRequestStatus,
  WorkspaceLifecycleStatus,
  WorkspaceMemberRecord,
  WorkspaceModulePermissions,
  WorkspacePermissionAction,
  WorkspaceRole,
  WorkspaceShareJoinPreview,
  WorkspaceSummary,
  WorkspaceType,
  WorkspaceViewerShareRecord,
} from "./workspaces.types";

export const PERSONAL_FALLBACK_WORKSPACE_ID = "personal-default";

export function normalizeInviteToken(rawToken: string): string {
  const trimmed = rawToken.trim();
  if (!trimmed.includes("%")) return trimmed;
  try {
    return decodeURIComponent(trimmed).trim();
  } catch {
    return trimmed;
  }
}

export function hashWorkspaceInviteToken(rawToken: string): string {
  return createHash("sha256").update(normalizeInviteToken(rawToken)).digest("hex");
}

function isMissingWorkspacesSchemaError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST204" ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  );
}

function normalizeWorkspaceType(
  raw: unknown,
  isPersonal: boolean
): WorkspaceType {
  if (isPersonal) return "personal";
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (val === "business" || val === "team" || val === "freelance") return val;
  return "business";
}

function normalizeLifecycleStatus(
  raw: unknown,
  archivedAt: string | null
): WorkspaceLifecycleStatus {
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (val === "deactivated" || val === "pending_deletion" || val === "active") {
    return val;
  }
  return archivedAt ? "deactivated" : "active";
}

function buildSyntheticPersonalWorkspace(
  userId: string,
  defaultName: string
): WorkspaceSummary {
  return {
    id: PERSONAL_FALLBACK_WORKSPACE_ID,
    name: defaultName,
    slug: deriveUniqueWorkspaceSlug(defaultName, userId),
    workspaceType: "personal",
    description: "Your primary personal Avtive workspace",
    iconUrl: null,
    isPersonal: true,
    status: "active",
    deactivatedAt: null,
    deletionRequestedAt: null,
    scheduledPurgeAt: null,
    archivedAt: null,
    role: "owner",
    departmentName: null,
    modulePermissions: {},
    ownerUserId: userId,
    createdAt: new Date(0).toISOString(),
  };
}

/**
 * Loads all active workspaces accessible to the authenticated user and resolves the
 * active workspace from `user_settings.active_workspace_id` with membership & active-status checks.
 */
export const getUserWorkspacesState = cache(async function getUserWorkspacesState(
  userId: string,
  defaultWorkspaceName: string
): Promise<{
  workspaces: WorkspaceSummary[];
  inactiveOwnedWorkspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  ownedWorkspaceCount: number;
  tablesReady: boolean;
}> {
  const syntheticPersonal = buildSyntheticPersonalWorkspace(
    userId,
    defaultWorkspaceName
  );

  if (!isPublicSupabaseConfigured()) {
    return {
      workspaces: [syntheticPersonal],
      inactiveOwnedWorkspaces: [],
      activeWorkspace: syntheticPersonal,
      ownedWorkspaceCount: 1,
      tablesReady: false,
    };
  }

  const supabase = await createClient();

  const [membershipsRes, settingsRes] = await Promise.all([
    supabase
      .from("workspace_members")
      .select("workspace_id, role, department_name, module_permissions")
      .eq("user_id", userId),
    supabase
      .from("user_settings")
      .select("active_workspace_id")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  let membershipRows: Array<{
    workspace_id: string;
    role: string;
    department_name?: string | null;
    module_permissions?: unknown;
  }> = (membershipsRes.data ?? []) as Array<{
    workspace_id: string;
    role: string;
    department_name?: string | null;
    module_permissions?: unknown;
  }>;

  if (membershipsRes.error) {
    // Fallback if V1 columns have not been applied remotely yet
    if (
      membershipsRes.error.code === "42703" ||
      membershipsRes.error.message?.includes("department_name") ||
      membershipsRes.error.message?.includes("module_permissions")
    ) {
      const legacyMem = await supabase
        .from("workspace_members")
        .select("workspace_id, role")
        .eq("user_id", userId);
      if (isMissingWorkspacesSchemaError(legacyMem.error)) {
        return {
          workspaces: [syntheticPersonal],
          inactiveOwnedWorkspaces: [],
          activeWorkspace: syntheticPersonal,
          ownedWorkspaceCount: 1,
          tablesReady: false,
        };
      }
      membershipRows = (legacyMem.data ?? []).map((r) => ({
        workspace_id: r.workspace_id,
        role: r.role,
        department_name: null,
        module_permissions: {},
      }));
    } else if (isMissingWorkspacesSchemaError(membershipsRes.error)) {
      return {
        workspaces: [syntheticPersonal],
        inactiveOwnedWorkspaces: [],
        activeWorkspace: syntheticPersonal,
        ownedWorkspaceCount: 1,
        tablesReady: false,
      };
    }
  }

  const membershipByWs = new Map<
    string,
    {
      role: WorkspaceRole;
      departmentName: string | null;
      modulePermissions: WorkspaceModulePermissions;
    }
  >();
  for (const row of membershipRows) {
    const role = normalizeWorkspaceRole(row.role);
    membershipByWs.set(row.workspace_id, {
      role,
      departmentName:
        typeof row.department_name === "string" && row.department_name.trim()
          ? row.department_name.trim()
          : null,
      modulePermissions: sanitizeModulePermissions(role, row.module_permissions),
    });
  }

  let { data: initialWorkspaceRows, error: wsError } = await supabase
    .from("workspaces")
    .select(
      "id, owner_user_id, name, slug, workspace_type, description, icon_url, is_personal, status, deactivated_at, deletion_requested_at, scheduled_purge_at, archived_at, allow_member_invite_sharing, share_invite_token_hash, created_at"
    )
    .order("is_personal", { ascending: false })
    .order("created_at", { ascending: true });

  if (
    wsError &&
    (wsError.code === "42703" ||
      wsError.message?.includes("workspace_type") ||
      wsError.message?.includes("status") ||
      wsError.message?.includes("allow_member_invite_sharing"))
  ) {
    const legacyWs = await supabase
      .from("workspaces")
      .select(
        "id, owner_user_id, name, slug, description, icon_url, is_personal, archived_at, created_at"
      )
      .order("is_personal", { ascending: false })
      .order("created_at", { ascending: true });
    wsError = legacyWs.error;
    initialWorkspaceRows = (legacyWs.data ?? []).map((row) => ({
      ...row,
      workspace_type: row.is_personal ? "personal" : "business",
      status: row.archived_at ? "deactivated" : "active",
      deactivated_at: row.archived_at,
      deletion_requested_at: null,
      scheduled_purge_at: null,
      allow_member_invite_sharing: false,
      share_invite_token_hash: null,
    }));
  }

  if (isMissingWorkspacesSchemaError(wsError)) {
    return {
      workspaces: [syntheticPersonal],
      inactiveOwnedWorkspaces: [],
      activeWorkspace: syntheticPersonal,
      ownedWorkspaceCount: 1,
      tablesReady: false,
    };
  }

  let workspaceRows = initialWorkspaceRows ?? [];

  const personalRow = workspaceRows.find(
    (w) => w.owner_user_id === userId && w.is_personal
  );
  const needsPersonalBootstrap =
    !wsError && (!personalRow || !membershipByWs.has(personalRow.id));

  // Transaction-safe server RPC bootstrap: guarantees every Owner & Invited User has
  // an active Personal Workspace + verified Owner row in `workspace_members` + valid active workspace.
  if (needsPersonalBootstrap) {
    const safeDefaultName = defaultWorkspaceName.trim().slice(0, 80) || "Personal Workspace";
    let bootstrapped = false;

    try {
      const rpcRes = await supabase.rpc("ensure_personal_workspace", {
        p_default_name: safeDefaultName,
      });
      const rec =
        rpcRes.data && typeof rpcRes.data === "object" && !Array.isArray(rpcRes.data)
          ? (rpcRes.data as Record<string, unknown>)
          : null;
      if (!rpcRes.error && rec?.ok === true) {
        bootstrapped = true;
      }
    } catch {
      bootstrapped = false;
    }

    // Pre-Migration #17 fallback: repair missing personal workspace / membership and check errors explicitly
    if (!bootstrapped) {
      let targetPersonalId = personalRow?.id ?? null;
      if (!targetPersonalId) {
        const personalSlug = deriveUniqueWorkspaceSlug(
          `${safeDefaultName}-personal`,
          userId
        );
        const { data: createdWs, error: insertWsErr } = await supabase
          .from("workspaces")
          .insert({
            owner_user_id: userId,
            name: safeDefaultName,
            slug: personalSlug,
            workspace_type: "personal",
            description: "Primary personal workspace",
            is_personal: true,
            status: "active",
          })
          .select("id")
          .maybeSingle();
        if (!insertWsErr && createdWs?.id) {
          targetPersonalId = createdWs.id;
        }
      }
      if (targetPersonalId && !membershipByWs.has(targetPersonalId)) {
        await supabase
          .from("workspace_members")
          .insert({
            workspace_id: targetPersonalId,
            user_id: userId,
            role: "owner",
          });
      }
    }

    // Re-read verified memberships and workspaces from PostgreSQL after bootstrap/repair
    const [refreshedMem, refreshedWs] = await Promise.all([
      supabase
        .from("workspace_members")
        .select("workspace_id, role, department_name, module_permissions")
        .eq("user_id", userId),
      supabase
        .from("workspaces")
        .select(
          "id, owner_user_id, name, slug, workspace_type, description, icon_url, is_personal, status, deactivated_at, deletion_requested_at, scheduled_purge_at, archived_at, allow_member_invite_sharing, share_invite_token_hash, created_at"
        )
        .order("is_personal", { ascending: false })
        .order("created_at", { ascending: true }),
    ]);

    if (!refreshedMem.error && refreshedMem.data) {
      membershipByWs.clear();
      for (const row of refreshedMem.data) {
        const role = normalizeWorkspaceRole(row.role);
        membershipByWs.set(row.workspace_id, {
          role,
          departmentName:
            typeof row.department_name === "string" && row.department_name.trim()
              ? row.department_name.trim()
              : null,
          modulePermissions: sanitizeModulePermissions(role, row.module_permissions),
        });
      }
    }
    if (!refreshedWs.error && refreshedWs.data) {
      workspaceRows = refreshedWs.data;
    }
  }

  // Load optional team contact info stored on workspace_cards
  const memberWsIds = workspaceRows
    .filter((row) => membershipByWs.has(row.id))
    .map((row) => row.id);
  const cardContactByWs = new Map<
    string,
    {
      contactEmail: string | null;
      contactCountryCode: string | null;
      contactPhone: string | null;
    }
  >();
  if (memberWsIds.length > 0) {
    try {
      const { data: cardRows } = await supabase
        .from("workspace_cards")
        .select(
          "workspace_id, contact_email, contact_country_code, contact_phone"
        )
        .in("workspace_id", memberWsIds);
      for (const c of cardRows ?? []) {
        cardContactByWs.set(c.workspace_id, {
          contactEmail: c.contact_email ?? null,
          contactCountryCode: c.contact_country_code ?? null,
          contactPhone: c.contact_phone ?? null,
        });
      }
    } catch {
      // Leave optional contact fields empty if unavailable
    }
  }

  // Only surface workspaces with a verified `workspace_members` row so users never see
  // an inaccessible workspace that fails on switch.
  const mappedAll: WorkspaceSummary[] = workspaceRows
    .filter((row) => membershipByWs.has(row.id))
    .map((row) => {
      const mem = membershipByWs.get(row.id)!;
      const cardContact = cardContactByWs.get(row.id);
      const role: WorkspaceRole = mem.role;
      const status = normalizeLifecycleStatus(row.status, row.archived_at);
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        workspaceType: normalizeWorkspaceType(
          row.workspace_type,
          row.is_personal
        ),
        description: row.description,
        iconUrl: row.icon_url,
        isPersonal: row.is_personal,
        status,
        deactivatedAt: row.deactivated_at ?? null,
        deletionRequestedAt: row.deletion_requested_at ?? null,
        scheduledPurgeAt: row.scheduled_purge_at ?? null,
        archivedAt: row.archived_at,
        allowMemberInviteSharing: Boolean(row.allow_member_invite_sharing),
        hasShareInviteLink: Boolean(row.share_invite_token_hash),
        role,
        departmentName: mem.departmentName ?? null,
        modulePermissions: mem.modulePermissions ?? {},
        contactEmail: cardContact?.contactEmail ?? null,
        contactCountryCode: cardContact?.contactCountryCode ?? null,
        contactPhone: cardContact?.contactPhone ?? null,
        ownerUserId: row.owner_user_id,
        createdAt: row.created_at,
      };
    });

  const ownedWorkspaceCount = mappedAll.filter(
    (w) => w.ownerUserId === userId
  ).length;

  const activeList = mappedAll.filter(
    (w) => w.status === "active" && !w.archivedAt
  );
  const inactiveOwnedWorkspaces = mappedAll.filter(
    (w) =>
      w.ownerUserId === userId &&
      !w.isPersonal &&
      (w.status === "deactivated" || w.status === "pending_deletion" || Boolean(w.archivedAt))
  );

  if (activeList.length === 0) {
    return {
      workspaces: [syntheticPersonal],
      inactiveOwnedWorkspaces,
      activeWorkspace: syntheticPersonal,
      ownedWorkspaceCount: Math.max(1, ownedWorkspaceCount),
      tablesReady: true,
    };
  }

  const preferredId =
    !settingsRes.error && settingsRes.data?.active_workspace_id
      ? settingsRes.data.active_workspace_id
      : null;

  const activeWorkspace =
    activeList.find((w) => w.id === preferredId) ??
    activeList.find((w) => w.isPersonal && w.ownerUserId === userId) ??
    activeList[0];

  return {
    workspaces: activeList,
    inactiveOwnedWorkspaces,
    activeWorkspace,
    ownedWorkspaceCount,
    tablesReady: true,
  };
});

/**
 * Lightweight server helper resolving the authenticated caller's active workspace,
 * role, department, module permission overrides, and (for Viewers) explicit shares.
 */
export async function resolveActiveWorkspaceContext(userId: string): Promise<{
  workspaceId: string | null;
  role: WorkspaceRole;
  isPersonal: boolean;
  departmentName: string | null;
  modulePermissions: WorkspaceModulePermissions;
  viewerShares: WorkspaceViewerShareRecord[];
}> {
  const defaultPersonal = {
    workspaceId: null,
    role: "owner" as WorkspaceRole,
    isPersonal: true,
    departmentName: null,
    modulePermissions: {} as WorkspaceModulePermissions,
    viewerShares: [] as WorkspaceViewerShareRecord[],
  };

  if (!isPublicSupabaseConfigured()) {
    return defaultPersonal;
  }

  try {
    const supabase = await createClient();
    const { data: settings, error: settingsErr } = await supabase
      .from("user_settings")
      .select("active_workspace_id")
      .eq("user_id", userId)
      .maybeSingle();

    const activeId =
      !settingsErr && settings?.active_workspace_id
        ? settings.active_workspace_id
        : null;

    if (!activeId) {
      return defaultPersonal;
    }

    const [{ data: ws, error: wsErr }, { data: membership, error: memErr }] =
      await Promise.all([
        supabase
          .from("workspaces")
          .select("id, is_personal, status, archived_at")
          .eq("id", activeId)
          .maybeSingle(),
        supabase
          .from("workspace_members")
          .select("role, department_name, module_permissions")
          .eq("workspace_id", activeId)
          .eq("user_id", userId)
          .maybeSingle(),
      ]);

    // Fallback when V1 columns aren't yet migrated
    let effectiveWs = ws as {
      id: string;
      is_personal: boolean;
      status?: string | null;
      archived_at: string | null;
    } | null;
    let effectiveMem = membership as {
      role: string;
      department_name?: string | null;
      module_permissions?: unknown;
    } | null;

    if (wsErr && (wsErr.code === "42703" || wsErr.message?.includes("status"))) {
      const legacy = await supabase
        .from("workspaces")
        .select("id, is_personal, archived_at")
        .eq("id", activeId)
        .maybeSingle();
      effectiveWs = legacy.data
        ? { ...legacy.data, status: legacy.data.archived_at ? "deactivated" : "active" }
        : null;
    }

    if (
      memErr &&
      (memErr.code === "42703" ||
        memErr.message?.includes("department_name") ||
        memErr.message?.includes("module_permissions"))
    ) {
      const legacy = await supabase
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", activeId)
        .eq("user_id", userId)
        .maybeSingle();
      effectiveMem = legacy.data
        ? { role: legacy.data.role, department_name: null, module_permissions: {} }
        : null;
    }

    if (
      !effectiveWs ||
      effectiveWs.archived_at ||
      (effectiveWs.status && effectiveWs.status !== "active") ||
      !effectiveMem?.role
    ) {
      return defaultPersonal;
    }

    const role = normalizeWorkspaceRole(effectiveMem.role);
    if (effectiveWs.is_personal) {
      return { ...defaultPersonal, role };
    }

    let viewerShares: WorkspaceViewerShareRecord[] = [];
    if (role === "viewer") {
      const { data: shareRows } = await supabase
        .from("workspace_viewer_shares")
        .select(
          "id, workspace_id, viewer_user_id, shared_by_user_id, module_key, record_id, allowed_actions, notify_on_revoke, revoked_at, created_at"
        )
        .eq("workspace_id", effectiveWs.id)
        .eq("viewer_user_id", userId)
        .is("revoked_at", null);

      viewerShares = (shareRows ?? []).map((row) => ({
        id: row.id,
        workspaceId: row.workspace_id,
        viewerUserId: row.viewer_user_id,
        sharedByUserId: row.shared_by_user_id,
        moduleKey: row.module_key as WorkspaceViewerShareRecord["moduleKey"],
        recordId: row.record_id,
        allowedActions: Array.isArray(row.allowed_actions)
          ? (row.allowed_actions.filter(
              (a): a is WorkspacePermissionAction => typeof a === "string"
            ) as WorkspacePermissionAction[])
          : ["view"],
        notifyOnRevoke: row.notify_on_revoke,
        revokedAt: row.revoked_at,
        createdAt: row.created_at,
      }));
    }

    return {
      workspaceId: effectiveWs.id,
      role,
      isPersonal: false,
      departmentName:
        typeof effectiveMem.department_name === "string" &&
        effectiveMem.department_name.trim()
          ? effectiveMem.department_name.trim()
          : null,
      modulePermissions: sanitizeModulePermissions(
        role,
        effectiveMem.module_permissions
      ),
      viewerShares,
    };
  } catch {
    return defaultPersonal;
  }
}

/**
 * Loads members, pending/recent invitations, and Viewer shares for a workspace.
 */
export async function getWorkspaceCollaborationData(
  workspaceId: string,
  canViewInvites: boolean
): Promise<{
  members: WorkspaceMemberRecord[];
  invitations: WorkspaceInvitationRecord[];
  viewerShares: WorkspaceViewerShareRecord[];
  joinRequests: WorkspaceJoinRequestRecord[];
}> {
  if (
    !isPublicSupabaseConfigured() ||
    workspaceId === PERSONAL_FALLBACK_WORKSPACE_ID
  ) {
    return { members: [], invitations: [], viewerShares: [], joinRequests: [] };
  }

  const supabase = await createClient();

  const [membersRes, invitesRes, sharesRes, joinReqRes] = await Promise.all([
    supabase.rpc("get_workspace_member_directory", {
      p_workspace_id: workspaceId,
    }),
    canViewInvites
      ? supabase
          .from("workspace_invitations")
          .select(
            "id, workspace_id, email, role, department_name, grant_prior_data_access, status, expires_at, responded_at, created_at"
          )
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
    canViewInvites
      ? supabase
          .from("workspace_viewer_shares")
          .select(
            "id, workspace_id, viewer_user_id, shared_by_user_id, module_key, record_id, allowed_actions, notify_on_revoke, revoked_at, created_at"
          )
          .eq("workspace_id", workspaceId)
          .is("revoked_at", null)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
    canViewInvites
      ? supabase
          .from("workspace_join_requests")
          .select(
            "id, workspace_id, user_id, requested_role, status, message, reviewed_at, expires_at, created_at"
          )
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
  ]);

  let inviteRows = invitesRes.data ?? [];
  if (
    canViewInvites &&
    invitesRes.error &&
    (invitesRes.error.code === "42703" ||
      invitesRes.error.message?.includes("department_name"))
  ) {
    const legacy = await supabase
      .from("workspace_invitations")
      .select(
        "id, workspace_id, email, role, status, expires_at, responded_at, created_at"
      )
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(50);
    inviteRows = (legacy.data ?? []).map((row) => ({
      ...row,
      department_name: null,
      grant_prior_data_access: false,
    }));
  }

  const rawMembers = Array.isArray(membersRes.data) ? membersRes.data : [];
  const members: WorkspaceMemberRecord[] = rawMembers.map((item) => {
    const rec = (item ?? {}) as Record<string, unknown>;
    const role = normalizeWorkspaceRole(rec.role);
    return {
      id: String(rec.id ?? ""),
      userId: String(rec.user_id ?? ""),
      role,
      departmentName:
        typeof rec.department_name === "string" ? rec.department_name : null,
      modulePermissions: sanitizeModulePermissions(role, rec.module_permissions),
      dataAccessSince:
        typeof rec.data_access_since === "string" ? rec.data_access_since : null,
      joinedAt: String(rec.joined_at ?? ""),
      name: String(rec.name ?? "Avtive Member"),
      title: typeof rec.title === "string" ? rec.title : null,
      avatarUrl: typeof rec.avatar_url === "string" ? rec.avatar_url : null,
    };
  });

  const invitations: WorkspaceInvitationRecord[] = inviteRows.map((row) => {
    const normalized = normalizeWorkspaceRole(row.role);
    const inviteRole: Exclude<WorkspaceRole, "owner"> =
      normalized === "owner" ? "member" : normalized;
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      email: row.email,
      role: inviteRole,
      departmentName: row.department_name ?? null,
      grantPriorDataAccess: Boolean(row.grant_prior_data_access),
      status: row.status as WorkspaceInvitationStatus,
      expiresAt: row.expires_at,
      respondedAt: row.responded_at,
      createdAt: row.created_at,
    };
  });

  const viewerShares: WorkspaceViewerShareRecord[] = (
    sharesRes.error ? [] : sharesRes.data ?? []
  ).map((row) => ({
    id: row.id,
    workspaceId: row.workspace_id,
    viewerUserId: row.viewer_user_id,
    sharedByUserId: row.shared_by_user_id,
    moduleKey: row.module_key as WorkspaceViewerShareRecord["moduleKey"],
    recordId: row.record_id,
    allowedActions: Array.isArray(row.allowed_actions)
      ? (row.allowed_actions.filter(
          (a): a is WorkspacePermissionAction => typeof a === "string"
        ) as WorkspacePermissionAction[])
      : ["view"],
    notifyOnRevoke: row.notify_on_revoke,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  }));

  const rawJoinRequests = joinReqRes.error ? [] : joinReqRes.data ?? [];
  const applicantIds = Array.from(new Set(rawJoinRequests.map((r) => r.user_id)));
  const applicantProfiles = new Map<
    string,
    { name: string; email: string | null; avatarUrl: string | null }
  >();
  if (applicantIds.length > 0 && isServerSupabaseAdminConfigured()) {
    try {
      const admin = createAdminClient();
      const [profilesRes, contactsRes] = await Promise.all([
        admin
          .from("profiles")
          .select("id, name, avatar_url")
          .in("id", applicantIds),
        admin
          .from("contact_information")
          .select("user_id, email")
          .in("user_id", applicantIds),
      ]);
      const emailByUser = new Map<string, string>();
      for (const c of contactsRes.data ?? []) {
        if (c.email) emailByUser.set(c.user_id, c.email);
      }
      for (const p of profilesRes.data ?? []) {
        applicantProfiles.set(p.id, {
          name: p.name?.trim() || "Avtive User",
          email: emailByUser.get(p.id) ?? null,
          avatarUrl: p.avatar_url?.trim() || null,
        });
      }
    } catch {
      // Fall back gracefully without exposing internal errors
    }
  }

  const joinRequests: WorkspaceJoinRequestRecord[] = rawJoinRequests.map((row) => {
    const info = applicantProfiles.get(row.user_id);
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      userId: row.user_id,
      applicantName: info?.name || "Avtive User",
      applicantEmail: info?.email ?? null,
      applicantAvatarUrl: info?.avatarUrl ?? null,
      requestedRole: row.requested_role === "viewer" ? "viewer" : "member",
      status: row.status as WorkspaceJoinRequestStatus,
      message: row.message ?? null,
      reviewedAt: row.reviewed_at ?? null,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    };
  });

  return { members, invitations, viewerShares, joinRequests };
}

/**
 * Resolves a workspace invitation preview strictly for an authenticated caller via token hash.
 */
export async function getWorkspaceInvitePreviewByToken(
  rawToken: string
): Promise<WorkspaceInvitePreview> {
  if (!isPublicSupabaseConfigured()) {
    return { status: "not_found" };
  }

  const clean = rawToken.trim();
  if (clean.length < 16) {
    return { status: "not_found" };
  }

  const supabase = await createClient();
  const tokenHash = hashWorkspaceInviteToken(clean);
  const { data, error } = await supabase.rpc(
    "get_workspace_invitation_preview",
    {
      p_token_hash: tokenHash,
    }
  );

  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    return { status: "not_found" };
  }

  const rec = data as Record<string, unknown>;
  const status = String(rec.status ?? "not_found");

  if (status === "pending") {
    const normalized = normalizeWorkspaceRole(rec.role);
    const inviteRole: Exclude<WorkspaceRole, "owner"> =
      normalized === "owner" ? "member" : normalized;
    return {
      status: "pending",
      workspaceId: String(rec.workspace_id ?? ""),
      workspaceName: String(rec.workspace_name ?? "Workspace"),
      workspaceDescription:
        typeof rec.workspace_description === "string"
          ? rec.workspace_description
          : null,
      workspaceIconUrl:
        typeof rec.workspace_icon_url === "string"
          ? rec.workspace_icon_url
          : null,
      role: inviteRole,
      invitedEmail:
        typeof rec.invited_email === "string" ? rec.invited_email : null,
      departmentName:
        typeof rec.department_name === "string" ? rec.department_name : null,
      expiresAt: String(rec.expires_at ?? ""),
      emailMatches: Boolean(rec.email_matches),
    };
  }

  return {
    status: (
      [
        "not_found",
        "unauthorized",
        "rate_limited",
        "expired",
        "accepted",
        "rejected",
        "revoked",
      ].includes(status)
        ? status
        : "not_found"
    ) as Exclude<WorkspaceInvitePreview["status"], "pending">,
    workspaceName:
      typeof rec.workspace_name === "string" ? rec.workspace_name : undefined,
    role: typeof rec.role === "string" ? rec.role : undefined,
  };
}

/**
 * Rate-limited server-only invitation preview for unauthenticated invitees opening
 * `/workspaces/invite/[token]`. Looks up strictly by SHA-256 token hash via admin client
 * and returns ONLY safe display fields (never raw hashes, member rosters, or private data).
 */
export async function getPublicWorkspaceInvitePreviewByToken(
  rawToken: string,
  rateBucketKey: string
): Promise<WorkspaceInvitePreview> {
  if (!isServerSupabaseAdminConfigured()) {
    return { status: "not_found" };
  }

  const clean = rawToken.trim();
  if (clean.length < 16 || clean.length > 256) {
    return { status: "not_found" };
  }

  try {
    const admin = createAdminClient();
    const { data: rateData, error: rateErr } = await admin.rpc(
      "check_public_rate_limit",
      {
        p_bucket_key: rateBucketKey,
        p_max_hits: 30,
        p_window_seconds: 60,
      }
    );

    if (
      !rateErr &&
      rateData &&
      typeof rateData === "object" &&
      (rateData as { allowed?: boolean }).allowed === false
    ) {
      return { status: "rate_limited" };
    }

    const tokenHash = hashWorkspaceInviteToken(clean);
    const { data: invRow, error: invErr } = await admin
      .from("workspace_invitations")
      .select(
        "workspace_id, email, role, department_name, status, expires_at"
      )
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (invErr || !invRow) {
      return { status: "not_found" };
    }

    const { data: wsRow } = await admin
      .from("workspaces")
      .select("id, name, workspace_type, description, icon_url, status, archived_at")
      .eq("id", invRow.workspace_id)
      .maybeSingle();

    if (!wsRow || wsRow.archived_at || (wsRow.status && wsRow.status !== "active")) {
      return { status: "revoked", workspaceName: wsRow?.name };
    }

    if (invRow.status !== "pending") {
      const normalizedStatus = (
        ["accepted", "rejected", "revoked", "expired"].includes(invRow.status)
          ? invRow.status
          : "not_found"
      ) as Exclude<WorkspaceInvitePreview["status"], "pending">;
      return {
        status: normalizedStatus,
        workspaceName: wsRow.name,
        role: invRow.role,
      };
    }

    if (invRow.expires_at && Date.parse(invRow.expires_at) <= Date.now()) {
      return {
        status: "expired",
        workspaceName: wsRow.name,
        role: invRow.role,
      };
    }

    const normalized = normalizeWorkspaceRole(invRow.role);
    const inviteRole: Exclude<WorkspaceRole, "owner"> =
      normalized === "owner" ? "member" : normalized;

    return {
      status: "pending",
      workspaceId: wsRow.id,
      workspaceName: wsRow.name,
      workspaceType: normalizeWorkspaceType(wsRow.workspace_type, false),
      workspaceDescription: wsRow.description ?? null,
      workspaceIconUrl: wsRow.icon_url ?? null,
      role: inviteRole,
      departmentName: invRow.department_name ?? null,
      invitedEmail: invRow.email ?? null,
      expiresAt: invRow.expires_at,
      emailMatches: false,
    };
  } catch {
    return { status: "not_found" };
  }
}

/**
 * Resolves a shareable email-less workspace invitation link (`workspaces.share_invite_token_hash`)
 * into a safe public preview WITHOUT exposing internal workspace IDs, member lists,
 * or private workspace data.
 */
export async function getWorkspaceShareJoinPreviewByToken(
  rawToken: string
): Promise<WorkspaceShareJoinPreview> {
  if (!isPublicSupabaseConfigured() || !isServerSupabaseAdminConfigured()) {
    return { status: "not_found" };
  }

  const clean = normalizeInviteToken(rawToken);
  if (clean.length < 24) {
    return { status: "not_found" };
  }

  const tokenHash = hashWorkspaceInviteToken(clean);
  const admin = createAdminClient();
  const { data: wsRow, error: wsErr } = await admin
    .from("workspaces")
    .select("id, name, description, icon_url, status, archived_at, is_personal")
    .eq("share_invite_token_hash", tokenHash)
    .maybeSingle();

  if (
    wsErr ||
    !wsRow ||
    wsRow.is_personal ||
    wsRow.archived_at ||
    (wsRow.status && wsRow.status !== "active")
  ) {
    return { status: "not_found" };
  }

  const baseMeta = {
    workspaceName: wsRow.name,
    workspaceDescription: wsRow.description ?? null,
    workspaceIconUrl: wsRow.icon_url ?? null,
  };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "unauthenticated", ...baseMeta };
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  if (!meta.onboarding_completed) {
    return { status: "needs_profile", ...baseMeta };
  }

  const [memberRes, joinReqRes] = await Promise.all([
    admin
      .from("workspace_members")
      .select("id")
      .eq("workspace_id", wsRow.id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin
      .from("workspace_join_requests")
      .select("status")
      .eq("workspace_id", wsRow.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (memberRes.data?.id) {
    return { status: "already_member", ...baseMeta };
  }

  if (joinReqRes.data?.status === "pending") {
    return { status: "pending_request", ...baseMeta };
  }

  if (joinReqRes.data?.status === "rejected") {
    return { status: "rejected_request", ...baseMeta };
  }

  return { status: "eligible", ...baseMeta };
}
