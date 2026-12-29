"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buildAvtiveEmailLogoHtml } from "@/features/notifications/connection-emails";
import {
  dispatchUserNotification,
  dispatchWorkspaceMembersNotification,
} from "@/features/notifications/notifications.server";
import {
  isPublicSupabaseConfigured,
  isServerSupabaseAdminConfigured,
} from "@/lib/env";
import {
  isEmailProviderConfigured,
  sendTransactionalEmail,
} from "@/lib/providers/email";
import { resolveRequestSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { validateEmailDeliverability } from "@/lib/validation/email-domain";
import { validateAndNormalizePhone } from "@/lib/validation/phone";
import type { Json } from "@/types/database.types";
import {
  canDeactivateOrReactivateWorkspace,
  canManageViewerShares,
  canReinviteRemovedMember,
  canRequestOrRestoreWorkspaceDeletion,
  canTransferWorkspaceOwnership,
  MAX_WORKSPACES_PER_USER,
  normalizeWorkspaceRole,
  sanitizeModulePermissions,
} from "./permissions";
import {
  hashWorkspaceInviteToken,
  PERSONAL_FALLBACK_WORKSPACE_ID,
} from "./workspaces.queries";
import {
  canDeleteWorkspace,
  canEditWorkspace,
  canManageWorkspaceMembers,
  createWorkspaceSchema,
  deriveUniqueWorkspaceSlug,
  inviteMemberSchema,
  sanitizeWorkspaceSlug,
  transferOwnershipSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
  viewerShareSchema,
  WORKSPACE_SLUG_PATTERN,
  workspaceLifecycleSchema,
  type CreateWorkspaceInput,
  type InviteMemberInput,
  type TransferOwnershipInput,
  type UpdateMemberRoleInput,
  type UpdateWorkspaceInput,
  type ViewerShareInput,
  type WorkspaceLifecycleInput,
} from "./workspaces.schemas";
import type { WorkspaceActionResult, WorkspaceRole } from "./workspaces.types";

const INVITE_TTL_DAYS = 7;

function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildWorkspaceInviteEmailHtml(params: {
  inviterName: string;
  workspaceName: string;
  role: string;
  inviteeEmail: string;
  inviteUrl: string;
  isReminder?: boolean;
}): string {
  const safeInviter = escapeEmailHtml(params.inviterName);
  const safeWorkspace = escapeEmailHtml(params.workspaceName);
  const safeRole = escapeEmailHtml(params.role);
  const safeEmail = escapeEmailHtml(params.inviteeEmail);
  const safeUrl = escapeEmailHtml(params.inviteUrl);
  const heading = params.isReminder
    ? `Reminder: Join ${safeWorkspace} on Avtive`
    : `You're invited to join ${safeWorkspace}`;

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#F9FAFB;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;padding:32px;">
            <tr>
              <td style="padding-bottom:20px;">${buildAvtiveEmailLogoHtml()}</td>
            </tr>
            <tr>
              <td style="font-size:20px;font-weight:700;color:#111827;padding-bottom:12px;">${heading}</td>
            </tr>
            <tr>
              <td style="font-size:14px;line-height:1.6;color:#374151;padding-bottom:20px;">
                <strong>${safeInviter}</strong> invited you to join the <strong>${safeWorkspace}</strong> workspace on Avtive as <strong style="text-transform:capitalize;">${safeRole}</strong>.
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:24px;">
                <a href="${safeUrl}" style="display:inline-block;background-color:#335CFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:10px;">
                  View Invitation
                </a>
              </td>
            </tr>
            <tr>
              <td style="font-size:12px;line-height:1.6;color:#6B7280;border-top:1px solid #F3F4F6;padding-top:16px;">
                Sign in or create an Avtive account using <strong>${safeEmail}</strong>. If the button does not work, copy and paste this link into your browser:<br />
                <a href="${safeUrl}" style="color:#335CFF;word-break:break-all;">${safeUrl}</a><br /><br />
                This invitation expires in ${INVITE_TTL_DAYS} days.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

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
    return "Workspace tables require the latest V1 Supabase migrations to be applied.";
  }
  return null;
}

function revalidateWorkspaceViews() {
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/nfc");
  revalidatePath("/dashboard/notes");
  revalidatePath("/dashboard/reminders");
  revalidatePath("/dashboard/assistant");
  revalidatePath("/contacts");
  revalidatePath("/profile");
  revalidatePath("/profile/contact");
  revalidatePath("/profile/social-links");
  revalidatePath("/profile/expertise");
  revalidatePath("/settings");
  revalidatePath("/sharing/qr-code");
  revalidatePath("/sharing/badge");
  revalidatePath("/sharing/virtual-background");
  revalidatePath("/sharing/email-signature");
  revalidatePath("/leads/follow-up");
  revalidatePath("/leads/capture");
  revalidatePath("/leads/follow-up-email");
  revalidatePath("/recommendations");
  revalidatePath("/exports");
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
  return normalizeWorkspaceRole(data.role);
}

/**
 * Persists the user's active workspace selection into `user_settings.active_workspace_id`
 * after verifying active membership and active workspace status.
 */
