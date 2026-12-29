"use server";

import { revalidatePath } from "next/cache";
import { buildConnectionAcceptedContactEmail } from "@/features/notifications/connection-emails";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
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
import type { Json } from "@/types/database.types";
import {
  cancelScheduledJobSchema,
  connectionStatusUpdateSchema,
  followUpEmailSchema,
  followUpMessageSchema,
  leadCaptureConfigSchema,
  schedulePendingReminderSchema,
  type FollowUpEmailInput,
  type FollowUpMessageInput,
  type LeadCaptureConfigInput,
} from "./leads.schemas";

export type LeadsActionResult = {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string[]>;
};

function formatSchemaMissingNotice(error: { code?: string; message?: string }): string | null {
  if (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.message?.includes("schema cache")
  ) {
    return "Lead management and scheduling tables are not available yet. Please try again after database setup completes.";
  }
  return null;
}

/**
 * Persists workspace-scoped Lead Capture form settings (PDF Pages 30, 44, 48).
 * Enforces workspace permissions and never overwrites personal settings from an additional workspace.
 */
export async function saveLeadCaptureConfigAction(
  input: LeadCaptureConfigInput
): Promise<LeadsActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = leadCaptureConfigSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review the Lead Capture form settings.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    !hasModulePermission({
      role: wsCtx.role,
      isPersonal: wsCtx.isPersonal,
      module: "follow_ups",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to edit Lead Capture settings in this workspace.",
    };
  }

  const normalizedFields = parsed.data.fields.map((field, index) => ({
    ...field,
    order: index,
  }));

  const lookup = wsCtx.workspaceId
    ? await supabase
        .from("lead_capture_configs")
        .select("id")
        .eq("workspace_id", wsCtx.workspaceId)
        .maybeSingle()
    : await supabase
        .from("lead_capture_configs")
        .select("id")
        .eq("user_id", user.id)
        .is("workspace_id", null)
        .maybeSingle();

  const payload = {
    enabled: parsed.data.enabled,
    header_text: parsed.data.headerText,
    disclaimer_text: parsed.data.disclaimerText,
    button_text: parsed.data.buttonText,
    fields: normalizedFields as unknown as Json,
    updated_at: new Date().toISOString(),
  };

  let error = null;
  if (lookup.error?.code === "42703" && !wsCtx.workspaceId) {
    const legacy = await supabase.from("lead_capture_configs").upsert(
      { user_id: user.id, ...payload },
      { onConflict: "user_id" }
    );
    error = legacy.error;
  } else if (lookup.data?.id) {
    const res = await supabase
      .from("lead_capture_configs")
      .update(payload)
      .eq("id", lookup.data.id);
    error = res.error;
  } else {
    const res = await supabase.from("lead_capture_configs").insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      ...payload,
    });
    error = res.error;
  }

  if (error) {
    return {
      ok: false,
      message: formatSchemaMissingNotice(error) ?? error.message,
    };
  }

  revalidatePath("/leads/capture");
  return { ok: true, message: "Workspace Lead Capture form settings saved." };
}

/**
 * Persists workspace-scoped Follow Up Message configuration (PDF Page 16)
 * and synchronizes required Lead Capture fields for the selected channel.
 */
const V1_FOLLOW_UP_COMING_SOON = true;

