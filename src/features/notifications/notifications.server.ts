import { isServerSupabaseAdminConfigured } from "@/lib/env";
import {
  isEmailProviderConfigured,
  sendTransactionalEmail,
} from "@/lib/providers/email";
import { createAdminClient } from "@/lib/supabase/admin";

export type NotificationCategory = "workspace" | "networking";

export type NotificationEventType =
  | "lead_captured"
  | "connection_responded"
  | "personal_reminder"
  | "pending_connection_reminder"
  | "follow_up_status"
  | "workspace_member_joined"
  | "workspace_member_removed"
  | "workspace_role_changed"
  | "workspace_deactivated"
  | "workspace_reactivated"
  | "workspace_ownership_transferred"
  | "viewer_access_revoked"
  | "contact_info_updated"
  | "recommendation_submitted"
  | "recommendation_approved"
  | "verification_updated"
  | "commitment_reminder";

/**
 * Multi-channel notification dispatcher supporting independent In-App and Email
 * preferences per user (NTF.01–NTF.02). Uses server-only admin client cleanly and
 * never fakes email delivery when Resend is unconfigured.
 */
export async function dispatchUserNotification(options: {
  userId: string;
  category: NotificationCategory;
  type: NotificationEventType;
  title: string;
  body: string;
  connectionId?: string | null;
  emailSubject?: string;
  emailText?: string;
  skipInApp?: boolean;
}): Promise<{ inAppSent: boolean; emailSent: boolean; inAppError?: string }> {
  if (!isServerSupabaseAdminConfigured()) {
    return { inAppSent: false, emailSent: false };
  }

  try {
    const admin = createAdminClient();
    const { data: prefs } = await admin
      .from("notification_preferences")
      .select(
        "in_app_enabled, email_enabled, workspace_events_in_app, workspace_events_email, networking_events_in_app, networking_events_email"
      )
      .eq("user_id", options.userId)
      .maybeSingle();

    const inAppEnabled =
      !options.skipInApp &&
      (prefs?.in_app_enabled ?? true) &&
      (options.category === "workspace"
        ? (prefs?.workspace_events_in_app ?? true)
        : (prefs?.networking_events_in_app ?? true));

    const emailEnabled =
      (prefs?.email_enabled ?? true) &&
      (options.category === "workspace"
        ? (prefs?.workspace_events_email ?? true)
        : (prefs?.networking_events_email ?? true));

    let inAppSent = false;
    let emailSent = false;
    let inAppError: string | undefined;

    if (inAppEnabled) {
      const { error } = await admin.from("notifications").insert({
        user_id: options.userId,
        type: options.type,
        title: options.title,
        body: options.body,
        connection_id: options.connectionId ?? null,
      });
      inAppSent = !error;
      if (error) {
        inAppError = error.message;
      }
    }

    if (emailEnabled && isEmailProviderConfigured()) {
      const { data: authUser } = await admin.auth.admin.getUserById(
        options.userId
      );
      const email = authUser?.user?.email?.trim();
      if (email) {
        const res = await sendTransactionalEmail({
          to: [email],
          subject: options.emailSubject ?? `Avtive — ${options.title}`,
          text: options.emailText ?? options.body,
        }).catch(() => ({ ok: false as const }));
        emailSent = res.ok;
      }
    }

    return { inAppSent, emailSent, ...(inAppError ? { inAppError } : {}) };
  } catch (err) {
    return {
      inAppSent: false,
      emailSent: false,
      inAppError: err instanceof Error ? err.message : undefined,
    };
  }
}

/**
 * Notifies all members of a specific workspace (strictly bounded to that workspace's
 * member roster, optionally excluding the actor).
 */
export async function dispatchWorkspaceMembersNotification(options: {
  workspaceId: string;
  excludeUserId?: string;
  type: NotificationEventType;
  title: string;
  body: string;
}): Promise<number> {
  if (!isServerSupabaseAdminConfigured()) return 0;

  try {
    const admin = createAdminClient();
    const { data: members } = await admin
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", options.workspaceId);

    const recipients = (members ?? [])
      .map((m) => m.user_id)
      .filter((id) => id && id !== options.excludeUserId);

    await Promise.all(
      recipients.map((uid) =>
        dispatchUserNotification({
          userId: uid,
          category: "workspace",
          type: options.type,
          title: options.title,
          body: options.body,
        })
      )
    );

    return recipients.length;
  } catch {
    return 0;
  }
}
