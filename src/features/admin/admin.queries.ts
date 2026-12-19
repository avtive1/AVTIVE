import { requirePlatformAdmin } from "@/features/auth/auth.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export type AdminUserSummary = {
  id: string;
  name: string;
  usernameSlug: string;
  isPublic: boolean;
  email: string;
  isSuspended: boolean;
  suspensionReason: string | null;
  isVerified: boolean;
  createdAt: string;
};

export type AdminVerificationItem = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  method: string;
  hasFront: boolean;
  hasBack: boolean;
  hasSelfie: boolean;
  hasAddressProof: boolean;
  linkedinUrl: string | null;
  submissionNotes: string | null;
  status: string;
  reviewerNotes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
};

export type AdminProfileReportItem = {
  id: string;
  reportedSlug: string;
  reportedUserId: string | null;
  reportedWorkspaceId: string | null;
  reporterEmail: string | null;
  reason: string;
  details: string | null;
  status: string;
  moderationAction: string | null;
  moderatorNotes: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export type AdminGovernanceActionItem = {
  id: string;
  adminUserId: string;
  actionType: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
};

export async function getPlatformAdminBundle(): Promise<{
  profile: UserProfileBundle;
  adminRole: string;
  users: AdminUserSummary[];
  verifications: AdminVerificationItem[];
  reports: AdminProfileReportItem[];
  adminActions: AdminGovernanceActionItem[];
  adminConfigured: boolean;
}> {
  const { adminRole } = await requirePlatformAdmin();
  const profile = await getFullUserProfile();

  if (!isServerSupabaseAdminConfigured()) {
    return {
      profile,
      adminRole,
      users: [],
      verifications: [],
      reports: [],
      adminActions: [],
      adminConfigured: false,
    };
  }

  const admin = createAdminClient();
  const [
    profilesRes,
    contactsRes,
    suspensionsRes,
    verificationsRes,
    reportsRes,
    actionsRes,
  ] = await Promise.all([
    admin
      .from("profiles")
      .select("id, name, username_slug, is_public, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    admin.from("contact_information").select("user_id, email").limit(200),
    admin
      .from("account_suspensions")
      .select("user_id, reason, status")
      .eq("status", "active"),
    admin
      .from("identity_verifications")
      .select(
        "id, user_id, method, document_front_path, document_back_path, selfie_path, address_proof_path, linkedin_url, submission_notes, status, reviewer_notes, submitted_at, reviewed_at"
      )
      .order("submitted_at", { ascending: false })
      .limit(100),
    admin
      .from("profile_reports")
      .select(
        "id, reported_slug, reported_user_id, reported_workspace_id, reporter_email, reason, details, status, moderation_action, moderator_notes, created_at, reviewed_at"
      )
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("platform_admin_actions")
      .select("id, admin_user_id, action_type, target_type, target_id, details, created_at")
      .order("created_at", { ascending: false })
      .limit(80),
  ]);

  const emailByUser = new Map<string, string>();
  for (const row of contactsRes.data ?? []) {
    if (row.email) emailByUser.set(row.user_id, row.email);
  }

  const nameByUser = new Map<string, string>();
  for (const row of profilesRes.data ?? []) {
    nameByUser.set(row.id, row.name || "Unnamed User");
  }

  const suspensionByUser = new Map<string, string>();
  for (const row of suspensionsRes.data ?? []) {
    suspensionByUser.set(row.user_id, row.reason);
  }

  const verifiedUsers = new Set<string>();
  for (const row of verificationsRes.data ?? []) {
    if (row.status === "approved") verifiedUsers.add(row.user_id);
  }

  const users: AdminUserSummary[] = (profilesRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name || "Unnamed User",
    usernameSlug: row.username_slug ?? "",
    isPublic: Boolean(row.is_public),
    email: emailByUser.get(row.id) ?? "",
    isSuspended: suspensionByUser.has(row.id),
    suspensionReason: suspensionByUser.get(row.id) ?? null,
    isVerified: verifiedUsers.has(row.id),
    createdAt: row.created_at,
  }));

  const verifications: AdminVerificationItem[] = (
    verificationsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    userId: row.user_id,
    userName: nameByUser.get(row.user_id) ?? "User",
    userEmail: emailByUser.get(row.user_id) ?? "",
    method: row.method,
    hasFront: Boolean(row.document_front_path),
    hasBack: Boolean(row.document_back_path),
    hasSelfie: Boolean(row.selfie_path),
    hasAddressProof: Boolean(row.address_proof_path),
    linkedinUrl: row.linkedin_url,
    submissionNotes: row.submission_notes,
    status: row.status,
    reviewerNotes: row.reviewer_notes,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
  }));

  const reports: AdminProfileReportItem[] = (reportsRes.data ?? []).map(
    (row) => ({
      id: row.id,
      reportedSlug: row.reported_slug,
      reportedUserId: row.reported_user_id,
      reportedWorkspaceId: row.reported_workspace_id,
      reporterEmail: row.reporter_email,
      reason: row.reason,
      details: row.details,
      status: row.status,
      moderationAction: row.moderation_action,
      moderatorNotes: row.moderator_notes,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    })
  );

  const adminActions: AdminGovernanceActionItem[] = (actionsRes.data ?? []).map(
    (row) => ({
      id: row.id,
      adminUserId: row.admin_user_id,
      actionType: row.action_type,
      targetType: row.target_type,
      targetId: row.target_id,
      details:
        row.details && typeof row.details === "object" && !Array.isArray(row.details)
          ? (row.details as Record<string, unknown>)
          : {},
      createdAt: row.created_at,
    })
  );

  return {
    profile,
    adminRole,
    users,
    verifications,
    reports,
    adminActions,
    adminConfigured: true,
  };
}
