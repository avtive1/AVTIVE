import type {
  WorkspaceModuleKey,
  WorkspaceModulePermissions,
  WorkspacePermissionAction,
  WorkspaceRole,
  WorkspaceViewerShareRecord,
} from "./workspaces.types";

export const MAX_WORKSPACES_PER_USER = 3;

export const WORKSPACE_ROLES: readonly WorkspaceRole[] = [
  "owner",
  "admin",
  "manager",
  "member",
  "viewer",
] as const;

export const WORKSPACE_MODULES: readonly {
  key: WorkspaceModuleKey;
  label: string;
  actions: readonly WorkspacePermissionAction[];
}[] = [
  {
    key: "digital_cards",
    label: "Digital Cards",
    actions: ["view", "create", "edit", "delete", "share"],
  },
  {
    key: "contacts",
    label: "Contacts & Connection History",
    actions: ["view", "create", "edit", "delete", "export"],
  },
  {
    key: "smart_notes",
    label: "Smart Notes",
    actions: ["view", "create", "edit", "delete", "share"],
  },
  {
    key: "ai_assistant",
    label: "AI Assistant",
    actions: ["view", "use_ai", "manage_settings"],
  },
  {
    key: "workspace_members",
    label: "Workspace Members",
    actions: ["view", "invite", "remove", "assign_roles"],
  },
  {
    key: "follow_ups",
    label: "Follow-ups",
    actions: ["view", "create", "edit", "delete"],
  },
  {
    key: "workspace_settings",
    label: "Workspace Settings",
    actions: ["view", "edit"],
  },
] as const;

export const PERMISSION_ACTION_LABELS: Record<WorkspacePermissionAction, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  share: "Share",
  export: "Export",
  invite: "Invite",
  remove: "Remove",
  assign_roles: "Assign Roles",
  use_ai: "Use AI",
  manage_settings: "Manage Settings",
};

export const WORKSPACE_ROLE_DETAILS: Record<
  WorkspaceRole,
  { label: string; shortSummary: string; details: string }
> = {
  owner: {
    label: "Owner",
    shortSummary: "Complete workspace ownership",
    details:
      "Full control over all workspace modules, members, permissions, ownership transfer, deactivation, and deletion.",
  },
  admin: {
    label: "Admin",
    shortSummary: "Manage settings, members & permissions",
    details:
      "Can manage workspace settings, invite or remove members, assign permitted roles, and manage Viewer shares. Cannot transfer ownership or deactivate/delete the workspace.",
  },
  manager: {
    label: "Manager",
    shortSummary: "Manage assigned department or team",
    details:
      "Can manage cards, contacts, Smart Notes, and follow-ups within their assigned department. Cannot manage workspace-wide settings.",
  },
  member: {
    label: "Member",
    shortSummary: "Manage own cards, contacts & notes",
    details:
      "Can manage their own digital cards, contacts, Smart Notes, and follow-ups inside this workspace.",
  },
  viewer: {
    label: "Viewer",
    shortSummary: "Read-only access to explicitly shared items",
    details:
      "Starts with zero access and can only view specific modules or records explicitly shared by an Owner or Admin.",
  },
};

/**
 * Default V1 module-by-action matrix for each of the 5 predefined roles.
 * Custom roles are explicitly deferred to V2.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<
  WorkspaceRole,
  Record<WorkspaceModuleKey, readonly WorkspacePermissionAction[]>
> = {
  owner: {
    digital_cards: ["view", "create", "edit", "delete", "share"],
    contacts: ["view", "create", "edit", "delete", "export"],
    smart_notes: ["view", "create", "edit", "delete", "share"],
    ai_assistant: ["view", "use_ai", "manage_settings"],
    workspace_members: ["view", "invite", "remove", "assign_roles"],
    follow_ups: ["view", "create", "edit", "delete"],
    workspace_settings: ["view", "edit"],
  },
  admin: {
    digital_cards: ["view", "create", "edit", "delete", "share"],
    contacts: ["view", "create", "edit", "delete", "export"],
    smart_notes: ["view", "create", "edit", "delete", "share"],
    ai_assistant: ["view", "use_ai", "manage_settings"],
    workspace_members: ["view", "invite", "remove", "assign_roles"],
    follow_ups: ["view", "create", "edit", "delete"],
    workspace_settings: ["view", "edit"],
  },
  manager: {
    digital_cards: ["view", "create", "edit", "share"],
    contacts: ["view", "create", "edit", "delete", "export"],
    smart_notes: ["view", "create", "edit", "delete", "share"],
    ai_assistant: ["view", "use_ai"],
    workspace_members: ["view"],
    follow_ups: ["view", "create", "edit", "delete"],
    workspace_settings: [],
  },
  member: {
    digital_cards: ["view", "create", "edit", "share"],
    contacts: ["view", "create", "edit", "delete", "export"],
    smart_notes: ["view", "create", "edit", "delete"],
    ai_assistant: ["view", "use_ai"],
    workspace_members: [],
    follow_ups: ["view", "create", "edit", "delete"],
    workspace_settings: [],
  },
  viewer: {
    digital_cards: [],
    contacts: [],
    smart_notes: [],
    ai_assistant: [],
    workspace_members: [],
    follow_ups: [],
    workspace_settings: [],
  },
};

export function normalizeWorkspaceRole(raw: unknown): WorkspaceRole {
  const val = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (
    val === "owner" ||
    val === "admin" ||
    val === "manager" ||
    val === "member" ||
    val === "viewer"
  ) {
    return val;
  }
  return "member";
}

/**
 * Owner-exclusive capabilities that CANNOT be delegated or overridden for any other role.
 */