export async function saveFollowUpMessageAction(
  input: FollowUpMessageInput
): Promise<LeadsActionResult> {
  if (V1_FOLLOW_UP_COMING_SOON) {
    return {
      ok: false,
      message: "Message templates are coming soon and unavailable in V1.",
    };
  }
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = followUpMessageSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Please review your Follow Up Message fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    !hasModulePermission({
      role: wsCtx.role,
      isPersonal: wsCtx.isPersonal,
      module: "follow_ups",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to edit Follow-up settings in this workspace.",
    };
  }

  const lookup = wsCtx.workspaceId
    ? await supabase
        .from("follow_up_configs")
        .select("id")
        .eq("workspace_id", wsCtx.workspaceId)
        .maybeSingle()
    : await supabase
        .from("follow_up_configs")
        .select("id")
        .eq("user_id", user.id)
        .is("workspace_id", null)
        .maybeSingle();

  const payload = {
    message_enabled: parsed.data.messageEnabled,
    message_platform: parsed.data.messagePlatform,
    message_from_header: parsed.data.messageFromHeader,
    message_body: parsed.data.messageBody,
    message_cta: parsed.data.messageCta,
    message_delay_minutes: parsed.data.messageDelayMinutes,
    message_extra_fields: parsed.data.messageExtraFields as unknown as Json,
    updated_at: new Date().toISOString(),
  };

  let error = null;
  if (lookup.error?.code === "42703" && !wsCtx.workspaceId) {
    const legacy = await supabase.from("follow_up_configs").upsert(
      { user_id: user.id, ...payload },
      { onConflict: "user_id" }
    );
    error = legacy.error;
  } else if (lookup.data?.id) {
    const res = await supabase
      .from("follow_up_configs")
      .update(payload)
      .eq("id", lookup.data.id);
    error = res.error;
  } else {
    const res = await supabase.from("follow_up_configs").insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      ...payload,
    });
    error = res.error;
  }

  if (error) {
    return {
      ok: false,
      message: formatSchemaMissingNotice(error) ?? error.message,
    };
  }

  revalidatePath("/leads/follow-up");
  revalidatePath("/leads/capture");
  return { ok: true, message: "Workspace follow-up message configuration saved." };
}

/**
 * Persists workspace-scoped Follow Up Email configuration including attachments (PDF Page 53).
 */
export async function saveFollowUpEmailAction(
  input: FollowUpEmailInput
): Promise<LeadsActionResult> {
  if (V1_FOLLOW_UP_COMING_SOON) {
    return {
      ok: false,
      message: "Follow-up emails are coming soon and unavailable in V1.",
    };
  }
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = followUpEmailSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Please review your Follow Up Email fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    !hasModulePermission({
      role: wsCtx.role,
      isPersonal: wsCtx.isPersonal,
      module: "follow_ups",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to edit Follow-up Email settings in this workspace.",
    };
  }

  const lookup = wsCtx.workspaceId
    ? await supabase
        .from("follow_up_configs")
        .select("id")
        .eq("workspace_id", wsCtx.workspaceId)
        .maybeSingle()
    : await supabase
        .from("follow_up_configs")
        .select("id")
        .eq("user_id", user.id)
        .is("workspace_id", null)
        .maybeSingle();

  const payload = {
    email_enabled: parsed.data.emailEnabled,
    email_to: parsed.data.emailTo,
    email_cc: parsed.data.emailCc,
    email_subject: parsed.data.emailSubject,
    email_body: parsed.data.emailBody,
    email_delay_minutes: parsed.data.emailDelayMinutes,
    email_extra_fields: parsed.data.emailExtraFields as unknown as Json,
    email_attachments: (parsed.data.emailAttachments ?? []) as unknown as Json,
    updated_at: new Date().toISOString(),
  };

  let error = null;
  if (lookup.error?.code === "42703" && !wsCtx.workspaceId) {
    const legacy = await supabase.from("follow_up_configs").upsert(
      {
        user_id: user.id,
        email_enabled: payload.email_enabled,
        email_to: payload.email_to,
        email_cc: payload.email_cc,
        email_subject: payload.email_subject,
        email_body: payload.email_body,
        email_delay_minutes: payload.email_delay_minutes,
        email_extra_fields: payload.email_extra_fields,
      },
      { onConflict: "user_id" }
    );
    error = legacy.error;
  } else if (lookup.data?.id) {
    const res = await supabase
      .from("follow_up_configs")
      .update(payload)
      .eq("id", lookup.data.id);
    error = res.error;
  } else {
    const res = await supabase.from("follow_up_configs").insert({
      user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      ...payload,
    });
    error = res.error;
  }

  if (error) {
    return {
      ok: false,
      message: formatSchemaMissingNotice(error) ?? error.message,
    };
  }

  revalidatePath("/leads/follow-up-email");
  revalidatePath("/leads/capture");
  return { ok: true, message: "Workspace follow-up email configuration saved." };
}