export async function switchActiveWorkspaceAction(
  workspaceId: string
): Promise<WorkspaceActionResult<{ workspaceId: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  let resolvedWorkspaceId = workspaceId;

  // Resolve synthetic fallback ID into the real persisted Personal Workspace UUID
  if (workspaceId === PERSONAL_FALLBACK_WORKSPACE_ID) {
    try {
      const bootRes = await supabase.rpc("ensure_personal_workspace", {
        p_default_name:
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name
            : null,
      });
      const rec =
        bootRes.data && typeof bootRes.data === "object" && !Array.isArray(bootRes.data)
          ? (bootRes.data as Record<string, unknown>)
          : null;
      if (rec?.ok === true && typeof rec.workspace_id === "string") {
        resolvedWorkspaceId = rec.workspace_id;
      } else {
        await supabase.from("user_settings").upsert(
          {
            user_id: user.id,
            active_workspace_id: null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        );
        revalidateWorkspaceViews();
        return {
          ok: true,
          data: { workspaceId },
          message: "Switched to personal workspace.",
        };
      }
    } catch {
      await supabase.from("user_settings").upsert(
        {
          user_id: user.id,
          active_workspace_id: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
      revalidateWorkspaceViews();
      return {
        ok: true,
        data: { workspaceId },
        message: "Switched to personal workspace.",
      };
    }
  }

  if (!z.string().uuid().safeParse(resolvedWorkspaceId).success) {
    return { ok: false, formError: "Invalid workspace identifier." };
  }

  let [role, wsRes] = await Promise.all([
    getCallerMembershipRole(resolvedWorkspaceId, user.id),
    supabase
      .from("workspaces")
      .select("id, owner_user_id, is_personal, status, archived_at")
      .eq("id", resolvedWorkspaceId)
      .maybeSingle(),
  ]);

  // Self-heal strictly for the authenticated user's own Personal Workspace if membership was missing
  if (
    !role &&
    wsRes.data?.is_personal === true &&
    wsRes.data.owner_user_id === user.id
  ) {
    try {
      await supabase.rpc("ensure_personal_workspace", { p_default_name: null });
      [role, wsRes] = await Promise.all([
        getCallerMembershipRole(resolvedWorkspaceId, user.id),
        supabase
          .from("workspaces")
          .select("id, owner_user_id, is_personal, status, archived_at")
          .eq("id", resolvedWorkspaceId)
          .maybeSingle(),
      ]);
    } catch {
      // Keep strict failure below if repair failed
    }
  }

  if (!role) {
    return {
      ok: false,
      formError: "You do not have permission to access this workspace.",
    };
  }

  if (
    wsRes.data &&
    (wsRes.data.archived_at ||
      (wsRes.data.status && wsRes.data.status !== "active"))
  ) {
    return {
      ok: false,
      formError:
        "This workspace is deactivated or pending deletion. The Owner must reactivate or restore it first.",
    };
  }

  const { error } = await supabase.from("user_settings").upsert(
    {
      user_id: user.id,
      active_workspace_id: resolvedWorkspaceId,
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
 * Atomically creates a new workspace (`business`, `team`, or `freelance`) enforcing
 * the V1 3-workspace limit per user via DB advisory lock RPC `create_workspace_enforced`.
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
    : deriveUniqueWorkspaceSlug(data.name, randomBytes(3).toString("hex"));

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

  const { data: rpcData, error: rpcErr } = await supabase.rpc(
    "create_workspace_enforced",
    {
      p_name: data.name,
      p_slug: slug,
      p_workspace_type: data.workspaceType ?? "business",
      p_description: data.description || null,
      p_icon_url: data.iconUrl || null,
    }
  );

  if (rpcErr) {
    // Fail closed when the atomic 3-workspace-limit RPC is unavailable —
    // never fall back to a race-prone non-atomic count-then-insert sequence.
    if (
      rpcErr.code === "PGRST202" ||
      rpcErr.message?.includes("create_workspace_enforced")
    ) {
      return {
        ok: false,
        formError:
          "We couldn't create this workspace because the workspace service is not ready. Please contact support.",
      };
    }

    return {
      ok: false,
      formError:
        missingWorkspacesTableNotice(rpcErr) ??
        "We couldn't create this workspace right now. Please try again.",
    };
  }

  const rec = (rpcData ?? {}) as Record<string, unknown>;
  const status = String(rec.status ?? "error");

  if (status === "limit_reached") {
    return {
      ok: false,
      formError: `Workspace limit reached: each user may own up to ${MAX_WORKSPACES_PER_USER} workspaces (including your personal workspace).`,
    };
  }
  if (status === "slug_taken") {
    return {
      ok: false,
      fieldErrors: {
        slug: "That workspace identifier is already taken. Choose another.",
      },
      formError: "That workspace identifier is already taken. Choose another.",
    };
  }
  if (status !== "created" || typeof rec.workspace_id !== "string") {
    return {
      ok: false,
      formError: "Unable to create workspace. Please verify your details.",
    };
  }

  // Save optional team contact info (email / phone) on workspace_cards
  const hasContactInput =
    (data.contactEmail !== undefined && data.contactEmail !== null) ||
    (data.contactPhone !== undefined && data.contactPhone !== null);
  if (hasContactInput) {
    const cleanEmail = (data.contactEmail ?? "").trim() || null;
    const rawPhone = (data.contactPhone ?? "").trim();
    const normalizedPhone = rawPhone
      ? validateAndNormalizePhone({
          countryCode: data.contactCountryCode,
          phone: rawPhone,
        })
      : null;
    const cleanCountryCode =
      normalizedPhone && normalizedPhone.valid && !normalizedPhone.empty
        ? normalizedPhone.countryCode
        : rawPhone
          ? (data.contactCountryCode ?? "").trim() || "+1"
          : null;
    const cleanPhone =
      normalizedPhone && normalizedPhone.valid && !normalizedPhone.empty
        ? normalizedPhone.nationalNumber
        : rawPhone || null;

    await supabase.from("workspace_cards").upsert(
      {
        workspace_id: rec.workspace_id,
        contact_email: cleanEmail,
        contact_country_code: cleanCountryCode,
        contact_phone: cleanPhone,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id" }
    );
  }

  if (data.switchImmediately) {
    await supabase.from("user_settings").upsert(
      {
        user_id: user.id,
        active_workspace_id: rec.workspace_id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { workspaceId: rec.workspace_id, slug: String(rec.slug ?? slug) },
    message: `Workspace "${data.name}" created.`,
  };
}

/**
 * Updates workspace name, type, description, and icon (owner/admin only).
 */
export async function updateWorkspaceAction(
  input: UpdateWorkspaceInput
): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = updateWorkspaceSchema.safeParse(input);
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

  const updatePayload: {
    name: string;
    description: string | null;
    icon_url: string | null;
    updated_at: string;
    workspace_type?: string;
  } = {
    name: parsed.data.name,
    description: parsed.data.description || null,
    icon_url: parsed.data.iconUrl || null,
    updated_at: new Date().toISOString(),
  };
  if (parsed.data.workspaceType) {
    updatePayload.workspace_type = parsed.data.workspaceType;
  }

  const { error } = await supabase
    .from("workspaces")
    .update(updatePayload)
    .eq("id", parsed.data.workspaceId);

  if (error) {
    return {
      ok: false,
      formError: missingWorkspacesTableNotice(error) ?? error.message,
    };
  }

  // Persist optional team contact info (email / phone) on workspace_cards
  if (
    parsed.data.contactEmail !== undefined ||
    parsed.data.contactPhone !== undefined
  ) {
    const cleanEmail = (parsed.data.contactEmail ?? "").trim() || null;
    const rawPhone = (parsed.data.contactPhone ?? "").trim();
    const normalizedPhone = rawPhone
      ? validateAndNormalizePhone({
          countryCode: parsed.data.contactCountryCode,
          phone: rawPhone,
        })
      : null;
    const cleanCountryCode =
      normalizedPhone && normalizedPhone.valid && !normalizedPhone.empty
        ? normalizedPhone.countryCode
        : rawPhone
          ? (parsed.data.contactCountryCode ?? "").trim() || "+1"
          : null;
    const cleanPhone =
      normalizedPhone && normalizedPhone.valid && !normalizedPhone.empty
        ? normalizedPhone.nationalNumber
        : rawPhone || null;

    const { error: cardError } = await supabase.from("workspace_cards").upsert(
      {
        workspace_id: parsed.data.workspaceId,
        contact_email: cleanEmail,
        contact_country_code: cleanCountryCode,
        contact_phone: cleanPhone,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id" }
    );
    if (cardError) {
      return {
        ok: false,
        formError:
          missingWorkspacesTableNotice(cardError) ??
          "Workspace name saved, but contact info could not be updated.",
      };
    }
  }

  revalidateWorkspaceViews();
  return { ok: true, message: "Workspace details updated." };
}

/**
 * Owner-only atomic ownership transfer to an existing Admin (WSP.11–WSP.14).
 * Previous owner automatically becomes a Member.
 */
export async function transferWorkspaceOwnershipAction(
  input: TransferOwnershipInput
): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = transferOwnershipSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      formError:
        parsed.error.issues[0]?.message ?? "Select a valid Admin to transfer ownership.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const [role, wsRes] = await Promise.all([
    getCallerMembershipRole(parsed.data.workspaceId, user.id),
    supabase
      .from("workspaces")
      .select("is_personal")
      .eq("id", parsed.data.workspaceId)
      .maybeSingle(),
  ]);

  if (!role || !canTransferWorkspaceOwnership(role, Boolean(wsRes.data?.is_personal))) {
    return {
      ok: false,
      formError: "Only the Owner of a non-personal workspace can transfer ownership.",
    };
  }

  const { data, error } = await supabase.rpc("transfer_workspace_ownership", {
    p_workspace_id: parsed.data.workspaceId,
    p_target_admin_user_id: parsed.data.targetAdminUserId,
  });

  if (error) {
    return {
      ok: false,
      formError: missingWorkspacesTableNotice(error) ?? error.message,
    };
  }

  const rec = (data ?? {}) as Record<string, unknown>;
  const status = String(rec.status ?? "error");
  if (status === "target_must_be_admin") {
    return {
      ok: false,
      formError: "Ownership can only be transferred to an existing Admin in this workspace.",
    };
  }
  if (status === "target_limit_reached") {
    return {
      ok: false,
      formError: "The selected Admin already owns the maximum of 3 workspaces.",
    };
  }
  if (status !== "transferred") {
    return {
      ok: false,
      formError: `Unable to transfer ownership (${status}).`,
    };
  }

  const wsName = String(rec.workspace_name ?? "Workspace");
  await dispatchWorkspaceMembersNotification({
    workspaceId: parsed.data.workspaceId,
    type: "workspace_ownership_transferred",
    title: "Workspace Ownership Transferred",
    body: `Ownership of "${wsName}" has been transferred to a new Owner.`,
  });

  revalidateWorkspaceViews();
  return {
    ok: true,
    message: `Ownership of "${wsName}" transferred. Your role is now Member.`,
  };
}

/**
 * Owner-only workspace lifecycle transitions (WSP.15–WSP.20):
 * - deactivate: notifies members, blocks access, preserves data
 * - reactivate: restores access and notifies members
 * - request_deletion: 30-day recovery period before scheduled permanent deletion
 * - restore: cancels deletion within 30-day recovery window
 */
export async function setWorkspaceLifecycleAction(
  input: WorkspaceLifecycleInput
): Promise<WorkspaceActionResult<{ scheduledPurgeAt?: string | null }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = workspaceLifecycleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, formError: "Invalid workspace lifecycle request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const { data: ws } = await supabase
    .from("workspaces")
    .select("id, owner_user_id, name, is_personal")
    .eq("id", parsed.data.workspaceId)
    .maybeSingle();

  const isOwner = Boolean(ws && ws.owner_user_id === user.id);
  const role: WorkspaceRole = isOwner ? "owner" : "member";

  if (
    !ws ||
    (parsed.data.action === "deactivate" || parsed.data.action === "reactivate"
      ? !canDeactivateOrReactivateWorkspace(role, ws.is_personal)
      : !canRequestOrRestoreWorkspaceDeletion(role, ws.is_personal))
  ) {
    return {
      ok: false,
      formError: ws?.is_personal
        ? "Your default personal workspace cannot be deactivated or deleted."
        : "Only the workspace Owner can perform this lifecycle action.",
    };
  }

  // Notify members BEFORE deactivation takes effect (WSP.16)
  if (parsed.data.action === "deactivate") {
    await dispatchWorkspaceMembersNotification({
      workspaceId: ws.id,
      excludeUserId: user.id,
      type: "workspace_deactivated",
      title: "Workspace Deactivated",
      body: `The workspace "${ws.name}" has been deactivated by its Owner. Your personal Avtive account remains unaffected.`,
    });
  }

  const { data, error } = await supabase.rpc("set_workspace_lifecycle_state", {
    p_workspace_id: ws.id,
    p_action: parsed.data.action,
  });

  if (error) {
    return {
      ok: false,
      formError: missingWorkspacesTableNotice(error) ?? error.message,
    };
  }

  const rec = (data ?? {}) as Record<string, unknown>;
  const status = String(rec.status ?? "error");

  if (
    !["deactivated", "reactivated", "pending_deletion", "restored"].includes(
      status
    )
  ) {
    return {
      ok: false,
      formError:
        status === "recovery_expired"
          ? "The 30-day recovery window for this workspace has expired."
          : `Could not complete workspace action (${status}).`,
    };
  }

  if (status === "reactivated" || status === "restored") {
    await dispatchWorkspaceMembersNotification({
      workspaceId: ws.id,
      excludeUserId: user.id,
      type: "workspace_reactivated",
      title: "Workspace Reactivated",
      body: `The workspace "${ws.name}" is active again and your access has been restored.`,
    });
  }

  if (status === "pending_deletion" && typeof rec.scheduled_purge_at === "string") {
    // Schedule automated permanent deletion after the 30-day recovery period
    await supabase.from("scheduled_jobs").upsert(
      {
        user_id: user.id,
        workspace_id: ws.id,
        job_type: "workspace_purge",
        idempotency_key: `ws-purge:${ws.id}`,
        scheduled_for: rec.scheduled_purge_at,
        status: "pending",
        payload: { workspace_id: ws.id, workspace_name: ws.name },
      },
      { onConflict: "idempotency_key" }
    );
  } else if (status === "restored") {
    await supabase
      .from("scheduled_jobs")
      .update({
        status: "cancelled",
        last_error: "Workspace restored by Owner within 30-day recovery window.",
        processed_at: new Date().toISOString(),
      })
      .eq("idempotency_key", `ws-purge:${ws.id}`)
      .eq("status", "pending");
  }

  // Switch active workspace back to personal if deactivated or pending deletion
  if (status === "deactivated" || status === "pending_deletion") {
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
  }

  revalidateWorkspaceViews();

  const messages: Record<string, string> = {
    deactivated: `Workspace "${ws.name}" deactivated. Members were notified and all data is preserved.`,
    reactivated: `Workspace "${ws.name}" reactivated and access restored.`,
    pending_deletion: `Deletion requested for "${ws.name}". You have 30 days to restore it before permanent removal. Invited members' personal accounts are unaffected.`,
    restored: `Workspace "${ws.name}" restored successfully.`,
  };

  return {
    ok: true,
    data: {
      scheduledPurgeAt:
        typeof rec.scheduled_purge_at === "string"
          ? rec.scheduled_purge_at
          : null,
    },
    message: messages[status] ?? "Workspace status updated.",
  };
}

/**
 * Legacy compatibility wrapper routing archive/delete to the V1 Owner-only lifecycle
 * workflow (never hard-deletes immediately; uses 30-day recovery window).
 */
export async function removeWorkspaceAction(input: {
  workspaceId: string;
  mode: "archive" | "delete";
}): Promise<WorkspaceActionResult> {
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
      .select("is_personal")
      .eq("id", input.workspaceId)
      .maybeSingle(),
    getCallerMembershipRole(input.workspaceId, user.id),
  ]);
  if (!ws || !role || !canDeleteWorkspace(role, ws.is_personal)) {
    return {
      ok: false,
      formError: ws?.is_personal
        ? "Your default personal workspace cannot be deactivated or deleted."
        : "Only the workspace owner can deactivate or delete this workspace.",
    };
  }
  const lifecycleRes = await setWorkspaceLifecycleAction({
    workspaceId: input.workspaceId,
    action: input.mode === "archive" ? "deactivate" : "request_deletion",
  });
  if (!lifecycleRes.ok) {
    return { ok: false, formError: lifecycleRes.formError };
  }
  return { ok: true, message: lifecycleRes.message };
}

/**
 * Creates a cryptographically signed invitation (SHA-256 hash stored in DB) supporting
 * all 4 non-owner roles (`admin`, `manager`, `member`, `viewer`), department scoping,
 * module permissions, and Owner-only rejoin enforcement for previously removed members.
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

  const emailCheck = await validateEmailDeliverability(normalizedEmail);
  if (!emailCheck.ok) {
    return {
      ok: false,
      formError: emailCheck.message,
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
    .select("id, name, status, archived_at")
    .eq("id", parsed.data.workspaceId)
    .maybeSingle();

  if (
    !workspace ||
    workspace.archived_at ||
    (workspace.status && workspace.status !== "active")
  ) {
    return { ok: false, formError: "Workspace not found or not active." };
  }

  // Enforce WSP.09: a previously removed member may only be re-invited by the current Owner
  const { data: removedRow } = await supabase
    .from("workspace_removed_members")
    .select("id")
    .eq("workspace_id", workspace.id)
    .ilike("email", normalizedEmail)
    .maybeSingle();

  if (removedRow && !canReinviteRemovedMember(role)) {
    return {
      ok: false,
      formError:
        "This user was previously removed from the workspace and can only rejoin through a new invitation from the current Workspace Owner.",
    };
  }

  // Server-side invitation rate limit (max 20 invitations per workspace per hour)
  const oneHourAgoIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count: recentInvitesCount } = await supabase
    .from("workspace_invitations")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .gte("created_at", oneHourAgoIso);

  if ((recentInvitesCount ?? 0) >= 20) {
    return {
      ok: false,
      formError:
        "Too many invitations were sent from this workspace recently. Please wait a bit before sending more.",
    };
  }

  const rawToken = randomBytes(24).toString("base64url");
  const tokenHash = hashWorkspaceInviteToken(rawToken);
  const expiresAt = new Date(
    Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const cleanModulePerms = sanitizeModulePermissions(
    parsed.data.role,
    parsed.data.modulePermissions
  );

  const { data: inserted, error } = await supabase
    .from("workspace_invitations")
    .insert({
      workspace_id: workspace.id,
      email: normalizedEmail,
      role: parsed.data.role,
      department_name: parsed.data.departmentName?.trim() || null,
      module_permissions: cleanModulePerms as unknown as Json,
      grant_prior_data_access:
        role === "owner" ? Boolean(parsed.data.grantPriorDataAccess) : false,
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
        "We couldn't create this invitation right now. Please try again.",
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
        `${inviterName} invited you to join the "${workspace.name}" workspace on Avtive as ${parsed.data.role}.`,
        "",
        `Sign in or create an Avtive account with ${normalizedEmail}, then open this invitation link to accept or decline:`,
        inviteUrl,
        "",
        `This invitation expires in ${INVITE_TTL_DAYS} days.`,
      ].join("\n"),
      html: buildWorkspaceInviteEmailHtml({
        inviterName,
        workspaceName: workspace.name,
        role: parsed.data.role,
        inviteeEmail: normalizedEmail,
        inviteUrl,
      }),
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
      ? `Invitation emailed to ${normalizedEmail}. You can also copy the link below.`
      : `We couldn't send this invitation email right now. You can copy the invitation link below and share it manually.`,
  };
}

/**
 * Rotates a fresh secure token, extends expiration by 7 days, and re-emails a pending
 * workspace invitation (owner/admin only). Returns the fresh link as a manual fallback.
 */
export async function resendWorkspaceInvitationAction(
  workspaceId: string,
  invitationId: string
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
      formError: "You don't have permission to resend workspace invitations.",
    };
  }

  const [{ data: workspace }, { data: inv }] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id, name, status, archived_at")
      .eq("id", workspaceId)
      .maybeSingle(),
    supabase
      .from("workspace_invitations")
      .select("id, email, role, status")
      .eq("id", invitationId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  ]);

  if (
    !workspace ||
    workspace.archived_at ||
    (workspace.status && workspace.status !== "active")
  ) {
    return { ok: false, formError: "This workspace is not active." };
  }
  if (!inv || inv.status !== "pending") {
    return {
      ok: false,
      formError: "Only pending invitations can be resent.",
    };
  }

  const rawToken = randomBytes(24).toString("base64url");
  const tokenHash = hashWorkspaceInviteToken(rawToken);
  const expiresAt = new Date(
    Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const { error: updateErr } = await supabase
    .from("workspace_invitations")
    .update({
      token_hash: tokenHash,
      expires_at: expiresAt,
    })
    .eq("id", invitationId)
    .eq("workspace_id", workspaceId)
    .eq("status", "pending");

  if (updateErr) {
    return {
      ok: false,
      formError: "We couldn't refresh this invitation right now. Please try again.",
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
      to: [inv.email],
      subject: `Reminder: ${inviterName} invited you to "${workspace.name}" on Avtive`,
      text: [
        `${inviterName} resent your invitation to join the "${workspace.name}" workspace on Avtive as ${inv.role}.`,
        "",
        `Open this secure link to accept or decline (valid for ${INVITE_TTL_DAYS} days):`,
        inviteUrl,
      ].join("\n"),
      html: buildWorkspaceInviteEmailHtml({
        inviterName,
        workspaceName: workspace.name,
        role: inv.role,
        inviteeEmail: inv.email,
        inviteUrl,
        isReminder: true,
      }),
    }).catch(() => ({ ok: false as const }));
    emailSent = sendRes.ok;
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: {
      invitationId: inv.id,
      inviteUrl,
      emailSent,
    },
    message: emailSent
      ? `A fresh invitation was emailed to ${inv.email}.`
      : `We couldn't send this invitation email. You can copy the fresh link below and share it manually.`,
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
 * Updates a non-owner member's role (`admin`, `manager`, `member`, `viewer`),
 * team/department assignment, and module-based permissions checklist.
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

  const { data: targetMember } = await supabase
    .from("workspace_members")
    .select("user_id, role")
    .eq("id", parsed.data.memberId)
    .eq("workspace_id", parsed.data.workspaceId)
    .maybeSingle();

  if (!targetMember || targetMember.role === "owner") {
    return {
      ok: false,
      formError: "Workspace owner role cannot be modified directly. Use Transfer Ownership instead.",
    };
  }

  const cleanPerms = sanitizeModulePermissions(
    parsed.data.role,
    parsed.data.modulePermissions
  );

  const { error } = await supabase
    .from("workspace_members")
    .update({
      role: parsed.data.role,
      department_name:
        parsed.data.departmentName !== undefined
          ? parsed.data.departmentName?.trim() || null
          : undefined,
      module_permissions: cleanPerms as unknown as Json,
    })
    .eq("id", parsed.data.memberId)
    .eq("workspace_id", parsed.data.workspaceId)
    .neq("role", "owner");

  if (error) {
    return { ok: false, formError: error.message };
  }

  const { data: ws } = await supabase
    .from("workspaces")
    .select("name")
    .eq("id", parsed.data.workspaceId)
    .maybeSingle();

  await dispatchUserNotification({
    userId: targetMember.user_id,
    category: "workspace",
    type: "workspace_role_changed",
    title: "Workspace Role Updated",
    body: `Your role in "${ws?.name ?? "Workspace"}" was updated to ${parsed.data.role}.`,
  });

  revalidateWorkspaceViews();
  return { ok: true, message: "Member role and permissions updated." };
}