export function canTransferWorkspaceOwnership(
  role: WorkspaceRole,
  isPersonal: boolean
): boolean {
  return role === "owner" && !isPersonal;
}

export function canDeactivateOrReactivateWorkspace(
  role: WorkspaceRole,
  isPersonal: boolean
): boolean {
  return role === "owner" && !isPersonal;
}

export function canRequestOrRestoreWorkspaceDeletion(
  role: WorkspaceRole,
  isPersonal: boolean
): boolean {
  return role === "owner" && !isPersonal;
}

export function canReinviteRemovedMember(role: WorkspaceRole): boolean {
  return role === "owner";
}

export function canManageViewerShares(role: WorkspaceRole): boolean {
  return role === "owner" || role === "admin";
}

export function canAssignTargetRole(
  callerRole: WorkspaceRole,
  targetRole: Exclude<WorkspaceRole, "owner">
): boolean {
  if (callerRole === "owner") return true;
  if (callerRole === "admin") {
    return (
      targetRole === "admin" ||
      targetRole === "manager" ||
      targetRole === "member" ||
      targetRole === "viewer"
    );
  }
  return false;
}

/**
 * Evaluates whether a caller with the given workspace role, optional member-level
 * module permission overrides, and (for Viewers) explicit active shares is permitted
 * to perform `action` on `module`.
 */
export function hasModulePermission(options: {
  role: WorkspaceRole;
  isPersonal?: boolean;
  module: WorkspaceModuleKey;
  action: WorkspacePermissionAction;
  moduleOverrides?: WorkspaceModulePermissions | null;
  viewerShares?: WorkspaceViewerShareRecord[];
  recordId?: string | null;
}): boolean {
  const { role, isPersonal, module, action, moduleOverrides, viewerShares, recordId } =
    options;

  if (isPersonal || role === "owner") {
    return true;
  }

  // Non-owners/non-admins can NEVER manage workspace members, workspace settings, or AI settings
  if (
    ((module === "workspace_members" || module === "workspace_settings") ||
      (module === "ai_assistant" && action === "manage_settings")) &&
    role !== "admin"
  ) {
    if (module === "workspace_members" && action === "view" && role === "manager") {
      return true;
    }
    return false;
  }

  // Viewers can ONLY access explicitly shared items or modules
  if (role === "viewer") {
    const activeShares = (viewerShares ?? []).filter(
      (share) =>
        !share.revokedAt &&
        share.moduleKey === module &&
        (share.recordId === null || (recordId ? share.recordId === recordId : true))
    );
    return activeShares.some((share) => share.allowedActions.includes(action));
  }

  const overrideList = moduleOverrides?.[module];
  if (Array.isArray(overrideList)) {
    return overrideList.includes(action);
  }

  return DEFAULT_ROLE_PERMISSIONS[role][module].includes(action);
}

/**
 * Sanitizes incoming module permission overrides so lower roles can never escalate
 * into prohibited modules (`workspace_settings` / `workspace_members`).
 */
export function sanitizeModulePermissions(
  role: WorkspaceRole,
  raw: unknown
): WorkspaceModulePermissions {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  const out: WorkspaceModulePermissions = {};
  const input = raw as Record<string, unknown>;

  for (const mod of WORKSPACE_MODULES) {
    if (
      (mod.key === "workspace_members" || mod.key === "workspace_settings") &&
      role !== "owner" &&
      role !== "admin"
    ) {
      continue;
    }

    const candidate = input[mod.key];
    if (!Array.isArray(candidate)) continue;

    const allowedSet = new Set<string>(mod.actions);
    const cleaned = candidate.filter(
      (a): a is WorkspacePermissionAction =>
        typeof a === "string" &&
        allowedSet.has(a) &&
        !(
          mod.key === "ai_assistant" &&
          a === "manage_settings" &&
          role !== "owner" &&
          role !== "admin"
        )
    );
    out[mod.key] = Array.from(new Set(cleaned));
  }

  return out;
}
