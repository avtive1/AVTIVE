import type { StructuredMeetingNotes } from "@/lib/providers/ai";

export type MeetingNoteRecord = {
  id: string;
  connectionId: string | null;
  connectionName: string | null;
  title: string;
  meetingDate: string;
  rawInput: string;
  structuredNotes: StructuredMeetingNotes;
  providerUsed: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MeetingRecordingRecord = {
  id: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSeconds: number | null;
  consentConfirmedAt: string;
  status: string;
  retentionExpiresAt: string;
  transcript: string | null;
  createdAt: string;
};

export type ReminderRecord = {
  id: string;
  reminderType: "personal" | "pending_connection" | "ai_commitment";
  connectionId: string | null;
  sourceNoteId?: string | null;
  commitmentCategory?: string | null;
  assignedToUserId?: string | null;
  completedAt?: string | null;
  personName: string;
  title: string | null;
  remindAt: string;
  status: "scheduled" | "sent" | "cancelled" | "failed" | "completed";
  errorMessage: string | null;
  createdAt: string;
};

export type NotificationRecord = {
  id: string;
  type:
    | "lead_captured"
    | "connection_responded"
    | "personal_reminder"
    | "pending_connection_reminder"
    | "follow_up_status"
    | "workspace_invite"
    | "workspace_member_joined"
    | "workspace_role_changed"
    | "workspace_member_removed"
    | "workspace_ownership_transferred"
    | "workspace_deactivated"
    | "workspace_reactivated"
    | "workspace_deletion_requested"
    | "workspace_restored"
    | "workspace_viewer_share_updated"
    | "contact_info_updated"
    | "ai_commitment_reminder"
    | "recommendation_received"
    | "recommendation_status"
    | "verification_status"
    | "account_status"
    | "export_ready";
  title: string;
  body: string;
  connectionId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type LinkedPlatformId =
  | "google"
  | "linkedin"
  | "instagram"
  | "facebook"
  | "x";

export type LinkedAccountDisplay = {
  provider: LinkedPlatformId;
  label: string;
  description: string;
  connected: boolean;
  verifiedSource: "supabase_identity" | "oauth_link" | null;
  accountHandle: string | null;
  profileUrl: string;
  connectedAt: string | null;
  oauthConfigured: boolean;
  missingEnvVars: string[];
  canDisconnect: boolean;
};

export const LINKED_PLATFORM_CATALOG: {
  provider: LinkedPlatformId;
  label: string;
  description: string;
  defaultUrl: string;
  requiredEnvVars: string[];
}[] = [
  {
    provider: "google",
    label: "Google",
    description: "Verified Google account via Supabase Auth OAuth.",
    defaultUrl: "https://myaccount.google.com/",
    requiredEnvVars: ["NEXT_PUBLIC_AUTH_GOOGLE_ENABLED"],
  },
  {
    provider: "linkedin",
    label: "LinkedIn",
    description: "Connect your LinkedIn account using OAuth 2.0.",
    defaultUrl: "https://www.linkedin.com/",
    requiredEnvVars: [
      "LINKEDIN_CLIENT_ID",
      "LINKEDIN_CLIENT_SECRET",
      "OAUTH_TOKEN_ENCRYPTION_KEY",
      "SUPABASE_SECRET_KEY",
    ],
  },
  {
    provider: "instagram",
    label: "Instagram",
    description: "Connect your Instagram professional account via Meta OAuth.",
    defaultUrl: "https://www.instagram.com/",
    requiredEnvVars: [
      "META_APP_ID",
      "META_APP_SECRET",
      "OAUTH_TOKEN_ENCRYPTION_KEY",
      "SUPABASE_SECRET_KEY",
    ],
  },
  {
    provider: "facebook",
    label: "Facebook",
    description: "Connect your Facebook account via Meta OAuth.",
    defaultUrl: "https://www.facebook.com/",
    requiredEnvVars: [
      "META_APP_ID",
      "META_APP_SECRET",
      "OAUTH_TOKEN_ENCRYPTION_KEY",
      "SUPABASE_SECRET_KEY",
    ],
  },
  {
    provider: "x",
    label: "X (Twitter)",
    description: "Connect your X account via OAuth 2.0.",
    defaultUrl: "https://x.com/",
    requiredEnvVars: [
      "X_CLIENT_ID",
      "X_CLIENT_SECRET",
      "OAUTH_TOKEN_ENCRYPTION_KEY",
      "SUPABASE_SECRET_KEY",
    ],
  },
];