/**
 * Immediately revokes workspace access for a removed member while preserving
 * workspace data and leaving the removed member's personal Avtive account untouched.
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
      formError: "The workspace owner cannot be removed. Transfer ownership first.",
    };
  }

  const isSelfLeave = target.user_id === user.id;
  if (!isSelfLeave && !canManageWorkspaceMembers(callerRole)) {
    return {
      ok: false,
      formError: "You do not have permission to remove workspace members.",
    };
  }

  const { data: ws } = await supabase
    .from("workspaces")
    .select("name")
    .eq("id", workspaceId)
    .maybeSingle();

  // Record removed member (when removed by Owner/Admin) so rejoining requires a new invitation
  // from the current Owner (WSP.09–WSP.10). Resolve target email so Admin re-invite guards match immediately.
  if (!isSelfLeave) {
    let removedEmail: string | null = null;
    if (isServerSupabaseAdminConfigured()) {
      try {
        const admin = createAdminClient();
        const { data: userRes } = await admin.auth.admin.getUserById(
          target.user_id
        );
        removedEmail = userRes?.user?.email?.trim().toLowerCase() ?? null;
      } catch {
        removedEmail = null;
      }
    }
    await supabase.from("workspace_removed_members").upsert(
      {
        workspace_id: workspaceId,
        user_id: target.user_id,
        email: removedEmail,
        removed_by: user.id,
        removed_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id,user_id" }
    );
  }

  // Also revoke any active viewer shares for the removed member immediately
  await supabase
    .from("workspace_viewer_shares")
    .update({ revoked_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("viewer_user_id", target.user_id)
    .is("revoked_at", null);

  const { error } = await supabase
    .from("workspace_members")
    .delete()
    .eq("id", memberId)
    .eq("workspace_id", workspaceId);

  if (error) {
    return { ok: false, formError: error.message };
  }

  if (!isSelfLeave) {
    await dispatchUserNotification({
      userId: target.user_id,
      category: "workspace",
      type: "workspace_member_removed",
      title: "Removed from Workspace",
      body: `Your access to "${ws?.name ?? "Workspace"}" has been removed. Your personal Avtive account and personal data remain intact.`,
    });
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    message: isSelfLeave
      ? "You left the workspace."
      : "Member removed immediately. Workspace data remains in this workspace.",
  };
}

/**
 * Grants explicit Viewer access to an individual record or full module (WSP.21–WSP.22).
 */
