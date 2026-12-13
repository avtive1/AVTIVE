"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPublicSupabaseConfigured } from "@/lib/env";
import {
  isEmailProviderConfigured,
  sendTransactionalEmail,
} from "@/lib/providers/email";
import { resolveRequestSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import {
  canDeleteWorkspace,
  canEditWorkspace,
  canManageWorkspaceMembers,
  createWorkspaceSchema,
  deriveUniqueWorkspaceSlug,
  inviteMemberSchema,
  sanitizeWorkspaceSlug,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
  WORKSPACE_SLUG_PATTERN,
  type CreateWorkspaceInput,
  type InviteMemberInput,
  type UpdateMemberRoleInput,
  type UpdateWorkspaceInput,
} from "./workspaces.schemas";
import {
  hashWorkspaceInviteToken,
  PERSONAL_FALLBACK_WORKSPACE_ID,
} from "./workspaces.queries";
import type { WorkspaceActionResult, WorkspaceRole } from "./workspaces.types";

const INVITE_TTL_DAYS = 7;

function missingWorkspacesTableNotice(
  error: { code?: string; message?: string } | null | undefined
): string | null {
  if (!error) return null;
  const msg = (error.message ?? "").toLowerCase();
  if (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.code === "42703" ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  ) {
    return "Workspace tables have not been applied to Supabase yet. Apply supabase/migrations/20261212150000_individual_workspaces_and_otter.sql to enable multi-workspace management.";
  }
  return null;
}

function revalidateWorkspaceViews() {
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/profile");
  revalidatePath("/profile/contact");
  revalidatePath("/profile/social-links");
  revalidatePath("/profile/expertise");
  revalidatePath("/settings");
  revalidatePath("/sharing/qr-code");
  revalidatePath("/leads/follow-up");
  revalidatePath("/workspaces");
}

async function getCallerMembershipRole(
  workspaceId: string,
  userId: string
): Promise<WorkspaceRole | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!data?.role) return null;
  if (data.role === "owner" || data.role === "admin" || data.role === "member") {
    return data.role;
  }
  return null;
}

/**
 * Persists the user's active workspace selection into `user_settings.active_workspace_id`
 * after verifying server-side membership.
 */
