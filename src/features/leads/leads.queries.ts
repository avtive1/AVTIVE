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
  type FollowUpAttachment,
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

function parseFollowUpAttachments(raw: unknown): FollowUpAttachment[] {
  if (!Array.isArray(raw)) return [];
  const list: FollowUpAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === "string" ? rec.name.trim() : "";
    const path = typeof rec.path === "string" ? rec.path.trim() : "";
    const size = typeof rec.size === "number" && rec.size >= 0 ? rec.size : 0;
    const mimeType =
      typeof rec.mimeType === "string" && rec.mimeType.trim()
        ? rec.mimeType.trim()
        : undefined;
    if (name && path) {
      list.push({ name, path, size, mimeType });
    }
  }
  return list;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseCustomFieldsRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    if (!cleanKey) continue;
    const cleanValue =
      typeof value === "string"
        ? value.trim()
        : typeof value === "number" || typeof value === "boolean"
          ? String(value)
          : "";
    if (cleanValue) {
      result[cleanKey] = cleanValue;
    }
  }
  return result;
}

type ConnectionRowLike = {
  id: string;
  workspace_id?: string | null;
  contact_name: string;
  contact_title: string | null;
  contact_company: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  contact_handle?: string | null;
  location: string | null;
  meeting_at: string;
  source: string;
  status: string;
  follow_up_status: string;
  notes: string | null;
  responded_at: string | null;
  created_at: string;
};

function mapConnectionRow(row: ConnectionRowLike): ConnectionRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id ?? null,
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
}

/**
 * Hydrates `customFields` and `customFieldLabels` from RLS-scoped `lead_submissions`
 * and `lead_capture_configs` strictly for the authenticated owner's connections.
 */