export async function shareWithViewerAction(
  input: ViewerShareInput
): Promise<WorkspaceActionResult<{ shareId: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = viewerShareSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      formError:
        parsed.error.issues[0]?.message ?? "Please review Viewer share settings.",
    };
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
  if (!callerRole || !canManageViewerShares(callerRole)) {
    return {
      ok: false,
      formError: "Only workspace Owners and Admins can configure Viewer shares.",
    };
  }

  const { data: targetMember } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", parsed.data.workspaceId)
    .eq("user_id", parsed.data.viewerUserId)
    .maybeSingle();

  if (!targetMember || targetMember.role !== "viewer") {
    return {
      ok: false,
      formError: "Selected member must have the Viewer role in this workspace.",
    };
  }

  const { data: inserted, error } = await supabase
    .from("workspace_viewer_shares")
    .insert({
      workspace_id: parsed.data.workspaceId,
      viewer_user_id: parsed.data.viewerUserId,
      shared_by_user_id: user.id,
      module_key: parsed.data.moduleKey,
      record_id: parsed.data.recordId ?? null,
      allowed_actions: parsed.data.allowedActions as unknown as Json,
      notify_on_revoke: parsed.data.notifyOnRevoke,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      formError:
        missingWorkspacesTableNotice(error) ??
        error?.message ??
        "Unable to save Viewer share.",
    };
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { shareId: inserted.id },
    message: "Viewer access granted.",
  };
}

