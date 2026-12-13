export type WorkspaceRole = "owner" | "admin" | "member";

export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  iconUrl: string | null;
  isPersonal: boolean;
  archivedAt: string | null;
  role: WorkspaceRole;
  ownerUserId: string;
  createdAt: string;
};

export type WorkspaceMemberRecord = {
  id: string;
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
  name: string;
  title: string | null;
  avatarUrl: string | null;
};

export type WorkspaceInvitationStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "revoked"
  | "expired";

export type WorkspaceInvitationRecord = {
  id: string;
  workspaceId: string;
  email: string;
  role: "admin" | "member";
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
      workspaceDescription: string | null;
      workspaceIconUrl: string | null;
      role: "admin" | "member";
      expiresAt: string;
      emailMatches: boolean;
    }
  | {
      status:
        | "not_found"
        | "unauthorized"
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