async function attachLeadSubmissionCustomFields(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  connections: ConnectionRecord[],
  workspaceId: string | null = null
): Promise<ConnectionRecord[]> {
  if (connections.length === 0) return connections;

  const connectionIds = connections.map((c) => c.id);
  const captureBase = supabase
    .from("lead_capture_configs")
    .select("fields");
  const captureQuery = workspaceId
    ? captureBase.eq("workspace_id", workspaceId).maybeSingle()
    : captureBase.eq("user_id", userId).is("workspace_id", null).maybeSingle();

  const [submissionsRes, captureRes] = await Promise.all([
    supabase
      .from("lead_submissions")
      .select("connection_id, custom_fields")
      .in("connection_id", connectionIds),
    captureQuery,
  ]);

  if (submissionsRes.error || !submissionsRes.data || submissionsRes.data.length === 0) {
    return connections;
  }

  const labelMap: Record<string, string> = {};
  if (!captureRes.error && captureRes.data?.fields) {
    for (const field of parseLeadCaptureFields(captureRes.data.fields)) {
      labelMap[field.key] = field.label;
    }
  }

  const customByConnectionId = new Map<string, Record<string, string>>();
  for (const row of submissionsRes.data) {
    if (!row.connection_id) continue;
    const parsed = parseCustomFieldsRecord(row.custom_fields);
    if (Object.keys(parsed).length > 0) {
      customByConnectionId.set(row.connection_id, parsed);
    }
  }

  if (customByConnectionId.size === 0) return connections;

  return connections.map((conn) => {
    const customFields = customByConnectionId.get(conn.id);
    if (!customFields) return conn;

    const labelsForConn: Record<string, string> = {};
    for (const key of Object.keys(customFields)) {
      if (labelMap[key]) {
        labelsForConn[key] = labelMap[key];
      }
    }

    return {
      ...conn,
      customFields,
      customFieldLabels:
        Object.keys(labelsForConn).length > 0 ? labelsForConn : undefined,
    };
  });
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
  const scopedWorkspaceId = profile.activeWorkspace.isPersonal
    ? null
    : profile.activeWorkspace.id;

  const captureQuery = scopedWorkspaceId
    ? supabase
        .from("lead_capture_configs")
        .select("*")
        .eq("workspace_id", scopedWorkspaceId)
        .maybeSingle()
    : supabase
        .from("lead_capture_configs")
        .select("*")
        .eq("user_id", profile.userId)
        .is("workspace_id", null)
        .maybeSingle();

  const followUpQuery = scopedWorkspaceId
    ? supabase
        .from("follow_up_configs")
        .select("*")
        .eq("workspace_id", scopedWorkspaceId)
        .maybeSingle()
    : supabase
        .from("follow_up_configs")
        .select("*")
        .eq("user_id", profile.userId)
        .is("workspace_id", null)
        .maybeSingle();

  const jobsBase = supabase
    .from("scheduled_jobs")
    .select("id, job_type, connection_id, scheduled_for, status, last_error, payload")
    .in("job_type", ["follow_up_email", "follow_up_message"]);
  const jobsQuery = (
    scopedWorkspaceId
      ? jobsBase.eq("workspace_id", scopedWorkspaceId)
      : jobsBase.eq("user_id", profile.userId).is("workspace_id", null)
  )
    .order("scheduled_for", { ascending: false })
    .limit(12);

  const countBase = supabase
    .from("connections")
    .select("id", { count: "exact", head: true });
  const countQuery = scopedWorkspaceId
    ? countBase.eq("workspace_id", scopedWorkspaceId)
    : countBase.eq("user_id", profile.userId).is("workspace_id", null);

  let [captureRes, followUpRes, jobsRes, connectionsCountRes] =
    await Promise.all([captureQuery, followUpQuery, jobsQuery, countQuery]);

  // Graceful fallback if workspace_id migration has not been pushed yet
  if (
    captureRes.error?.code === "42703" ||
    followUpRes.error?.code === "42703" ||
    jobsRes.error?.code === "42703"
  ) {
    if (!scopedWorkspaceId) {
      [captureRes, followUpRes, jobsRes, connectionsCountRes] =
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
    }
  }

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
      emailAttachments: parseFollowUpAttachments(followUpRow.email_attachments),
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
 * (`workspaceId === null` for personal, UUID for shared/additional workspace),
 * hydrates custom Lead Capture fields from `lead_submissions`, and computes
 * real Daily / Weekly / Monthly metrics.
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
      "id, workspace_id, contact_name, contact_title, contact_company, contact_email, contact_phone, contact_website, contact_handle, location, meeting_at, source, status, follow_up_status, notes, responded_at, created_at"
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
      ? fallback.data.map((row) => ({
        ...row,
        workspace_id: null,
        contact_handle: null,
      }))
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

  const baseConnections: ConnectionRecord[] = (data ?? []).map((row) => {
    const ts = Date.parse(row.meeting_at || row.created_at);
    if (!Number.isNaN(ts)) {
      if (ts >= dayAgo) fallbackDaily += 1;
      if (ts >= weekAgo) fallbackWeekly += 1;
      if (ts >= monthAgo) fallbackMonthly += 1;
    }

    return mapConnectionRow(row);
  });

  // Compute exact period metrics across all user connections in this workspace when the 200-row slice is saturated
  let daily = fallbackDaily;
  let weekly = fallbackWeekly;
  let monthly = fallbackMonthly;

  const buildScopedCountQuery = (sinceIso: string) => {
    const base = supabase
      .from("connections")
      .select("id", { count: "exact", head: true })
      .gte("meeting_at", sinceIso);
    return workspaceId
      ? base.eq("workspace_id", workspaceId)
      : base.eq("user_id", userId).is("workspace_id", null);
  };

  const [connections, periodCounts] = await Promise.all([
    attachLeadSubmissionCustomFields(
      supabase,
      userId,
      baseConnections,
      workspaceId
    ),
    (data?.length ?? 0) >= 200
      ? Promise.all([
        buildScopedCountQuery(new Date(dayAgo).toISOString()),
        buildScopedCountQuery(new Date(weekAgo).toISOString()),
        buildScopedCountQuery(new Date(monthAgo).toISOString()),
      ])
      : Promise.resolve(null),
  ]);

  if (periodCounts) {
    const [dailyCountRes, weeklyCountRes, monthlyCountRes] = periodCounts;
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

/**
 * Loads a single connection accessible to the authenticated user under RLS
 * (used when opening a notification that targets a connection in another workspace
 * or outside the active 200-row slice). Never weakens RLS or crosses tenants.
 */
export async function getOwnedConnectionById(
  userId: string,
  connectionId: string
): Promise<ConnectionRecord | null> {
  if (!UUID_REGEX.test(connectionId)) {
    return null;
  }

  const supabase = await createClient();
  let { data, error } = await supabase
    .from("connections")
    .select(
      "id, workspace_id, contact_name, contact_title, contact_company, contact_email, contact_phone, contact_website, contact_handle, location, meeting_at, source, status, follow_up_status, notes, responded_at, created_at"
    )
    .eq("id", connectionId)
    .maybeSingle();

  if (
    error &&
    (error.code === "42703" ||
      error.message?.includes("contact_handle") ||
      error.message?.includes("workspace_id"))
  ) {
    const fallback = await supabase
      .from("connections")
      .select(
        "id, contact_name, contact_title, contact_company, contact_email, contact_phone, contact_website, location, meeting_at, source, status, follow_up_status, notes, responded_at, created_at"
      )
      .eq("id", connectionId)
      .eq("user_id", userId)
      .maybeSingle();
    error = fallback.error;
    data = fallback.data
      ? { ...fallback.data, workspace_id: null, contact_handle: null }
      : null;
  }

  if (error || !data) {
    return null;
  }

  let workspaceName = "Personal Workspace";
  if (data.workspace_id) {
    const { data: wsRow } = await supabase
      .from("workspaces")
      .select("name, is_personal")
      .eq("id", data.workspace_id)
      .maybeSingle();
    if (wsRow && !wsRow.is_personal && wsRow.name?.trim()) {
      workspaceName = wsRow.name.trim();
    }
  }

  const [hydrated] = await attachLeadSubmissionCustomFields(
    supabase,
    userId,
    [
      {
        ...mapConnectionRow(data),
        workspaceName,
      },
    ],
    data.workspace_id ?? null
  );

  return hydrated ?? null;
}