/**
 * Immediately revokes a Viewer share while preserving original data and optionally
 * notifying the Viewer (WSP.23–WSP.25).
 */
export async function revokeViewerShareAction(input: {
  workspaceId: string;
  shareId: string;
  notifyViewer?: boolean;
}): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  if (
    !z.string().uuid().safeParse(input.workspaceId).success ||
    !z.string().uuid().safeParse(input.shareId).success
  ) {
    return { ok: false, formError: "Invalid Viewer share identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const callerRole = await getCallerMembershipRole(input.workspaceId, user.id);
  if (!callerRole || !canManageViewerShares(callerRole)) {
    return {
      ok: false,
      formError: "Only workspace Owners and Admins can revoke Viewer shares.",
    };
  }

  const { data: share } = await supabase
    .from("workspace_viewer_shares")
    .select("id, viewer_user_id, module_key, notify_on_revoke")
    .eq("id", input.shareId)
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();

  if (!share) {
    return { ok: false, formError: "Viewer share not found." };
  }

  const { error } = await supabase
    .from("workspace_viewer_shares")
    .update({
      revoked_at: new Date().toISOString(),
      notify_on_revoke:
        input.notifyViewer !== undefined ? input.notifyViewer : share.notify_on_revoke,
    })
    .eq("id", share.id)
    .eq("workspace_id", input.workspaceId);

  if (error) {
    return { ok: false, formError: error.message };
  }

  const shouldNotify =
    input.notifyViewer !== undefined ? input.notifyViewer : share.notify_on_revoke;
  if (shouldNotify) {
    await dispatchUserNotification({
      userId: share.viewer_user_id,
      category: "workspace",
      type: "viewer_access_revoked",
      title: "Shared Workspace Access Revoked",
      body: `Your Viewer access to "${share.module_key.replace("_", " ")}" was revoked by a workspace administrator.`,
    });
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    message: shouldNotify
      ? "Viewer access revoked immediately and Viewer notified."
      : "Viewer access revoked immediately (no notification sent).",
  };
}

/**
 * Accepts or rejects a workspace invitation after server-side token hash, verified email,
 * and Owner-only rejoin check.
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
  const { data, error } = await supabase.rpc(
    "respond_to_workspace_invitation",
    {
      p_token_hash: tokenHash,
      p_decision: input.decision,
    }
  );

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
  if (status === "owner_invite_required") {
    return {
      ok: false,
      formError:
        "Because you were previously removed from this workspace, only a new invitation from the current Workspace Owner can restore access.",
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
    typeof rec.workspace_name === "string" ? rec.workspace_name : "Workspace";

  if (status === "accepted" && workspaceId) {
    // Ensure the invited user always has their own independent personal Avtive profile
    // before entering the workspace (Blueprint Section 6.2 / WSP.09).
    const fallbackName =
      (typeof user.user_metadata?.full_name === "string" &&
        user.user_metadata.full_name.trim()) ||
      (user.email ? user.email.split("@")[0] : "") ||
      "Avtive Member";
    await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          name: fallbackName.slice(0, 100),
        },
        { onConflict: "id", ignoreDuplicates: true }
      )
      .then(
        () => {},
        () => {}
      );

    // Belt-and-suspenders: guarantee invitee's own Personal Workspace + Owner membership exist
    try {
      await supabase.rpc("ensure_personal_workspace", {
        p_default_name: fallbackName,
      });
    } catch {
      // Handled atomically inside respond_to_workspace_invitation once Migration #17 is applied
    }

    await supabase.from("user_settings").upsert(
      {
        user_id: user.id,
        active_workspace_id: workspaceId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    const joinerName =
      (typeof user.user_metadata?.full_name === "string" &&
        user.user_metadata.full_name.trim()) ||
      user.email ||
      "A new member";

    await dispatchWorkspaceMembersNotification({
      workspaceId,
      excludeUserId: user.id,
      type: "workspace_member_joined",
      title: "New Workspace Member Joined",
      body: `${joinerName} joined "${workspaceName}" as ${String(rec.role ?? "member")}.`,
    });
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { workspaceId, workspaceName },
    message:
      status === "accepted"
        ? `You joined "${workspaceName}".`
        : `You declined the invitation to "${workspaceName}".`,
  };
}

/**
 * Owner/Admin toggle controlling whether authorized team members may share
 * the workspace invitation link with prospective members (all joins still
 * require explicit owner/admin approval).
 */
export async function setWorkspaceInviteSharingAction(input: {
  workspaceId: string;
  allowMemberInviteSharing: boolean;
}): Promise<WorkspaceActionResult<{ allowMemberInviteSharing: boolean }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = z
    .object({
      workspaceId: z.string().uuid(),
      allowMemberInviteSharing: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, formError: "Invalid invite sharing setting." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", parsed.data.workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  const role = normalizeWorkspaceRole(membership?.role);
  if (!canManageWorkspaceMembers(role)) {
    return {
      ok: false,
      formError:
        "Only workspace Owners or Admins can change invite-link sharing permissions.",
    };
  }

  const { error } = await supabase
    .from("workspaces")
    .update({
      allow_member_invite_sharing: parsed.data.allowMemberInviteSharing,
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
  return {
    ok: true,
    data: { allowMemberInviteSharing: parsed.data.allowMemberInviteSharing },
    message: parsed.data.allowMemberInviteSharing
      ? "Authorized members can now share invitation links. Owner approval is still required."
      : "Member invite-link sharing disabled.",
  };
}

/**
 * Atomically approves or rejects a pending workspace join request using the
 * server-side SECURITY DEFINER RPCs (`approve_workspace_join_request` /
 * `reject_workspace_join_request`) enforcing Owner/Admin permissions.
 */
export async function reviewWorkspaceJoinRequestAction(input: {
  requestId: string;
  decision: "accepted" | "rejected";
}): Promise<WorkspaceActionResult<{ status: string; workspaceId?: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = z
    .object({
      requestId: z.string().uuid(),
      decision: z.enum(["accepted", "rejected"]),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, formError: "Invalid join request action." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, formError: "Your session has expired. Please sign in again." };
  }

  const rpcName =
    parsed.data.decision === "accepted"
      ? "approve_workspace_join_request"
      : "reject_workspace_join_request";

  const { data, error } = await supabase.rpc(rpcName, {
    p_request_id: parsed.data.requestId,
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
  const status = String(rec.status ?? "unknown");

  if (status === "forbidden" || status === "unauthorized") {
    return {
      ok: false,
      formError: "Only workspace Owners or Admins can review join requests.",
    };
  }
  if (status === "not_found") {
    return { ok: false, formError: "Join request was not found." };
  }
  if (status !== parsed.data.decision) {
    return {
      ok: false,
      formError: `Join request is already ${status}.`,
    };
  }

  const applicantUserId =
    typeof rec.user_id === "string" ? rec.user_id : null;
  const workspaceId =
    typeof rec.workspace_id === "string" ? rec.workspace_id : undefined;

  if (applicantUserId) {
    let workspaceName =
      typeof rec.workspace_name === "string" && rec.workspace_name.trim()
        ? rec.workspace_name.trim()
        : "your workspace";

    if (workspaceId && workspaceName === "your workspace") {
      const lookupClient = isServerSupabaseAdminConfigured()
        ? createAdminClient()
        : supabase;
      const { data: wsRow } = await lookupClient
        .from("workspaces")
        .select("name")
        .eq("id", workspaceId)
        .maybeSingle();
      if (wsRow?.name?.trim()) {
        workspaceName = wsRow.name.trim();
      }
    }

    const siteUrl = (await resolveRequestSiteUrl()).replace(/\/+$/, "");
    const dashboardUrl = `${siteUrl}/dashboard`;
    const safeWsName = escapeEmailHtml(workspaceName);
    const safeDashboardUrl = escapeEmailHtml(dashboardUrl);

    if (status === "accepted") {
      const subject = "Your Workspace Request Has Been Approved";
      const emailText = `Your request to join ${workspaceName} has been approved. You can now access your workspace on AVTIVE.\n\nOpen Dashboard: ${dashboardUrl}`;
      const emailHtml = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#F9FAFB;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;padding:32px;">
            <tr><td style="padding-bottom:20px;">${buildAvtiveEmailLogoHtml()}</td></tr>
            <tr><td style="font-size:20px;font-weight:700;color:#111827;padding-bottom:12px;">${subject}</td></tr>
            <tr><td style="font-size:14px;line-height:1.6;color:#374151;padding-bottom:24px;">Your request to join <strong>${safeWsName}</strong> has been approved. You can now access your workspace on AVTIVE.</td></tr>
            <tr><td><a href="${safeDashboardUrl}" style="display:inline-block;background-color:#335CFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:10px;">Open Dashboard</a></td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

      await dispatchUserNotification({
        userId: applicantUserId,
        category: "workspace",
        type: "workspace_member_joined",
        title: "Workspace Access Granted",
        body: `Your request to join ${workspaceName} has been approved.`,
        emailSubject: subject,
        emailText,
        emailHtml,
      }).catch(() => {});
    } else {
      const subject = "Update on Your Workspace Request";
      const emailText = `Your request to join ${workspaceName} has been declined by the workspace owner.`;
      const emailHtml = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#F9FAFB;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;padding:32px;">
            <tr><td style="padding-bottom:20px;">${buildAvtiveEmailLogoHtml()}</td></tr>
            <tr><td style="font-size:20px;font-weight:700;color:#111827;padding-bottom:12px;">${subject}</td></tr>
            <tr><td style="font-size:14px;line-height:1.6;color:#374151;">Your request to join <strong>${safeWsName}</strong> has been declined by the workspace owner.</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

      await dispatchUserNotification({
        userId: applicantUserId,
        category: "workspace",
        type: "workspace_member_removed",
        title: "Workspace Request Declined",
        body: `Your request to join ${workspaceName} was not approved.`,
        emailSubject: subject,
        emailText,
        emailHtml,
      }).catch(() => {});
    }
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { status, workspaceId },
    message:
      status === "accepted"
        ? "Join request approved and member added."
        : "Join request declined.",
  };
}

/**
 * Persists the user's one-time decision on the "Would you like to create a
 * team workspace?" onboarding modal inside Supabase `user_metadata` so the
 * popup never reappears on refresh or across devices after a choice.
 */
export async function recordTeamPromptChoiceAction(input: {
  choice: "team" | "personal";
}): Promise<WorkspaceActionResult<{ choice: "team" | "personal" }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = z
    .object({ choice: z.enum(["team", "personal"]) })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, formError: "Invalid choice." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      formError: "Your session has expired. Please sign in again.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    data: {
      team_prompt_completed: true,
      team_prompt_choice: parsed.data.choice,
    },
  });

  if (error) {
    return { ok: false, formError: error.message };
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { choice: parsed.data.choice },
    message:
      parsed.data.choice === "team"
        ? "Opening team workspace setup."
        : "Continuing with your personal account.",
  };
}

/**
 * Generates (or replaces) a reusable, shareable workspace invitation link WITHOUT
 * requiring any email address. Stores only the SHA-256 hash of a 32-byte random token
 * in `workspaces.share_invite_token_hash`, never creates memberships, and never sends emails.
 */
export async function generateWorkspaceShareLinkAction(input: {
  workspaceId: string;
}): Promise<WorkspaceActionResult<{ url: string }>> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = z.object({ workspaceId: z.string().uuid() }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, formError: "Invalid workspace." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      formError: "Your session has expired. Please sign in again.",
    };
  }

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", parsed.data.workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  const role = normalizeWorkspaceRole(membership?.role);
  if (!canManageWorkspaceMembers(role)) {
    return {
      ok: false,
      formError:
        "Only workspace Owners or Admins can generate or replace invitation links.",
    };
  }

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashWorkspaceInviteToken(rawToken);

  const client = isServerSupabaseAdminConfigured()
    ? createAdminClient()
    : supabase;

  const { data: updated, error } = await client
    .from("workspaces")
    .update({
      share_invite_token_hash: tokenHash,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.workspaceId)
    .eq("is_personal", false)
    .select("id")
    .maybeSingle();

  if (error || !updated?.id) {
    return {
      ok: false,
      formError:
        missingWorkspacesTableNotice(error) ??
        "Could not generate invitation link for this workspace.",
    };
  }

  const siteUrl = (await resolveRequestSiteUrl()).replace(/\/+$/, "");
  const url = `${siteUrl}/join-workspace/${encodeURIComponent(rawToken)}`;

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { url },
    message:
      "Invitation link generated. Anyone opening it must request access and wait for Owner or Admin approval.",
  };
}