/**
 * Updates an authenticated owner's connection status (`pending` | `accepted` | `rejected`).
 * Enforces workspace role & Manager department boundaries and synchronizes any linked
 * `contacts` record (without deleting history) while cancelling pending follow-ups on rejection.
 */
export async function updateConnectionStatusAction(input: {
  connectionId: string;
  status: "pending" | "accepted" | "rejected";
}): Promise<LeadsActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = connectionStatusUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid connection update.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "contacts",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
      viewerShares: wsCtx.viewerShares,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to update connections in this workspace.",
    };
  }

  const connLookup = supabase
    .from("connections")
    .select(
      "id, user_id, workspace_id, department_name, status, contact_name, contact_email, source"
    )
    .eq("id", parsed.data.connectionId);

  const { data: existingConn } = wsCtx.workspaceId
    ? await connLookup.eq("workspace_id", wsCtx.workspaceId).maybeSingle()
    : await connLookup.eq("user_id", user.id).is("workspace_id", null).maybeSingle();

  if (!existingConn) {
    return { ok: false, message: "Connection not found in your active workspace." };
  }

  if (wsCtx.workspaceId) {
    if (wsCtx.role === "member" && existingConn.user_id !== user.id) {
      return {
        ok: false,
        message: "Members can only update their own workspace connections.",
      };
    }

    if (
      wsCtx.role === "manager" &&
      existingConn.user_id !== user.id &&
      ((existingConn.department_name ?? "").trim().toLowerCase() !==
        (wsCtx.departmentName ?? "").trim().toLowerCase() ||
        !(wsCtx.departmentName ?? "").trim())
    ) {
      return {
        ok: false,
        message:
          "Managers can only update connections within their assigned department.",
      };
    }
  }

  const isPendingToAccepted =
    existingConn.status === "pending" && parsed.data.status === "accepted";

  const now = new Date().toISOString();
  let updateConn = supabase
    .from("connections")
    .update({
      status: parsed.data.status,
      responded_at: parsed.data.status === "pending" ? null : now,
      ...(parsed.data.status === "rejected"
        ? { follow_up_status: "cancelled" }
        : {}),
      updated_at: now,
    })
    .eq("id", parsed.data.connectionId);

  // Guard pending -> accepted atomically so concurrent clicks cannot send duplicate emails
  if (isPendingToAccepted) {
    updateConn = updateConn.eq("status", "pending");
  }

  const updateRes = wsCtx.workspaceId
    ? await updateConn.eq("workspace_id", wsCtx.workspaceId).select("id")
    : await updateConn
        .eq("user_id", user.id)
        .is("workspace_id", null)
        .select("id");

  if (updateRes.error) {
    return {
      ok: false,
      message: formatSchemaMissingNotice(updateRes.error) ?? updateRes.error.message,
    };
  }

  const didTransitionToAccepted =
    isPendingToAccepted &&
    Array.isArray(updateRes.data) &&
    updateRes.data.length > 0;

  // Keep any linked contact record synchronized without deleting either record
  const contactSyncPatch =
    parsed.data.status === "rejected"
      ? {
          is_disconnected: true,
          disconnected_at: now,
          updated_at: now,
        }
      : {
          is_disconnected: false,
          disconnected_at: null,
          ...(parsed.data.status === "accepted"
            ? { relationship_type: "confirmed_avtive_connection" }
            : {}),
          updated_at: now,
        };

  const contactSync = supabase
    .from("contacts")
    .update(contactSyncPatch)
    .eq("connection_id", parsed.data.connectionId);

  await (wsCtx.workspaceId
    ? contactSync.eq("workspace_id", wsCtx.workspaceId)
    : contactSync.eq("user_id", user.id).is("workspace_id", null));

  if (parsed.data.status === "rejected") {
    await Promise.all([
      supabase
        .from("scheduled_jobs")
        .update({ status: "cancelled", updated_at: now })
        .eq("connection_id", parsed.data.connectionId)
        .eq("status", "pending"),
      supabase
        .from("reminders")
        .update({ status: "cancelled", updated_at: now })
        .eq("connection_id", parsed.data.connectionId)
        .eq("status", "scheduled"),
    ]);
  }

  let emailNote = "";
  if (didTransitionToAccepted) {
    let recipientEmail = (existingConn.contact_email ?? "").trim().toLowerCase();
    let communicationConsent = true;

    const subClient = isServerSupabaseAdminConfigured()
      ? createAdminClient()
      : supabase;
    const { data: subRow } = await subClient
      .from("lead_submissions")
      .select("visitor_email, communication_consent, opted_out_at")
      .eq("connection_id", existingConn.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (subRow) {
      if (!recipientEmail && subRow.visitor_email?.trim()) {
        recipientEmail = subRow.visitor_email.trim().toLowerCase();
      }
      if (subRow.communication_consent === false || subRow.opted_out_at) {
        communicationConsent = false;
      }
    }

    // Mirror accepted connection atomically/idempotently to Person B's personal account
    // when the submitter has an existing Avtive account.
    if (recipientEmail && isServerSupabaseAdminConfigured()) {
      await mirrorAcceptedConnectionToSubmitter({
        ownerUserId: existingConn.user_id,
        ownerWorkspaceId: wsCtx.workspaceId ?? null,
        ownerConnectionId: existingConn.id,
        ownerFallbackName:
          (typeof user.user_metadata?.full_name === "string" &&
            user.user_metadata.full_name.trim()) ||
          "An Avtive member",
        source: existingConn.source || "share",
        recipientEmail,
        acceptedAt: now,
      });
    }

    if (!recipientEmail) {
      console.info("[leads/accept] acceptance email skipped: no contact email", {
        connectionId: existingConn.id,
      });
    } else if (!communicationConsent) {
      console.info(
        "[leads/accept] acceptance email skipped: consent not granted",
        { connectionId: existingConn.id }
      );
    } else if (!isEmailProviderConfigured()) {
      console.warn(
        "[leads/accept] acceptance email skipped: provider unconfigured",
        { connectionId: existingConn.id }
      );
      emailNote = " Email delivery is not configured on the server.";
    } else {
      const [{ data: wsCardRow }, { data: profileRow }] = await Promise.all([
        wsCtx.workspaceId
          ? supabase
              .from("workspace_cards")
              .select("name, username_slug")
              .eq("workspace_id", wsCtx.workspaceId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from("profiles")
          .select("name, username_slug")
          .eq("id", existingConn.user_id)
          .maybeSingle(),
      ]);

      const ownerName =
        wsCardRow?.name?.trim() ||
        profileRow?.name?.trim() ||
        (typeof user.user_metadata?.full_name === "string" &&
          user.user_metadata.full_name.trim()) ||
        "An Avtive member";
      const publicSlug =
        wsCardRow?.username_slug?.trim() ||
        profileRow?.username_slug?.trim() ||
        null;

      const siteUrl = await resolveRequestSiteUrl();
      const emailPayload = buildConnectionAcceptedContactEmail({
        contactName: existingConn.contact_name || "there",
        ownerName,
        publicSlug,
        siteUrl,
      });

      const sendRes = await sendTransactionalEmail({
        to: [recipientEmail],
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (sendRes.ok) {
        console.info("[leads/accept] acceptance email dispatched", {
          connectionId: existingConn.id,
          messageId: sendRes.messageId,
        });
        emailNote = " Acceptance email sent.";
      } else {
        console.error("[leads/accept] acceptance email delivery failed", {
          connectionId: existingConn.id,
          unconfigured: sendRes.unconfigured,
          error: sendRes.error,
        });
        emailNote = " Acceptance email could not be delivered right now.";
      }
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/contacts");
  revalidatePath("/dashboard/reminders");
  return {
    ok: true,
    message: `Connection marked as ${parsed.data.status}.${emailNote}`,
  };
}

/**
 * Atomically/idempotently mirrors a newly accepted connection from Person A's
 * account into Person B's personal account (`connections` + `contacts` + in-app
 * notification) when Person B already has an Avtive account matching `recipientEmail`.
 * Never throws so Person A's acceptance succeeds cleanly even if mirroring encounters
 * a transient lookup error.
 */
async function mirrorAcceptedConnectionToSubmitter(params: {
  ownerUserId: string;
  ownerWorkspaceId: string | null;
  ownerConnectionId: string;
  ownerFallbackName: string;
  source: string;
  recipientEmail: string;
  acceptedAt: string;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    const normalizedEmail = params.recipientEmail.trim().toLowerCase();
    if (!normalizedEmail) return;

    // Resolve submitter Avtive user ID via contact_information first, then auth users fallback
    let submitterUserId: string | null = null;
    const { data: contactInfoMatch } = await admin
      .from("contact_information")
      .select("user_id")
      .ilike("email", normalizedEmail)
      .limit(1)
      .maybeSingle();

    if (contactInfoMatch?.user_id) {
      submitterUserId = contactInfoMatch.user_id;
    } else {
      const { data: usersPage } = await admin.auth.admin.listUsers({
        page: 1,
        perPage: 200,
      });
      const authMatch = usersPage?.users?.find(
        (u) => (u.email ?? "").trim().toLowerCase() === normalizedEmail
      );
      if (authMatch?.id) {
        submitterUserId = authMatch.id;
      }
    }

    if (!submitterUserId || submitterUserId === params.ownerUserId) {
      return;
    }

    // Link Person A's existing contact row with Person B's Avtive user ID
    await admin
      .from("contacts")
      .update({
        matched_avtive_user_id: submitterUserId,
        relationship_type: "confirmed_avtive_connection",
        updated_at: params.acceptedAt,
      })
      .eq("connection_id", params.ownerConnectionId);

    // Load Person A's public card details for the reciprocal entry
    const [wsCardRes, profileRes, ownerContactRes] = await Promise.all([
      params.ownerWorkspaceId
        ? admin
            .from("workspace_cards")
            .select(
              "name, title, organization, location, username_slug, contact_email, contact_phone, contact_website"
            )
            .eq("workspace_id", params.ownerWorkspaceId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      admin
        .from("profiles")
        .select("name, title, organization, location, username_slug")
        .eq("id", params.ownerUserId)
        .maybeSingle(),
      admin
        .from("contact_information")
        .select("email, phone, website")
        .eq("user_id", params.ownerUserId)
        .maybeSingle(),
    ]);

    const wsCard = wsCardRes.data;
    const profile = profileRes.data;
    const ownerContact = ownerContactRes.data;

    const ownerName =
      wsCard?.name?.trim() ||
      profile?.name?.trim() ||
      params.ownerFallbackName;
    const ownerTitle = wsCard?.title?.trim() || profile?.title?.trim() || null;
    const ownerCompany =
      wsCard?.organization?.trim() || profile?.organization?.trim() || null;
    const ownerLocation =
      wsCard?.location?.trim() || profile?.location?.trim() || null;
    const ownerHandle =
      wsCard?.username_slug?.trim() || profile?.username_slug?.trim() || null;
    const ownerEmail =
      wsCard?.contact_email?.trim() || ownerContact?.email?.trim() || null;
    const ownerPhone =
      wsCard?.contact_phone?.trim() || ownerContact?.phone?.trim() || null;
    const ownerWebsite =
      wsCard?.contact_website?.trim() || ownerContact?.website?.trim() || null;

    // Idempotent reciprocal connection keyed by `mirror:<ownerConnectionId>`
    const dedupeKey = `mirror:${params.ownerConnectionId}`;
    const { data: existingMirrorConn } = await admin
      .from("connections")
      .select("id")
      .eq("user_id", submitterUserId)
      .is("workspace_id", null)
      .eq("dedupe_key", dedupeKey)
      .maybeSingle();

    let reciprocalConnectionId = existingMirrorConn?.id ?? null;

    if (!reciprocalConnectionId) {
      const { data: insertedConn, error: insertConnErr } = await admin
        .from("connections")
        .insert({
          user_id: submitterUserId,
          workspace_id: null,
          contact_name: ownerName,
          contact_title: ownerTitle,
          contact_company: ownerCompany,
          contact_email: ownerEmail,
          contact_phone: ownerPhone,
          contact_website: ownerWebsite,
          contact_handle: ownerHandle,
          location: ownerLocation,
          source: params.source,
          status: "accepted",
          follow_up_status: "none",
          dedupe_key: dedupeKey,
          meeting_at: params.acceptedAt,
          responded_at: params.acceptedAt,
          updated_at: params.acceptedAt,
        })
        .select("id")
        .maybeSingle();

      if (insertConnErr) {
        console.warn("[leads/accept] reciprocal connection insert skipped", {
          ownerConnectionId: params.ownerConnectionId,
          code: insertConnErr.code,
        });
      } else {
        reciprocalConnectionId = insertedConn?.id ?? null;
      }
    }

    // Idempotent reciprocal contact entry for Person B
    const { data: existingMirrorContact } = await admin
      .from("contacts")
      .select("id")
      .eq("user_id", submitterUserId)
      .is("workspace_id", null)
      .eq("matched_avtive_user_id", params.ownerUserId)
      .limit(1)
      .maybeSingle();

    if (existingMirrorContact?.id) {
      await admin
        .from("contacts")
        .update({
          connection_id: reciprocalConnectionId,
          relationship_type: "confirmed_avtive_connection",
          is_disconnected: false,
          disconnected_at: null,
          updated_at: params.acceptedAt,
        })
        .eq("id", existingMirrorContact.id);
    } else {
      await admin.from("contacts").insert({
        user_id: submitterUserId,
        workspace_id: null,
        connection_id: reciprocalConnectionId,
        matched_avtive_user_id: params.ownerUserId,
        relationship_type: "confirmed_avtive_connection",
        full_name: ownerName,
        title: ownerTitle,
        company: ownerCompany,
        email: ownerEmail,
        phone: ownerPhone,
        website: ownerWebsite,
        handle: ownerHandle,
        location: ownerLocation,
        source: params.source,
        is_disconnected: false,
        updated_at: params.acceptedAt,
      });
    }

    // Insert in-app notification for Person B without dispatching a duplicate email
    const { data: prefs } = await admin
      .from("notification_preferences")
      .select("in_app_enabled, networking_events_in_app")
      .eq("user_id", submitterUserId)
      .maybeSingle();

    const inAppAllowed =
      (prefs?.in_app_enabled ?? true) &&
      (prefs?.networking_events_in_app ?? true);

    if (inAppAllowed) {
      await admin.from("notifications").insert({
        user_id: submitterUserId,
        type: "connection_responded",
        title: "Connection Accepted",
        body: `${ownerName} accepted your connection request. They are now in your Contacts.`,
        connection_id: reciprocalConnectionId,
      });
    }
  } catch (err) {
    console.error("[leads/accept] mirror accepted connection failed", {
      ownerConnectionId: params.ownerConnectionId,
      message: err instanceof Error ? err.message : "unknown_error",
    });
  }
}

/**
 * Schedules (or deduplicates) a persistent pending-connection reminder in `reminders` + `scheduled_jobs`.
 */
export async function schedulePendingReminderAction(input: {
  connectionId: string;
  delayMinutes?: number;
}): Promise<LeadsActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = schedulePendingReminderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid reminder request.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const { data: connection, error: connErr } = await supabase
    .from("connections")
    .select("id, contact_name, status, workspace_id")
    .eq("id", parsed.data.connectionId)
    .maybeSingle();

  if (connErr) {
    return {
      ok: false,
      message: formatSchemaMissingNotice(connErr) ?? connErr.message,
    };
  }

  if (!connection) {
    return { ok: false, message: "Connection record was not found." };
  }

  if (connection.status !== "pending") {
    return {
      ok: false,
      message: "Reminders can only be scheduled for pending connections.",
    };
  }

  const { data: settings } = await supabase
    .from("user_settings")
    .select("pending_connection_reminder_delay_minutes")
    .eq("user_id", user.id)
    .maybeSingle();

  const delayMinutes = Math.max(
    5,
    Math.min(
      10080,
      parsed.data.delayMinutes ?? settings?.pending_connection_reminder_delay_minutes ?? 30
    )
  );
  const remindAt = new Date(Date.now() + delayMinutes * 60 * 1000).toISOString();

  const { data: existingReminder } = await supabase
    .from("reminders")
    .select("id")
    .eq("user_id", user.id)
    .eq("connection_id", connection.id)
    .eq("reminder_type", "pending_connection")
    .eq("status", "scheduled")
    .maybeSingle();

  if (existingReminder) {
    const { error: remUpdateErr } = await supabase
      .from("reminders")
      .update({ remind_at: remindAt })
      .eq("id", existingReminder.id)
      .eq("user_id", user.id);

    if (remUpdateErr) {
      return {
        ok: false,
        message: formatSchemaMissingNotice(remUpdateErr) ?? remUpdateErr.message,
      };
    }

    const { error: jobUpdateErr } = await supabase
      .from("scheduled_jobs")
      .update({ scheduled_for: remindAt })
      .eq("reminder_id", existingReminder.id)
      .eq("user_id", user.id)
      .eq("status", "pending");

    if (jobUpdateErr) {
      return {
        ok: false,
        message: formatSchemaMissingNotice(jobUpdateErr) ?? jobUpdateErr.message,
      };
    }

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/reminders");
    return {
      ok: true,
      message: `Updated pending reminder for ${connection.contact_name} (+${delayMinutes} min).`,
    };
  }

  const { data: insertedReminder, error: remError } = await supabase
    .from("reminders")
    .insert({
      user_id: user.id,
      ...(connection.workspace_id ? { workspace_id: connection.workspace_id } : {}),
      reminder_type: "pending_connection",
      connection_id: connection.id,
      person_name: connection.contact_name,
      title: `Pending connection with ${connection.contact_name}`,
      remind_at: remindAt,
      status: "scheduled",
    })
    .select("id")
    .single();

  if (remError || !insertedReminder) {
    return {
      ok: false,
      message: remError
        ? formatSchemaMissingNotice(remError) ?? remError.message
        : "Could not schedule reminder.",
    };
  }

  const { error: jobError } = await supabase.from("scheduled_jobs").upsert(
    {
      user_id: user.id,
      workspace_id: connection.workspace_id ?? null,
      job_type: "pending_connection_reminder",
      connection_id: connection.id,
      reminder_id: insertedReminder.id,
      idempotency_key: `pending-rem:${connection.id}:${insertedReminder.id}`,
      scheduled_for: remindAt,
      status: "pending",
      payload: {
        person_name: connection.contact_name,
        connection_id: connection.id,
        reminder_id: insertedReminder.id,
      },
    },
    { onConflict: "idempotency_key" }
  );

  if (jobError) {
    await supabase
      .from("reminders")
      .delete()
      .eq("id", insertedReminder.id)
      .eq("user_id", user.id);

    return {
      ok: false,
      message: formatSchemaMissingNotice(jobError) ?? jobError.message,
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/reminders");
  return {
    ok: true,
    message: `Reminder scheduled for ${connection.contact_name} in ${delayMinutes} minutes.`,
  };
}

/**
 * Cancels a single pending follow-up job for the authenticated user.
 */
export async function cancelScheduledJobAction(
  jobId: string
): Promise<LeadsActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsedJobId = cancelScheduledJobSchema.safeParse(jobId);
  if (!parsedJobId.success) {
    return { ok: false, message: "Invalid scheduled job ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  let cancelQuery = supabase
    .from("scheduled_jobs")
    .update({
      status: "cancelled",
      processed_at: new Date().toISOString(),
    })
    .eq("id", parsedJobId.data)
    .eq("status", "pending");

  cancelQuery = wsCtx.workspaceId
    ? cancelQuery.eq("workspace_id", wsCtx.workspaceId)
    : cancelQuery.eq("user_id", user.id).is("workspace_id", null);

  const { error } = await cancelQuery;

  if (error) {
    return {
      ok: false,
      message: formatSchemaMissingNotice(error) ?? error.message,
    };
  }

  revalidatePath("/leads/follow-up");
  revalidatePath("/leads/follow-up-email");
  return { ok: true, message: "Scheduled follow-up cancelled." };
}
