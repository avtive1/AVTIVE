export type WorkspaceRole =
  | "owner"
  | "admin"
  | "manager"
  | "member"
  | "viewer";

export type WorkspaceType = "personal" | "business" | "team" | "freelance";

export type WorkspaceLifecycleStatus =
  | "active"
  | "deactivated"
  | "pending_deletion";

export type WorkspaceModuleKey =
  | "digital_cards"
  | "contacts"
  | "smart_notes"
  | "ai_assistant"
  | "workspace_members"
  | "follow_ups"
  | "workspace_settings";

export type WorkspacePermissionAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "share"
  | "export"
  | "invite"
  | "remove"
  | "assign_roles"
  | "use_ai"
  | "manage_settings";

export type WorkspaceModulePermissions = Partial<
  Record<WorkspaceModuleKey, WorkspacePermissionAction[]>
>;

export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  workspaceType?: WorkspaceType;
  description: string | null;
  iconUrl: string | null;
  isPersonal: boolean;
  status?: WorkspaceLifecycleStatus;
  deactivatedAt?: string | null;
  deletionRequestedAt?: string | null;
  scheduledPurgeAt?: string | null;
  archivedAt: string | null;
  allowMemberInviteSharing?: boolean;
  hasShareInviteLink?: boolean;
  role: WorkspaceRole;
  departmentName?: string | null;
  modulePermissions?: WorkspaceModulePermissions;
  contactEmail?: string | null;
  contactCountryCode?: string | null;
  contactPhone?: string | null;
  ownerUserId: string;
  createdAt: string;
};

export type WorkspaceMemberRecord = {
  id: string;
  userId: string;
  role: WorkspaceRole;
  departmentName?: string | null;
  modulePermissions?: WorkspaceModulePermissions;
  dataAccessSince?: string | null;
  joinedAt: string;
  name: string;
  title: string | null;
  avatarUrl: string | null;
};

export type WorkspaceViewerShareRecord = {
  id: string;
  workspaceId: string;
  viewerUserId: string;
  sharedByUserId: string;
  moduleKey: Exclude<
    WorkspaceModuleKey,
    "workspace_members" | "workspace_settings"
  >;
  recordId: string | null;
  allowedActions: WorkspacePermissionAction[];
  notifyOnRevoke: boolean;
  revokedAt: string | null;
  createdAt: string;
};

export type WorkspaceInvitationStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "revoked"
  | "expired";

export type WorkspaceJoinRequestStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "expired"
  | "revoked";

export type WorkspaceJoinRequestRecord = {
  id: string;
  workspaceId: string;
  userId: string;
  applicantName: string;
  applicantEmail: string | null;
  applicantAvatarUrl?: string | null;
  requestedRole: "member" | "viewer";
  status: WorkspaceJoinRequestStatus;
  message: string | null;
  reviewedAt: string | null;
  expiresAt: string;
  createdAt: string;
};

export type WorkspaceShareJoinPreview =
  | {
      status: "not_found";
    }
  | {
      status:
        | "unauthenticated"
        | "needs_profile"
        | "eligible"
        | "pending_request"
        | "rejected_request"
        | "already_member";
      workspaceName: string;
      workspaceDescription: string | null;
      workspaceIconUrl: string | null;
    };

export type WorkspaceInvitationRecord = {
  id: string;
  workspaceId: string;
  email: string;
  role: Exclude<WorkspaceRole, "owner">;
  departmentName?: string | null;
  grantPriorDataAccess?: boolean;
  status: WorkspaceInvitationStatus;
  expiresAt: string;
  respondedAt: string | null;
  createdAt: string;
};

export type WorkspaceInvitePreview =
  | {
      status: "pending";
      workspaceId: string;
      workspaceName: string;
      workspaceType?: WorkspaceType;
      workspaceDescription: string | null;
      workspaceIconUrl: string | null;
      role: Exclude<WorkspaceRole, "owner">;
      departmentName?: string | null;
      invitedEmail?: string | null;
      expiresAt: string;
      emailMatches: boolean;
    }
  | {
      status:
        | "not_found"
        | "unauthorized"
        | "rate_limited"
        | "expired"
        | "accepted"
        | "rejected"
        | "revoked";
      workspaceName?: string;
      role?: string;
    };

export type WorkspaceActionResult<T = undefined> =
  | { ok: true; data?: T; message: string }
  | { ok: false; formError: string; fieldErrors?: Record<string, string> };