/**
 * Revokes a workspace's active shareable invitation link immediately so it can
 * no longer be used to submit new join requests.
 */
export async function revokeWorkspaceShareLinkAction(input: {
  workspaceId: string;
}): Promise<WorkspaceActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const parsed = z.object({ workspaceId: z.string().uuid() }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, formError: "Invalid workspace." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      formError: "Your session has expired. Please sign in again.",
    };
  }

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", parsed.data.workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  const role = normalizeWorkspaceRole(membership?.role);
  if (!canManageWorkspaceMembers(role)) {
    return {
      ok: false,
      formError:
        "Only workspace Owners or Admins can revoke invitation links.",
    };
  }

  const client = isServerSupabaseAdminConfigured()
    ? createAdminClient()
    : supabase;

  const { error } = await client
    .from("workspaces")
    .update({
      share_invite_token_hash: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.workspaceId)
    .eq("is_personal", false);

  if (error) {
    return {
      ok: false,
      formError: missingWorkspacesTableNotice(error) ?? error.message,
    };
  }

  revalidateWorkspaceViews();
  return {
    ok: true,
    message: "Invitation link revoked. It can no longer be used.",
  };
}

/**
 * Submits a pending join request for the workspace associated with an active
 * shareable invitation token. Never grants automatic membership.
 */
