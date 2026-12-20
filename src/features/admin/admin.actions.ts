"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  getActiveAccountSuspension,
  getPlatformAdminRecord,
  type PlatformAdminRole,
} from "@/features/auth/auth.queries";
import { dispatchUserNotification } from "@/features/notifications/notifications.server";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";

type AdminActionResult = { ok: boolean; message: string };

async function assertCallerIsPlatformAdmin(
  allowedRoles: PlatformAdminRole[] = ["super_admin", "moderator", "verifier"]
): Promise<{
  ok: true;
  adminUserId: string;
  adminRole: PlatformAdminRole;
} | {
  ok: false;
  message: string;
}> {
  if (!isServerSupabaseAdminConfigured()) {
    return { ok: false, message: "Server admin credentials are not configured." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Account is suspended." };
  }
  const record = await getPlatformAdminRecord(user.id);
  if (!record.isAdmin || !record.adminRole) {
    return {
      ok: false,
      message: "Forbidden: Platform Administrator privileges are required.",
    };
  }
  if (!allowedRoles.includes(record.adminRole)) {
    return {
      ok: false,
      message: `Forbidden: This action requires one of these admin roles: ${allowedRoles.join(", ")}.`,
    };
  }
  return { ok: true, adminUserId: user.id, adminRole: record.adminRole };
}

/**
 * Suspends or unsuspends a user account while preserving all user data (ADM.02, ADM.05).
 */
export async function setAccountSuspensionAction(input: {
  targetUserId: string;
  suspend: boolean;
  reason?: string;
}): Promise<AdminActionResult> {
  const auth = await assertCallerIsPlatformAdmin(["super_admin", "moderator"]);
  if (!auth.ok) return auth;

  if (!z.string().uuid().safeParse(input.targetUserId).success) {
    return { ok: false, message: "Invalid user ID." };
  }
  if (input.targetUserId === auth.adminUserId && input.suspend) {
    return { ok: false, message: "You cannot suspend your own administrator account." };
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();

  if (input.suspend) {
    const cleanReason =
      input.reason?.trim() || "Account suspended by Avtive Platform Administration.";
    // Lift any stale active rows first, then record fresh suspension
    await admin
      .from("account_suspensions")
      .update({ status: "lifted", lifted_at: now, lifted_by: auth.adminUserId })
      .eq("user_id", input.targetUserId)
      .eq("status", "active");

    const { error } = await admin.from("account_suspensions").insert({
      user_id: input.targetUserId,
      reason: cleanReason,
      status: "active",
      suspended_by: auth.adminUserId,
      suspended_at: now,
    });
    if (error) {
      return { ok: false, message: error.message };
    }

    await admin.from("platform_admin_actions").insert({
      admin_user_id: auth.adminUserId,
      action_type: "suspend_user",
      target_type: "user",
      target_id: input.targetUserId,
      details: { reason: cleanReason } as unknown as Json,
    });

    revalidatePath("/admin");
    return {
      ok: true,
      message: "Account suspended. User access is blocked while all data remains preserved.",
    };
  }

  const { error } = await admin
    .from("account_suspensions")
    .update({ status: "lifted", lifted_at: now, lifted_by: auth.adminUserId })
    .eq("user_id", input.targetUserId)
    .eq("status", "active");

  if (error) {
    return { ok: false, message: error.message };
  }

  await admin.from("platform_admin_actions").insert({
    admin_user_id: auth.adminUserId,
    action_type: "unsuspend_user",
    target_type: "user",
    target_id: input.targetUserId,
    details: { lifted_at: now } as unknown as Json,
  });

  revalidatePath("/admin");
  return { ok: true, message: "Account suspension lifted." };
}

/**
 * Reviews a user's private identity verification submission (ADM.02, ONB.07).
 */
export async function reviewIdentityVerificationAction(input: {
  verificationId: string;
  decision: "approved" | "rejected" | "resubmission_required";
  reviewerNotes?: string;
}): Promise<AdminActionResult> {
  const auth = await assertCallerIsPlatformAdmin(["super_admin", "verifier"]);
  if (!auth.ok) return auth;

  if (!z.string().uuid().safeParse(input.verificationId).success) {
    return { ok: false, message: "Invalid verification ID." };
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("identity_verifications")
    .select("id, user_id, method")
    .eq("id", input.verificationId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, message: "Verification submission not found." };
  }

  const now = new Date().toISOString();
  const notes = input.reviewerNotes?.trim() || null;

  const { error } = await admin
    .from("identity_verifications")
    .update({
      status: input.decision,
      reviewer_id: auth.adminUserId,
      reviewer_notes: notes,
      reviewed_at: now,
      updated_at: now,
    })
    .eq("id", input.verificationId);

  if (error) {
    return { ok: false, message: error.message };
  }

  await admin.from("platform_admin_actions").insert({
    admin_user_id: auth.adminUserId,
    action_type: `verification_${input.decision}`,
    target_type: "identity_verification",
    target_id: input.verificationId,
    details: {
      user_id: existing.user_id,
      method: existing.method,
      reviewer_notes: notes,
    } as unknown as Json,
  });

  await dispatchUserNotification({
    userId: existing.user_id,
    category: "networking",
    type: "verification_updated",
    title:
      input.decision === "approved"
        ? "Identity Verified — Badge Activated"
        : input.decision === "resubmission_required"
          ? "Verification Resubmission Requested"
          : "Identity Verification Update",
    body:
      input.decision === "approved"
        ? "Congratulations! Your identity verification was approved and your Verified Badge is now active on your public Avtive card."
        : notes ||
          "Your identity verification submission was reviewed. Visit Verification to review details.",
  });

  revalidatePath("/admin");
  revalidatePath("/verification");
  return {
    ok: true,
    message: `Verification marked as ${input.decision.replace("_", " ")}.`,
  };
}

/**
 * Moderates a public profile report (`ADM.03`), optionally hiding the reported public card
 * or suspending the reported account.
 */
export async function moderateProfileReportAction(input: {
  reportId: string;
  status: "under_review" | "dismissed" | "action_taken";
  moderationAction?: "none" | "hide_public_card" | "suspend_account";
  moderatorNotes?: string;
}): Promise<AdminActionResult> {
  const auth = await assertCallerIsPlatformAdmin(["super_admin", "moderator"]);
  if (!auth.ok) return auth;

  if (!z.string().uuid().safeParse(input.reportId).success) {
    return { ok: false, message: "Invalid report ID." };
  }

  const admin = createAdminClient();
  const { data: report } = await admin
    .from("profile_reports")
    .select("id, reported_slug, reported_user_id, reported_workspace_id")
    .eq("id", input.reportId)
    .maybeSingle();

  if (!report) {
    return { ok: false, message: "Profile report not found." };
  }

  const now = new Date().toISOString();
  const actionTaken = input.moderationAction ?? "none";

  if (input.status === "action_taken") {
    if (actionTaken === "hide_public_card") {
      if (report.reported_workspace_id) {
        await admin
          .from("workspace_cards")
          .update({ is_public: false, updated_at: now })
          .eq("workspace_id", report.reported_workspace_id);
      } else if (report.reported_user_id) {
        await admin
          .from("profiles")
          .update({ is_public: false, updated_at: now })
          .eq("id", report.reported_user_id);
      }
    } else if (actionTaken === "suspend_account" && report.reported_user_id) {
      await setAccountSuspensionAction({
        targetUserId: report.reported_user_id,
        suspend: true,
        reason:
          input.moderatorNotes?.trim() ||
          `Suspended following moderation review of /p/${report.reported_slug}.`,
      });
    }
  }

  const { error } = await admin
    .from("profile_reports")
    .update({
      status: input.status,
      moderation_action: actionTaken,
      moderator_notes: input.moderatorNotes?.trim() || null,
      reviewed_by: auth.adminUserId,
      reviewed_at: now,
      updated_at: now,
    })
    .eq("id", input.reportId);

  if (error) {
    return { ok: false, message: error.message };
  }

  await admin.from("platform_admin_actions").insert({
    admin_user_id: auth.adminUserId,
    action_type: "moderate_profile_report",
    target_type: "profile_report",
    target_id: input.reportId,
    details: {
      reported_slug: report.reported_slug,
      status: input.status,
      moderation_action: actionTaken,
    } as unknown as Json,
  });

  revalidatePath("/admin");
  revalidatePath(`/p/${report.reported_slug}`);
  return { ok: true, message: "Profile moderation decision recorded." };
}
