import { createHash } from "node:crypto";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { deriveUniqueWorkspaceSlug } from "./workspaces.schemas";
import type {
  WorkspaceInvitationRecord,
  WorkspaceInvitationStatus,
  WorkspaceInvitePreview,
  WorkspaceMemberRecord,
  WorkspaceRole,
  WorkspaceSummary,
} from "./workspaces.types";

export const PERSONAL_FALLBACK_WORKSPACE_ID = "personal-default";

export function hashWorkspaceInviteToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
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

function buildSyntheticPersonalWorkspace(
  userId: string,
  defaultName: string
): WorkspaceSummary {
  return {
    id: PERSONAL_FALLBACK_WORKSPACE_ID,
    name: defaultName,
    slug: deriveUniqueWorkspaceSlug(defaultName, userId),
    description: "Your primary personal Avtive workspace",
    iconUrl: null,
    isPersonal: true,
    archivedAt: null,
    role: "owner",
    ownerUserId: userId,
    createdAt: new Date(0).toISOString(),
  };
}

/**
 * Loads all active workspaces accessible to the authenticated user and resolves the
 * active workspace from `user_settings.active_workspace_id` with membership verification.
 */
export async function getUserWorkspacesState(
  userId: string,
  defaultWorkspaceName: string
): Promise<{
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  tablesReady: boolean;
}> {
  const syntheticPersonal = buildSyntheticPersonalWorkspace(
    userId,
    defaultWorkspaceName
  );

  if (!isPublicSupabaseConfigured()) {
    return {
      workspaces: [syntheticPersonal],
      activeWorkspace: syntheticPersonal,
      tablesReady: false,
    };
  }

  const supabase = await createClient();

  const [membershipsRes, settingsRes] = await Promise.all([
    supabase
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", userId),
    supabase
      .from("user_settings")
      .select("active_workspace_id")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (isMissingWorkspacesSchemaError(membershipsRes.error)) {
    return {
      workspaces: [syntheticPersonal],
      activeWorkspace: syntheticPersonal,
      tablesReady: false,
    };
  }

  const roleByWorkspaceId = new Map<string, WorkspaceRole>();
  for (const row of membershipsRes.data ?? []) {
    const role: WorkspaceRole =
      row.role === "owner" || row.role === "admin" ? row.role : "member";
    roleByWorkspaceId.set(row.workspace_id, role);
  }

  const { data: initialWorkspaceRows, error: wsError } = await supabase
    .from("workspaces")
    .select(
      "id, owner_user_id, name, slug, description, icon_url, is_personal, archived_at, created_at"
    )
    .is("archived_at", null)
    .order("is_personal", { ascending: false })
    .order("created_at", { ascending: true });
  let workspaceRows = initialWorkspaceRows;

  if (isMissingWorkspacesSchemaError(wsError)) {
    return {
      workspaces: [syntheticPersonal],
      activeWorkspace: syntheticPersonal,
      tablesReady: false,
    };
  }

  const hasPersonal = (workspaceRows ?? []).some(
    (w) => w.owner_user_id === userId && w.is_personal
  );

  // Auto-provision the user's Personal workspace row once the workspaces migration is live
  if (!hasPersonal && !wsError) {
    const personalSlug = deriveUniqueWorkspaceSlug(
      `${defaultWorkspaceName}-personal`,
      userId
    );
    const { data: createdWs } = await supabase
      .from("workspaces")
      .insert({
        owner_user_id: userId,
        name: defaultWorkspaceName,
        slug: personalSlug,
        description: "Primary personal workspace",
        is_personal: true,
      })
      .select(
        "id, owner_user_id, name, slug, description, icon_url, is_personal, archived_at, created_at"
      )
      .maybeSingle();

    if (createdWs) {
      await supabase.from("workspace_members").upsert(
        {
          workspace_id: createdWs.id,
          user_id: userId,
          role: "owner",
        },
        { onConflict: "workspace_id,user_id" }
      );
      roleByWorkspaceId.set(createdWs.id, "owner");
      workspaceRows = [createdWs, ...(workspaceRows ?? [])];
    }
  }

  const workspaces: WorkspaceSummary[] = (workspaceRows ?? [])
    .filter((row) => roleByWorkspaceId.has(row.id) || row.owner_user_id === userId)
    .map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      iconUrl: row.icon_url,
      isPersonal: row.is_personal,
      archivedAt: row.archived_at,
      role:
        roleByWorkspaceId.get(row.id) ??
        (row.owner_user_id === userId ? "owner" : "member"),
      ownerUserId: row.owner_user_id,
      createdAt: row.created_at,
    }));

  if (workspaces.length === 0) {
    return {
      workspaces: [syntheticPersonal],
      activeWorkspace: syntheticPersonal,
      tablesReady: true,
    };
  }

  const preferredId =
    !settingsRes.error && settingsRes.data?.active_workspace_id
      ? settingsRes.data.active_workspace_id
      : null;

  const activeWorkspace =
    workspaces.find((w) => w.id === preferredId) ??
    workspaces.find((w) => w.isPersonal && w.ownerUserId === userId) ??
    workspaces[0];

  return {
    workspaces,
    activeWorkspace,
    tablesReady: true,
  };
}