export async function submitWorkspaceJoinRequestAction(input: {
  token: string;
  message?: string;
}): Promise<WorkspaceActionResult<{ status: "pending" }>> {
  if (!isPublicSupabaseConfigured() || !isServerSupabaseAdminConfigured()) {
    return { ok: false, formError: "Supabase backend is not configured." };
  }

  const cleanToken = input.token.trim();
  if (cleanToken.length < 24) {
    return {
      ok: false,
      formError: "This invitation link is invalid or has been revoked.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      formError: "Please sign in or create an account before requesting access.",
    };
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  if (!meta.onboarding_completed) {
    return {
      ok: false,
      formError:
        "Please complete your individual profile before requesting workspace access.",
    };
  }

  const tokenHash = hashWorkspaceInviteToken(cleanToken);
  const admin = createAdminClient();
  const { data: wsRow } = await admin
    .from("workspaces")
    .select("id, name, status, archived_at, is_personal")
    .eq("share_invite_token_hash", tokenHash)
    .maybeSingle();

  if (
    !wsRow ||
    wsRow.is_personal ||
    wsRow.archived_at ||
    (wsRow.status && wsRow.status !== "active")
  ) {
    return {
      ok: false,
      formError: "This invitation link is invalid or has been revoked.",
    };
  }

  const { data: existingMember } = await admin
    .from("workspace_members")
    .select("id")
    .eq("workspace_id", wsRow.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingMember?.id) {
    return {
      ok: false,
      formError: `You are already a member of ${wsRow.name}.`,
    };
  }

  const { data: latestRequest } = await admin
    .from("workspace_join_requests")
    .select("id, status")
    .eq("workspace_id", wsRow.id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestRequest?.status === "pending") {
    return {
      ok: true,
      data: { status: "pending" },
      message:
        "Your request has been sent to the workspace owner. You will receive access once your request is approved.",
    };
  }

  if (latestRequest?.status === "rejected") {
    return {
      ok: false,
      formError:
        "Your previous request to join this workspace was declined by an administrator.",
    };
  }

  const cleanMessage = (input.message ?? "").trim().slice(0, 300) || null;
  const { error: insertErr } = await admin
    .from("workspace_join_requests")
    .insert({
      workspace_id: wsRow.id,
      user_id: user.id,
      requested_role: "member",
      status: "pending",
      message: cleanMessage,
    });

  if (insertErr) {
    if (insertErr.code === "23505") {
      return {
        ok: true,
        data: { status: "pending" },
        message:
          "Your request has been sent to the workspace owner. You will receive access once your request is approved.",
      };
    }
    return {
      ok: false,
      formError: "Unable to submit your join request right now.",
    };
  }

  const applicantName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    user.email ||
    "An Avtive user";

  await dispatchWorkspaceMembersNotification({
    workspaceId: wsRow.id,
    excludeUserId: user.id,
    type: "workspace_member_joined",
    title: "New Workspace Join Request",
    body: `${applicantName} requested to join "${wsRow.name}". Review it under Workspaces → Invitations.`,
  }).catch(() => {});

  revalidateWorkspaceViews();
  return {
    ok: true,
    data: { status: "pending" },
    message:
      "Your request has been sent to the workspace owner. You will receive access once your request is approved.",
  };
}
