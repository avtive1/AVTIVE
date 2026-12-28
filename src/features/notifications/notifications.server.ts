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

export type NotificationDispatchResult = {
  inAppSent: boolean;
  emailSent: boolean;
  emailMessageId?: string;
  emailError?: string;
  emailSkippedReason?:
    | "missing_admin_config"
    | "disabled_by_preference"
    | "provider_unconfigured"
    | "missing_recipient";
  inAppError?: string;
};

/**
 * Multi-channel notification dispatcher supporting independent In-App and Email
 * preferences per user (NTF.01–NTF.02). Uses server-only admin client cleanly,
 * returns structured delivery outcomes (never silently swallowing errors), and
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
  emailHtml?: string;
  skipInApp?: boolean;
}): Promise<NotificationDispatchResult> {
  if (!isServerSupabaseAdminConfigured()) {
    console.warn("[notifications] admin client unconfigured; skipping dispatch", {
      type: options.type,
      category: options.category,
    });
    return {
      inAppSent: false,
      emailSent: false,
      emailSkippedReason: "missing_admin_config",
    };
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
    let emailMessageId: string | undefined;
    let emailError: string | undefined;
    let emailSkippedReason: NotificationDispatchResult["emailSkippedReason"];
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
        console.error("[notifications] in-app insert failed", {
          type: options.type,
          error: error.message,
        });
      }
    }

    if (!emailEnabled) {
      emailSkippedReason = "disabled_by_preference";
    } else if (!isEmailProviderConfigured()) {
      emailSkippedReason = "provider_unconfigured";
      console.warn("[notifications] email provider unconfigured", {
        type: options.type,
        category: options.category,
      });
    } else {
      const { data: authUser, error: userErr } = await admin.auth.admin.getUserById(
        options.userId
      );
      const email = authUser?.user?.email?.trim();
      if (userErr || !email) {
        emailSkippedReason = "missing_recipient";
        console.warn("[notifications] recipient email unavailable", {
          type: options.type,
          hasUserError: Boolean(userErr),
        });
      } else {
        const res = await sendTransactionalEmail({
          to: [email],
          subject: options.emailSubject ?? `Avtive — ${options.title}`,
          text: options.emailText ?? options.body,
          ...(options.emailHtml ? { html: options.emailHtml } : {}),
        });
        if (res.ok) {
          emailSent = true;
          emailMessageId = res.messageId;
          console.info("[notifications] email dispatched", {
            type: options.type,
            messageId: res.messageId,
          });
        } else {
          emailError = res.error;
          console.error("[notifications] email delivery failed", {
            type: options.type,
            unconfigured: res.unconfigured,
            error: res.error,
          });
        }
      }
    }

    return {
      inAppSent,
      emailSent,
      ...(emailMessageId ? { emailMessageId } : {}),
      ...(emailError ? { emailError } : {}),
      ...(emailSkippedReason ? { emailSkippedReason } : {}),
      ...(inAppError ? { inAppError } : {}),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown_error";
    console.error("[notifications] unexpected dispatch exception", {
      type: options.type,
      error: message,
    });
    return {
      inAppSent: false,
      emailSent: false,
      emailError: message,
      inAppError: message,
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