/**
 * Lightweight helper for Server Actions & Queries to determine whether the caller
 * is operating inside an isolated additional workspace (`workspaceId !== null`)
 * or their default personal workspace (`workspaceId === null`), safely degrading
 * to personal mode when migrations are not yet applied or in mocked unit tests.
 */
export async function resolveActiveWorkspaceContext(userId: string): Promise<{
  workspaceId: string | null;
  role: WorkspaceRole;
  isPersonal: boolean;
}> {
  if (!isPublicSupabaseConfigured()) {
    return { workspaceId: null, role: "owner", isPersonal: true };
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
      return { workspaceId: null, role: "owner", isPersonal: true };
    }

    const [{ data: ws, error: wsErr }, { data: membership, error: memErr }] =
      await Promise.all([
        supabase
          .from("workspaces")
          .select("id, is_personal, archived_at")
          .eq("id", activeId)
          .maybeSingle(),
        supabase
          .from("workspace_members")
          .select("role")
          .eq("workspace_id", activeId)
          .eq("user_id", userId)
          .maybeSingle(),
      ]);

    if (wsErr || memErr || !ws || ws.archived_at || !membership?.role) {
      return { workspaceId: null, role: "owner", isPersonal: true };
    }

    const role: WorkspaceRole =
      membership.role === "owner" || membership.role === "admin"
        ? membership.role
        : "member";

    if (ws.is_personal) {
      return { workspaceId: null, role, isPersonal: true };
    }

    return { workspaceId: ws.id, role, isPersonal: false };
  } catch {
    return { workspaceId: null, role: "owner", isPersonal: true };
  }
}

/**
 * Loads members and pending/recent invitations for a workspace where the caller is a member.
 */
export async function getWorkspaceCollaborationData(
  workspaceId: string,
  canViewInvites: boolean
): Promise<{
  members: WorkspaceMemberRecord[];
  invitations: WorkspaceInvitationRecord[];
}> {
  if (
    !isPublicSupabaseConfigured() ||
    workspaceId === PERSONAL_FALLBACK_WORKSPACE_ID
  ) {
    return { members: [], invitations: [] };
  }

  const supabase = await createClient();

  const [membersRes, invitesRes] = await Promise.all([
    supabase.rpc("get_workspace_member_directory", {
      p_workspace_id: workspaceId,
    }),
    canViewInvites
      ? supabase
          .from("workspace_invitations")
          .select(
            "id, workspace_id, email, role, status, expires_at, responded_at, created_at"
          )
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const rawMembers = Array.isArray(membersRes.data) ? membersRes.data : [];
  const members: WorkspaceMemberRecord[] = rawMembers.map((item) => {
    const rec = (item ?? {}) as Record<string, unknown>;
    const role: WorkspaceRole =
      rec.role === "owner" || rec.role === "admin" ? rec.role : "member";
    return {
      id: String(rec.id ?? ""),
      userId: String(rec.user_id ?? ""),
      role,
      joinedAt: String(rec.joined_at ?? ""),
      name: String(rec.name ?? "Avtive Member"),
      title: typeof rec.title === "string" ? rec.title : null,
      avatarUrl: typeof rec.avatar_url === "string" ? rec.avatar_url : null,
    };
  });

  const invitations: WorkspaceInvitationRecord[] = (invitesRes.data ?? []).map(
    (row) => ({
      id: row.id,
      workspaceId: row.workspace_id,
      email: row.email,
      role: row.role === "admin" ? "admin" : "member",
      status: row.status as WorkspaceInvitationStatus,
      expiresAt: row.expires_at,
      respondedAt: row.responded_at,
      createdAt: row.created_at,
    })
  );

  return { members, invitations };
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
  const { data, error } = await supabase.rpc("get_workspace_invitation_preview", {
    p_token_hash: tokenHash,
  });

  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    return { status: "not_found" };
  }

  const rec = data as Record<string, unknown>;
  const status = String(rec.status ?? "not_found");

  if (status === "pending") {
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
      role: rec.role === "admin" ? "admin" : "member",
      expiresAt: String(rec.expires_at ?? ""),
      emailMatches: Boolean(rec.email_matches),
    };
  }

  return {
    status: (
      ["not_found", "unauthorized", "expired", "accepted", "rejected", "revoked"].includes(
        status
      )
        ? status
        : "not_found"
    ) as Exclude<WorkspaceInvitePreview["status"], "pending">,
    workspaceName:
      typeof rec.workspace_name === "string" ? rec.workspace_name : undefined,
    role: typeof rec.role === "string" ? rec.role : undefined,
  };
}
