import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { resolveRequestSiteUrl } from "@/lib/site-url";
import { isEmailProviderConfigured } from "@/lib/providers/email";
import { isMessagingProviderConfigured } from "@/lib/providers/messaging";
import { createClient } from "@/lib/supabase/server";
import {
  createDefaultFollowUpConfig,
  createDefaultLeadCaptureConfig,
  parseLeadCaptureFields,
  type ConnectionRecord,
  type ConnectionSource,
  type ConnectionStatus,
  type FollowUpConfig,
  type FollowUpDeliveryStatus,
  type FollowUpPlatform,
  type LeadCaptureConfig,
  type ProviderAvailability,
  type ScheduledJobSummary,
} from "./leads.types";

export type LeadsWorkspaceBundle = {
  profile: UserProfileBundle;
  publicProfileUrl: string;
  leadCapture: LeadCaptureConfig;
  followUp: FollowUpConfig;
  scheduledJobs: ScheduledJobSummary[];
  recentConnectionsCount: number;
  tablesReady: boolean;
  providers: ProviderAvailability;
};

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.message?.includes("schema cache") === true
  );
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

export function getProviderAvailability(): ProviderAvailability {
  return {
    emailConfigured: isEmailProviderConfigured(),
    emailProvider: "Resend",
    messagingConfigured: isMessagingProviderConfigured("whatsapp"),
    messagingProvider: "WhatsApp Cloud API",
    cronConfigured: Boolean(process.env.CRON_SECRET?.trim()),
  };
}

/**
 * Loads the authenticated user's Lead Capture config, Follow Up Message/Email config,
 * scheduled follow-up jobs, and provider availability.
 */
export async function getLeadsWorkspaceBundle(): Promise<LeadsWorkspaceBundle> {
  const profile = await getFullUserProfile();
  const supabase = await createClient();

  const siteUrl = await resolveRequestSiteUrl();
  const publicProfileUrl = `${siteUrl}/p/${encodeURIComponent(profile.card.usernameSlug)}`;

  const defaultCapture = createDefaultLeadCaptureConfig(profile.card.name);
  const defaultFollowUp = createDefaultFollowUpConfig(profile.card.name);

  const [captureRes, followUpRes, jobsRes, connectionsCountRes] =
    await Promise.all([
      supabase
        .from("lead_capture_configs")
        .select("*")
        .eq("user_id", profile.userId)
        .maybeSingle(),
      supabase
        .from("follow_up_configs")
        .select("*")
        .eq("user_id", profile.userId)
        .maybeSingle(),
      supabase
        .from("scheduled_jobs")
        .select("id, job_type, connection_id, scheduled_for, status, last_error, payload")
        .eq("user_id", profile.userId)
        .in("job_type", ["follow_up_email", "follow_up_message"])
        .order("scheduled_for", { ascending: false })
        .limit(12),
      supabase
        .from("connections")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.userId),
    ]);

  const tablesReady =
    !isMissingTableError(captureRes.error) &&
    !isMissingTableError(followUpRes.error) &&
    !isMissingTableError(jobsRes.error);

  const captureRow = captureRes.data;
  const leadCapture: LeadCaptureConfig = captureRow
    ? {
      enabled: captureRow.enabled,
      headerText: captureRow.header_text || defaultCapture.headerText,
      disclaimerText:
        captureRow.disclaimer_text || defaultCapture.disclaimerText,
      buttonText: captureRow.button_text || defaultCapture.buttonText,
      fields: parseLeadCaptureFields(captureRow.fields),
    }
    : defaultCapture;

  const followUpRow = followUpRes.data;
  const rawPlatform = followUpRow?.message_platform;
  const messagePlatform: FollowUpPlatform =
    rawPlatform === "sms" || rawPlatform === "linkedin"
      ? rawPlatform
      : "whatsapp";

  const followUp: FollowUpConfig = followUpRow
    ? {
      messageEnabled: followUpRow.message_enabled,
      messagePlatform,
      messageFromHeader:
        followUpRow.message_from_header || profile.card.name,
      messageBody: followUpRow.message_body || defaultFollowUp.messageBody,
      messageCta: followUpRow.message_cta || defaultFollowUp.messageCta,
      messageDelayMinutes: followUpRow.message_delay_minutes ?? 0,
      messageExtraFields: parseStringArray(followUpRow.message_extra_fields),
      emailEnabled: followUpRow.email_enabled,
      emailTo: followUpRow.email_to || "{{lead_email}}",
      emailCc: followUpRow.email_cc || "",
      emailSubject:
        followUpRow.email_subject || defaultFollowUp.emailSubject,
      emailBody: followUpRow.email_body || defaultFollowUp.emailBody,
      emailDelayMinutes: followUpRow.email_delay_minutes ?? 0,
      emailExtraFields: parseStringArray(followUpRow.email_extra_fields),
    }
    : defaultFollowUp;

  const scheduledJobs: ScheduledJobSummary[] = (jobsRes.data ?? []).map((row) => {
    const payload =
      row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {};
    const recipientLabel =
      typeof payload.lead_name === "string" && payload.lead_name.trim()
        ? payload.lead_name.trim()
        : typeof payload.lead_email === "string" && payload.lead_email.trim()
          ? payload.lead_email.trim()
          : "New connection";

    return {
      id: row.id,
      jobType: row.job_type as ScheduledJobSummary["jobType"],
      connectionId: row.connection_id,
      scheduledFor: row.scheduled_for,
      status: row.status as ScheduledJobSummary["status"],
      lastError: row.last_error,
      recipientLabel,
    };
  });

  return {
    profile,
    publicProfileUrl,
    leadCapture,
    followUp,
    scheduledJobs,
    recentConnectionsCount: connectionsCountRes.count ?? 0,
    tablesReady,
    providers: getProviderAvailability(),
  };
}