export async function switchActiveWorkspaceAction(
  workspaceId: string
): Promise<WorkspaceActionResult<{ workspaceId: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  if (workspaceId === PERSONAL_FALLBACK_WORKSPACE_ID) {
    return {
      ok: true,
      data: { workspaceId },
      message: "Switched to personal workspace.",
    };
  }

  if (!z.string().uuid().safeParse(workspaceId).success) {
    return { ok: false, formError: "Invalid workspace identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const role = await getCallerMembershipRole(workspaceId, user.id);
  if (!role) {
    return {
      ok: false,
      formError: "You do not have permission to access this workspace.",
    };
  }

  const { error } = await supabase.from("user_settings").upsert(
    {
      user_id: user.id,
      active_workspace_id: workspaceId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return {
      ok: false,
      formError: missingWorkspacesTableNotice(error) ?? error.message,
    };
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { workspaceId },
    message: "Active workspace updated.",
  };
}

/**
 * Creates a new isolated individual workspace with owner membership and a clean
 * workspace-specific digital card (never copying private data across workspaces).
 */
export async function createWorkspaceAction(
  input: CreateWorkspaceInput
): Promise<WorkspaceActionResult<{ workspaceId: string; slug: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = createWorkspaceSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      fieldErrors,
      formError:
        parsed.error.issues[0]?.message ?? "Please review your workspace details.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const data = parsed.data;
  const rawSlug = (data.slug ?? "").trim();
  const slug = rawSlug
    ? sanitizeWorkspaceSlug(rawSlug)
    : deriveUniqueWorkspaceSlug(
        data.name,
        randomBytes(3).toString("hex")
      );

  if (slug.length < 3 || !WORKSPACE_SLUG_PATTERN.test(slug)) {
    return {
      ok: false,
      fieldErrors: {
        slug: "Workspace identifier must be 3–60 lowercase letters, numbers, or hyphens.",
      },
      formError:
        "Workspace identifier must be 3–60 lowercase letters, numbers, or hyphens.",
    };
  }

  const now = new Date().toISOString();
  const { data: created, error: createError } = await supabase
    .from("workspaces")
    .insert({
      owner_user_id: user.id,
      name: data.name,
      slug,
      description: data.description || null,
      icon_url: data.iconUrl || null,
      is_personal: false,
      created_at: now,
      updated_at: now,
    })
    .select("id, slug")
    .single();

  if (createError || !created) {
    if (createError?.code === "23505") {
      return {
        ok: false,
        fieldErrors: {
          slug: "That workspace identifier is already taken. Choose another.",
        },
        formError: "That workspace identifier is already taken. Choose another.",
      };
    }
    return {
      ok: false,
      formError:
        missingWorkspacesTableNotice(createError) ??
        createError?.message ??
        "Could not create workspace.",
    };
  }

  const { error: memberError } = await supabase.from("workspace_members").insert({
    workspace_id: created.id,
    user_id: user.id,
    role: "owner",
  });

  if (memberError) {
    await supabase.from("workspaces").delete().eq("id", created.id);
    return {
      ok: false,
      formError: memberError.message || "Could not initialize workspace membership.",
    };
  }

  // Create isolated workspace digital card scoped exclusively to this workspace
  await supabase.from("workspace_cards").insert({
    workspace_id: created.id,
    username_slug: created.slug,
    is_public: true,
    name: data.name,
    title: "",
    avatar_url: data.iconUrl || null,
    vcard_theme: "basic-classic",
    created_at: now,
    updated_at: now,
  });

  if (data.switchImmediately) {
    await supabase.from("user_settings").upsert(
      {
        user_id: user.id,
        active_workspace_id: created.id,
        updated_at: now,
      },
      { onConflict: "user_id" }
    );
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { workspaceId: created.id, slug: created.slug },
    message: `Workspace "${data.name}" created.`,
  };
}

/**
 * Updates workspace name, description, and icon (owner/admin only).
 */
export async function updateWorkspaceAction(
  input: UpdateWorkspaceInput
): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = updateWorkspaceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      formError:
        parsed.error.issues[0]?.message ?? "Please review workspace details.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const role = await getCallerMembershipRole(parsed.data.workspaceId, user.id);
  if (!role || !canEditWorkspace(role)) {
    return {
      ok: false,
      formError: "Only workspace owners and admins can edit workspace details.",
    };
  }

  const { error } = await supabase
    .from("workspaces")
    .update({
      name: parsed.data.name,
      description: parsed.data.description || null,
      icon_url: parsed.data.iconUrl || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.workspaceId);

  if (error) {
    return {
      ok: false,
      formError: missingWorkspacesTableNotice(error) ?? error.message,
    };
  }

  revalidateWorkspaceViews();
  return { ok: true, message: "Workspace details updated." };
}

/**
 * Archives or permanently deletes a non-personal workspace (owner only).
 */
export async function removeWorkspaceAction(input: {
  workspaceId: string;
  mode: "archive" | "delete";
}): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  if (!z.string().uuid().safeParse(input.workspaceId).success) {
    return { ok: false, formError: "Invalid workspace identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const [{ data: ws }, role] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id, owner_user_id, is_personal")
      .eq("id", input.workspaceId)
      .maybeSingle(),
    getCallerMembershipRole(input.workspaceId, user.id),
  ]);

  if (!ws || !role || !canDeleteWorkspace(role, ws.is_personal)) {
    return {
      ok: false,
      formError: ws?.is_personal
        ? "Your default personal workspace cannot be archived or deleted."
        : "Only the workspace owner can archive or delete this workspace.",
    };
  }

  if (input.mode === "archive") {
    const { error } = await supabase
      .from("workspaces")
      .update({
        archived_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", ws.id)
      .eq("owner_user_id", user.id);

    if (error) {
      return { ok: false, formError: error.message };
    }
  } else {
    const { error } = await supabase
      .from("workspaces")
      .delete()
      .eq("id", ws.id)
      .eq("owner_user_id", user.id);

    if (error) {
      return { ok: false, formError: error.message };
    }
  }

  // Switch active workspace back to the user's personal workspace if needed
  const { data: personalWs } = await supabase
    .from("workspaces")
    .select("id")
    .eq("owner_user_id", user.id)
    .eq("is_personal", true)
    .maybeSingle();

  await supabase
    .from("user_settings")
    .update({
      active_workspace_id: personalWs?.id ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .eq("active_workspace_id", ws.id);

  revalidateWorkspaceViews();
  return {
    ok: true,
    message:
      input.mode === "archive" ? "Workspace archived." : "Workspace deleted.",
  };
}

/**
 * Creates a cryptographically signed invitation (SHA-256 hash stored in DB) and
 * optionally dispatches an invite email when Resend is configured.
 */
export async function inviteWorkspaceMemberAction(
  input: InviteMemberInput
): Promise<
  WorkspaceActionResult<{
    invitationId: string;
    inviteUrl: string;
    emailSent: boolean;
  }>
> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = inviteMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      formError:
        parsed.error.issues[0]?.message ?? "Please review invitation details.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  if (user.email && user.email.toLowerCase() === normalizedEmail) {
    return {
      ok: false,
      formError: "You are already a member of this workspace.",
    };
  }

  const role = await getCallerMembershipRole(parsed.data.workspaceId, user.id);
  if (!role || !canManageWorkspaceMembers(role)) {
    return {
      ok: false,
      formError: "Only workspace owners and admins can invite collaborators.",
    };
  }

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("id, name, archived_at")
    .eq("id", parsed.data.workspaceId)
    .maybeSingle();

  if (!workspace || workspace.archived_at) {
    return { ok: false, formError: "Workspace not found or archived." };
  }

  const rawToken = randomBytes(24).toString("base64url");
  const tokenHash = hashWorkspaceInviteToken(rawToken);
  const expiresAt = new Date(
    Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: inserted, error } = await supabase
    .from("workspace_invitations")
    .insert({
      workspace_id: workspace.id,
      email: normalizedEmail,
      role: parsed.data.role,
      token_hash: tokenHash,
      invited_by: user.id,
      status: "pending",
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    if (error?.code === "23505") {
      return {
        ok: false,
        formError:
          "A pending invitation already exists for that email address in this workspace.",
      };
    }
    return {
      ok: false,
      formError:
        missingWorkspacesTableNotice(error) ??
        error?.message ??
        "Unable to create workspace invitation.",
    };
  }

  const siteUrl = await resolveRequestSiteUrl();
  const inviteUrl = `${siteUrl}/workspaces/invite/${encodeURIComponent(rawToken)}`;

  let emailSent = false;
  if (isEmailProviderConfigured()) {
    const inviterName =
      (typeof user.user_metadata?.full_name === "string" &&
        user.user_metadata.full_name.trim()) ||
      user.email ||
      "An Avtive user";
    const sendRes = await sendTransactionalEmail({
      to: [normalizedEmail],
      subject: `${inviterName} invited you to the "${workspace.name}" workspace on Avtive`,
      text: [
        `${inviterName} invited you to join the "${workspace.name}" workspace on Avtive as a ${parsed.data.role}.`,
        "",
        `Sign in with ${normalizedEmail} and open this invitation link to accept or decline:`,
        inviteUrl,
        "",
        `This invitation expires in ${INVITE_TTL_DAYS} days.`,
      ].join("\n"),
    }).catch(() => ({ ok: false as const }));
    emailSent = sendRes.ok;
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: {
      invitationId: inserted.id,
      inviteUrl,
      emailSent,
    },
    message: emailSent
      ? `Invitation emailed to ${normalizedEmail}. You can also copy the secure link below.`
      : `Invitation created for ${normalizedEmail}. Share the secure invitation link below (requires signing in with ${normalizedEmail}).`,
  };
}

/**
 * Revokes a pending workspace invitation (owner/admin only).
 */
export async function revokeWorkspaceInvitationAction(
  workspaceId: string,
  invitationId: string
): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }
  if (
    !z.string().uuid().safeParse(workspaceId).success ||
    !z.string().uuid().safeParse(invitationId).success
  ) {
    return { ok: false, formError: "Invalid invitation identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const role = await getCallerMembershipRole(workspaceId, user.id);
  if (!role || !canManageWorkspaceMembers(role)) {
    return {
      ok: false,
      formError: "Only workspace owners and admins can revoke invitations.",
    };
  }

  const { error } = await supabase
    .from("workspace_invitations")
    .update({ status: "revoked", updated_at: new Date().toISOString() })
    .eq("id", invitationId)
    .eq("workspace_id", workspaceId)
    .eq("status", "pending");

  if (error) {
    return { ok: false, formError: error.message };
  }

  revalidateWorkspaceViews();
  return { ok: true, message: "Invitation revoked." };
}

/**
 * Updates a non-owner collaborator's permission role (`admin` or `member`).
 */
export async function updateWorkspaceMemberRoleAction(
  input: UpdateMemberRoleInput
): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = updateMemberRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, formError: "Invalid member role update request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const callerRole = await getCallerMembershipRole(
    parsed.data.workspaceId,
    user.id
  );
  if (!callerRole || !canManageWorkspaceMembers(callerRole)) {
    return {
      ok: false,
      formError: "Only workspace owners and admins can update member roles.",
    };
  }

  const { error } = await supabase
    .from("workspace_members")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.memberId)
    .eq("workspace_id", parsed.data.workspaceId)
    .neq("role", "owner");

  if (error) {
    return { ok: false, formError: error.message };
  }

  revalidateWorkspaceViews();
  return { ok: true, message: "Collaborator role updated." };
}

/**
 * Removes a collaborator from a workspace (owner/admin only, or member leaving).
 */
export async function removeWorkspaceMemberAction(
  workspaceId: string,
  memberId: string
): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }
  if (
    !z.string().uuid().safeParse(workspaceId).success ||
    !z.string().uuid().safeParse(memberId).success
  ) {
    return { ok: false, formError: "Invalid member identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const callerRole = await getCallerMembershipRole(workspaceId, user.id);
  if (!callerRole) {
    return { ok: false, formError: "Access denied." };
  }

  const { data: target } = await supabase
    .from("workspace_members")
    .select("id, user_id, role")
    .eq("id", memberId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (!target) {
    return { ok: false, formError: "Member not found." };
  }
  if (target.role === "owner") {
    return {
      ok: false,
      formError: "The workspace owner cannot be removed.",
    };
  }

  const isSelfLeave = target.user_id === user.id;
  if (!isSelfLeave && !canManageWorkspaceMembers(callerRole)) {
    return {
      ok: false,
      formError: "You do not have permission to remove workspace members.",
    };
  }

  const { error } = await supabase
    .from("workspace_members")
    .delete()
    .eq("id", memberId)
    .eq("workspace_id", workspaceId);

  if (error) {
    return { ok: false, formError: error.message };
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    message: isSelfLeave
      ? "You left the workspace."
      : "Collaborator removed from workspace.",
  };
}

/**
 * Accepts or rejects a workspace invitation after server-side token hash & verified email check.
 */
export async function respondToWorkspaceInviteAction(input: {
  token: string;
  decision: "accepted" | "rejected";
}): Promise<
  WorkspaceActionResult<{ workspaceId?: string; workspaceName?: string }>
> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const cleanToken = input.token.trim();
  if (cleanToken.length < 16) {
    return { ok: false, formError: "Invalid invitation token." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Please sign in to respond to this invitation." };
  }

  const tokenHash = hashWorkspaceInviteToken(cleanToken);
  const { data, error } = await supabase.rpc("respond_to_workspace_invitation", {
    p_token_hash: tokenHash,
    p_decision: input.decision,
  });

  if (error) {
    return {
      ok: false,
      formError: missingWorkspacesTableNotice(error) ?? error.message,
    };
  }

  const rec =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  const status = String(rec.status ?? "not_found");

  if (status === "email_mismatch") {
    return {
      ok: false,
      formError:
        "This invitation was sent to a different email address. Sign in with the invited account to respond.",
    };
  }
  if (status === "expired") {
    return {
      ok: false,
      formError: "This workspace invitation has expired.",
    };
  }
  if (status !== "accepted" && status !== "rejected") {
    return {
      ok: false,
      formError: `This invitation is no longer pending (status: ${status}).`,
    };
  }

  const workspaceId =
    typeof rec.workspace_id === "string" ? rec.workspace_id : undefined;
  const workspaceName =
    typeof rec.workspace_name === "string" ? rec.workspace_name : undefined;

  if (status === "accepted" && workspaceId) {
    await supabase.from("user_settings").upsert(
      {
        user_id: user.id,
        active_workspace_id: workspaceId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { workspaceId, workspaceName },
    message:
      status === "accepted"
        ? `Joined "${workspaceName ?? "workspace"}".`
        : "Invitation declined.",
  };
}