/**
 * Loads authenticated user's connections scoped to the active workspace
 * (`workspaceId === null` for personal, UUID for shared/additional workspace)
 * and computes real Daily / Weekly / Monthly metrics.
 */
export async function getUserConnectionsAndMetrics(
  userId: string,
  workspaceId: string | null = null
): Promise<{
  connections: ConnectionRecord[];
  metrics: { daily: number; weekly: number; monthly: number };
  tablesReady: boolean;
}> {
  const supabase = await createClient();
  let query = supabase
    .from("connections")
    .select(
      "id, contact_name, contact_title, contact_company, contact_email, contact_phone, contact_website, contact_handle, location, meeting_at, source, status, follow_up_status, notes, responded_at, created_at"
    );

  if (workspaceId) {
    query = query.eq("workspace_id", workspaceId);
  } else {
    query = query.eq("user_id", userId).is("workspace_id", null);
  }

  let { data, error } = await query
    .order("meeting_at", { ascending: false })
    .limit(200);

  // Graceful fallback if additive workspace_id or contact_handle migrations are not yet pushed
  if (
    error &&
    (error.code === "42703" ||
      error.message?.includes("contact_handle") ||
      error.message?.includes("workspace_id"))
  ) {
    if (workspaceId && error.message?.includes("workspace_id")) {
      return {
        connections: [],
        metrics: { daily: 0, weekly: 0, monthly: 0 },
        tablesReady: true,
      };
    }
    const fallback = await supabase
      .from("connections")
      .select(
        "id, contact_name, contact_title, contact_company, contact_email, contact_phone, contact_website, location, meeting_at, source, status, follow_up_status, notes, responded_at, created_at"
      )
      .eq("user_id", userId)
      .order("meeting_at", { ascending: false })
      .limit(200);
    error = fallback.error;
    data = fallback.data
      ? fallback.data.map((row) => ({ ...row, contact_handle: null }))
      : null;
  }

  if (error) {
    return {
      connections: [],
      metrics: { daily: 0, weekly: 0, monthly: 0 },
      tablesReady: !isMissingTableError(error),
    };
  }

  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const monthAgo = now - 30 * 24 * 60 * 60 * 1000;

  let fallbackDaily = 0;
  let fallbackWeekly = 0;
  let fallbackMonthly = 0;

  const connections: ConnectionRecord[] = (data ?? []).map((row) => {
    const ts = Date.parse(row.meeting_at || row.created_at);
    if (!Number.isNaN(ts)) {
      if (ts >= dayAgo) fallbackDaily += 1;
      if (ts >= weekAgo) fallbackWeekly += 1;
      if (ts >= monthAgo) fallbackMonthly += 1;
    }

    return {
      id: row.id,
      contactName: row.contact_name,
      contactTitle: row.contact_title,
      contactCompany: row.contact_company,
      contactEmail: row.contact_email,
      contactPhone: row.contact_phone,
      contactWebsite: row.contact_website,
      contactHandle: row.contact_handle ?? null,
      location: row.location,
      meetingAt: row.meeting_at,
      source: row.source as ConnectionSource,
      status: row.status as ConnectionStatus,
      followUpStatus: row.follow_up_status as FollowUpDeliveryStatus,
      notes: row.notes,
      respondedAt: row.responded_at,
      createdAt: row.created_at,
    };
  });

  // Compute exact period metrics across all user connections when the 200-row UI slice is saturated
  let daily = fallbackDaily;
  let weekly = fallbackWeekly;
  let monthly = fallbackMonthly;

  if ((data?.length ?? 0) >= 200) {
    const [dailyCountRes, weeklyCountRes, monthlyCountRes] = await Promise.all([
      supabase
        .from("connections")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("meeting_at", new Date(dayAgo).toISOString()),
      supabase
        .from("connections")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("meeting_at", new Date(weekAgo).toISOString()),
      supabase
        .from("connections")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("meeting_at", new Date(monthAgo).toISOString()),
    ]);

    if (!dailyCountRes.error && typeof dailyCountRes.count === "number") {
      daily = dailyCountRes.count;
    }
    if (!weeklyCountRes.error && typeof weeklyCountRes.count === "number") {
      weekly = weeklyCountRes.count;
    }
    if (!monthlyCountRes.error && typeof monthlyCountRes.count === "number") {
      monthly = monthlyCountRes.count;
    }
  }

  return {
    connections,
    metrics: { daily, weekly, monthly },
    tablesReady: true,
  };
}
