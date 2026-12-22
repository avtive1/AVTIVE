import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { parseEmailList } from "@/features/leads/leads.schemas";
import {
  renderFollowUpTemplate,
  type FollowUpPlatform,
} from "@/features/leads/leads.types";
import {
  dispatchUserNotification,
  type NotificationEventType,
} from "@/features/notifications/notifications.server";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import {
  sendTransactionalEmail,
  type EmailAttachmentPayload,
} from "@/lib/providers/email";
import { sendFollowUpMessage } from "@/lib/providers/messaging";
import { createAdminClient } from "@/lib/supabase/admin";
import { classifySupabaseRpcError } from "@/lib/supabase/rpc-diagnostics";
import type { Database } from "@/types/database.types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_JOB_ATTEMPTS = 3;
const RETRY_BACKOFF_MINUTES = [5, 15] as const;

function computeRetryScheduleIso(attemptNumber: number): string {
  const backoffMins =
    RETRY_BACKOFF_MINUTES[
      Math.max(0, Math.min(RETRY_BACKOFF_MINUTES.length - 1, attemptNumber - 1))
    ] ?? 15;
  return new Date(Date.now() + backoffMins * 60 * 1000).toISOString();
}

type ScheduledJobRow = Database["public"]["Tables"]["scheduled_jobs"]["Row"];

function sanitizeJobErrorMessage(raw: unknown): string {
  const text =
    raw instanceof Error
      ? raw.message
      : typeof raw === "string"
        ? raw
        : "Unhandled scheduled job error.";
  return text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/\b(?:re|sk|sb_secret|AIza)[A-Za-z0-9_-]{8,}\b/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200) || "Unhandled scheduled job error.";
}

function timingSafeBearerMatch(header: string | null, expectedSecret: string): boolean {
  if (!header) return false;
  const prefix = "Bearer ";
  if (!header.startsWith(prefix)) return false;
  const provided = header.slice(prefix.length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Persistent background worker endpoint for due follow-up emails, follow-up messages,
 * personal reminders, and pending-connection reminders (`POST` or `GET /api/cron/process-jobs`).
 * Secured via Bearer `CRON_SECRET`; never simulates external delivery when providers are unconfigured.
 */
async function handleCronDispatch(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      {
        error:
          "CRON_SECRET is not configured on the server. Set CRON_SECRET to authorize scheduled job runs.",
      },
      { status: 503 }
    );
  }

  if (!timingSafeBearerMatch(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json(
      { error: "Unauthorized cron dispatch request." },
      { status: 401 }
    );
  }

  if (!isServerSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SECRET_KEY is not configured on the server. Configure SUPABASE_SECRET_KEY to process scheduled jobs.",
      },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const staleBeforeIso = new Date(nowMs - 10 * 60 * 1000).toISOString();
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin
  )
    .replace(/\/+$/, "")
    .replace(/^https?:\/\/avtive\.app$/i, "https://www.avtive.app");

  // Reclaim stale `processing` jobs left behind by crashed workers so they are not stuck forever
  await admin
    .from("scheduled_jobs")
    .update({
      status: "failed",
      last_error: "Job timed out while processing after multiple attempts.",
      processed_at: nowIso,
      updated_at: nowIso,
    })
    .eq("status", "processing")
    .lt("updated_at", staleBeforeIso)
    .gte("attempts", 3);

  await admin
    .from("scheduled_jobs")
    .update({
      status: "pending",
      updated_at: nowIso,
    })
    .eq("status", "processing")
    .lt("updated_at", staleBeforeIso)
    .lt("attempts", 3);

  const { data: dueJobs, error: fetchError, status: fetchStatus } = await admin
    .from("scheduled_jobs")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_for", nowIso)
    .order("scheduled_for", { ascending: true })
    .limit(25);

  if (fetchError) {
    const diagnosed = classifySupabaseRpcError(fetchError, fetchStatus);
    console.error("[cron/process-jobs] failed to query due jobs", {
      category: diagnosed.category,
      code: diagnosed.code,
      upstreamStatus: diagnosed.upstreamStatus,
      message: diagnosed.sanitizedMessage,
    });
    return NextResponse.json(
      { error: "Failed to query due scheduled jobs." },
      { status: diagnosed.httpStatus }
    );
  }

  const jobs: ScheduledJobRow[] = dueJobs ?? [];
  const ownerProfileCache = new Map<
    string,
    { title: string; profileUrl: string }
  >();

  async function resolveOwnerTemplateContext(
    userId: string,
    workspaceId: string | null
  ): Promise<{
    title: string;
    profileUrl: string;
  }> {
    const cacheKey = `${userId}:${workspaceId ?? "personal"}`;
    const cached = ownerProfileCache.get(cacheKey);
    if (cached) return cached;

    if (workspaceId) {
      const { data: wsCard } = await admin
        .from("workspace_cards")
        .select("title, username_slug")
        .eq("workspace_id", workspaceId)
        .maybeSingle();

      const slug =
        typeof wsCard?.username_slug === "string"
          ? wsCard.username_slug.trim()
          : "";
      const resolved = {
        title: typeof wsCard?.title === "string" ? wsCard.title.trim() : "",
        profileUrl: slug ? `${siteUrl}/p/${encodeURIComponent(slug)}` : "",
      };
      ownerProfileCache.set(cacheKey, resolved);
      return resolved;
    }

    const { data: profileRow } = await admin
      .from("profiles")
      .select("title, username_slug")
      .eq("id", userId)
      .maybeSingle();

    const slug =
      typeof profileRow?.username_slug === "string"
        ? profileRow.username_slug.trim()
        : "";
    const resolved = {
      title:
        typeof profileRow?.title === "string" ? profileRow.title.trim() : "",
      profileUrl: slug ? `${siteUrl}/p/${encodeURIComponent(slug)}` : "",
    };
    ownerProfileCache.set(cacheKey, resolved);
    return resolved;
  }

  const summary = {
    scanned: jobs.length,
    sent: 0,
    cancelled: 0,
    providerUnconfigured: 0,
    failed: 0,
  };

  for (const job of jobs) {
    // Atomically claim the job so overlapping cron ticks cannot double-send
    const { data: claimed } = await admin
      .from("scheduled_jobs")
      .update({
        status: "processing",
        attempts: job.attempts + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (!claimed) {
      continue;
    }

    const payload =
      job.payload && typeof job.payload === "object" && !Array.isArray(job.payload)
        ? (job.payload as Record<string, unknown>)
        : {};

    const processedAt = new Date().toISOString();
    let connectionFollowUpStatus: string | null = null;

    try {
      // Follow-up emails and messages MUST be backed by a verified lead submission
      // and connection record so crafted jobs cannot relay unconsented spam.
      if (
        (job.job_type === "follow_up_email" ||
          job.job_type === "follow_up_message") &&
        (!job.connection_id || !job.lead_submission_id)
      ) {
        await admin
          .from("scheduled_jobs")
          .update({
            status: "cancelled",
            last_error:
              "Follow-up job is missing a verified connection or lead submission.",
            processed_at: processedAt,
          })
          .eq("id", job.id);
        summary.cancelled += 1;
        continue;
      }

      // Re-verify connection & opt-out eligibility before every send
      if (job.connection_id) {
        const { data: connection } = await admin
          .from("connections")
          .select("id, status, follow_up_status, contact_name, contact_email, contact_phone")
          .eq("id", job.connection_id)
          .maybeSingle();

        if (!connection) {
          await admin
            .from("scheduled_jobs")
            .update({
              status: "cancelled",
              last_error: "Related connection no longer exists.",
              processed_at: processedAt,
            })
            .eq("id", job.id);
          summary.cancelled += 1;
          continue;
        }

        connectionFollowUpStatus = connection.follow_up_status;

        if (
          job.job_type === "pending_connection_reminder" &&
          connection.status !== "pending"
        ) {
          await admin
            .from("scheduled_jobs")
            .update({
              status: "cancelled",
              last_error: `Connection already ${connection.status}.`,
              processed_at: processedAt,
            })
            .eq("id", job.id);
          if (job.reminder_id) {
            await admin
              .from("reminders")
              .update({ status: "cancelled" })
              .eq("id", job.reminder_id);
          }
          summary.cancelled += 1;
          continue;
        }

        if (
          (job.job_type === "follow_up_email" ||
            job.job_type === "follow_up_message") &&
          (connection.follow_up_status === "opted_out" ||
            connection.status === "rejected")
        ) {
          await admin
            .from("scheduled_jobs")
            .update({
              status: "cancelled",
              last_error: "Recipient opted out or connection was rejected.",
              processed_at: processedAt,
            })
            .eq("id", job.id);
          summary.cancelled += 1;
          continue;
        }
      }

      if (job.lead_submission_id) {
        const { data: lead } = await admin
          .from("lead_submissions")
          .select("communication_consent, opted_out_at")
          .eq("id", job.lead_submission_id)
          .maybeSingle();

        if (!lead || !lead.communication_consent || lead.opted_out_at) {
          await admin
            .from("scheduled_jobs")
            .update({
              status: "cancelled",
              last_error: "Lead opted out of follow-up communications.",
              processed_at: processedAt,
            })
            .eq("id", job.id);
          summary.cancelled += 1;
          continue;
        }
      }

      if (job.job_type === "follow_up_email") {
        const ownerCtx = await resolveOwnerTemplateContext(
          job.user_id,
          job.workspace_id ?? null
        );
        const ownerName =
          typeof payload.owner_name === "string" ? payload.owner_name : "Avtive Member";
        const leadName =
          typeof payload.lead_name === "string" ? payload.lead_name : "New Connection";
        const leadEmail =
          typeof payload.lead_email === "string" ? payload.lead_email.trim() : "";
        const templateVars = {
          ownerName,
          leadName,
          leadEmail,
          ownerTitle: ownerCtx.title,
          profileUrl: ownerCtx.profileUrl,
        };

        const rawTo =
          typeof payload.to === "string" && payload.to.trim()
            ? payload.to
            : "{{lead_email}}";
        const resolvedTo = renderFollowUpTemplate(rawTo, templateVars);
        const toList = parseEmailList(resolvedTo);
        const ccList =
          typeof payload.cc === "string" ? parseEmailList(payload.cc) : [];

        const subject = renderFollowUpTemplate(
          typeof payload.subject === "string"
            ? payload.subject
            : "{{owner_name}} <> {{lead_name}} | Avtive Intro",
          templateVars
        );
        const body = renderFollowUpTemplate(
          typeof payload.body === "string" ? payload.body : "",
          templateVars
        );

        // Download any private follow-up attachments belonging strictly to the job owner
        const emailAttachments: EmailAttachmentPayload[] = [];
        if (
          Array.isArray(payload.attachments) &&
          payload.attachments.length > 0 &&
          typeof admin.storage?.from === "function"
        ) {
          for (const rawAtt of payload.attachments.slice(0, 5)) {
            if (!rawAtt || typeof rawAtt !== "object") continue;
            const att = rawAtt as {
              name?: unknown;
              path?: unknown;
              mimeType?: unknown;
            };
            const attPath = typeof att.path === "string" ? att.path.trim() : "";
            const attName =
              typeof att.name === "string" && att.name.trim()
                ? att.name.trim().slice(0, 160)
                : "attachment";
            if (
              !attPath ||
              attPath.includes("..") ||
              attPath.includes("\\") ||
              !attPath.startsWith(`${job.user_id}/`)
            ) {
              continue;
            }
            const { data: fileBlob, error: dlErr } = await admin.storage
              .from("follow-up-attachments")
              .download(attPath);
            if (!dlErr && fileBlob) {
              const arrayBuf = await fileBlob.arrayBuffer();
              if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= 10 * 1024 * 1024) {
                emailAttachments.push({
                  filename: attName,
                  content: Buffer.from(arrayBuf).toString("base64"),
                  contentType:
                    typeof att.mimeType === "string" && att.mimeType.trim()
                      ? att.mimeType.trim()
                      : undefined,
                });
              }
            }
          }
        }

        const result = await sendTransactionalEmail({
          to: toList,
          cc: ccList,
          subject,
          text: body,
          ...(emailAttachments.length > 0 ? { attachments: emailAttachments } : {}),
        });

        if (result.ok) {
          const { error: sentErr } = await admin
            .from("scheduled_jobs")
            .update({
              status: "sent",
              last_error: null,
              processed_at: processedAt,
            })
            .eq("id", job.id);
          if (sentErr) {
            throw new Error(sentErr.message);
          }

          if (job.connection_id) {
            await admin
              .from("connections")
              .update({ follow_up_status: "sent" })
              .eq("id", job.connection_id);
          }
          summary.sent += 1;
        } else {
          const currentAttempt = (job.attempts ?? 0) + 1;
          const canRetry = !result.unconfigured && currentAttempt < MAX_JOB_ATTEMPTS;
          const nextStatus = result.unconfigured
            ? "provider_unconfigured"
            : canRetry
              ? "pending"
              : "failed";
          const safeError = sanitizeJobErrorMessage(result.error);
          const { error: failErr } = await admin
            .from("scheduled_jobs")
            .update({
              status: nextStatus,
              last_error: safeError,
              ...(canRetry
                ? { scheduled_for: computeRetryScheduleIso(currentAttempt) }
                : { processed_at: processedAt }),
            })
            .eq("id", job.id);
          if (failErr) {
            throw new Error(failErr.message);
          }

          if (!canRetry && job.connection_id && connectionFollowUpStatus !== "sent") {
            await admin
              .from("connections")
              .update({ follow_up_status: "failed" })
              .eq("id", job.connection_id)
              .neq("follow_up_status", "sent");
          }

          if (result.unconfigured) {
            summary.providerUnconfigured += 1;
          } else {
            summary.failed += 1;
          }
        }
        continue;
      }

      if (job.job_type === "follow_up_message") {
        const ownerCtx = await resolveOwnerTemplateContext(
          job.user_id,
          job.workspace_id ?? null
        );
        const ownerName =
          typeof payload.owner_name === "string" ? payload.owner_name : "Avtive Member";
        const leadName =
          typeof payload.lead_name === "string" ? payload.lead_name : "New Connection";
        const leadPhone =
          typeof payload.lead_phone === "string" ? payload.lead_phone : null;
        const leadEmail =
          typeof payload.lead_email === "string" ? payload.lead_email : "";
        const rawPlatform =
          typeof payload.platform === "string" ? payload.platform : "whatsapp";
        const platform: FollowUpPlatform =
          rawPlatform === "sms" || rawPlatform === "linkedin"
            ? rawPlatform
            : "whatsapp";

        const text = renderFollowUpTemplate(
          typeof payload.body === "string" ? payload.body : "",
          {
            ownerName,
            leadName,
            leadEmail,
            ownerTitle: ownerCtx.title,
            profileUrl: ownerCtx.profileUrl,
          }
        );

        const result = await sendFollowUpMessage({
          platform,
          toPhone: leadPhone,
          text,
        });

        if (result.ok) {
          const { error: sentErr } = await admin
            .from("scheduled_jobs")
            .update({
              status: "sent",
              last_error: null,
              processed_at: processedAt,
            })
            .eq("id", job.id);
          if (sentErr) {
            throw new Error(sentErr.message);
          }
          if (job.connection_id) {
            await admin
              .from("connections")
              .update({ follow_up_status: "sent" })
              .eq("id", job.connection_id);
          }
          summary.sent += 1;
        } else {
          const nextStatus = result.unconfigured
            ? "provider_unconfigured"
            : "failed";
          const { error: failErr } = await admin
            .from("scheduled_jobs")
            .update({
              status: nextStatus,
              last_error: result.error,
              processed_at: processedAt,
            })
            .eq("id", job.id);
          if (failErr) {
            throw new Error(failErr.message);
          }
          if (job.connection_id && connectionFollowUpStatus !== "sent") {
            await admin
              .from("connections")
              .update({ follow_up_status: "failed" })
              .eq("id", job.connection_id)
              .neq("follow_up_status", "sent");
          }
          if (result.unconfigured) {
            summary.providerUnconfigured += 1;
          } else {
            summary.failed += 1;
          }
        }
        continue;
      }

      if (
        job.job_type === "personal_reminder" ||
        job.job_type === "pending_connection_reminder" ||
        job.job_type === "commitment_reminder"
      ) {
        const personName =
          typeof payload.person_name === "string" ? payload.person_name : "Contact";
        const customTitle =
          typeof payload.title === "string" && payload.title.trim()
            ? payload.title.trim()
            : "";
        // Prevent arbitrary cross-user notification injection via crafted job payloads:
        // only allow dispatching to a different `assigned_to_user_id` when verified against
        // the backing `reminders` record owned by `job.user_id`.
        const requestedTarget =
          typeof payload.assigned_to_user_id === "string" &&
          payload.assigned_to_user_id.trim()
            ? payload.assigned_to_user_id.trim()
            : job.user_id;
        let targetUserId = job.user_id;
        if (requestedTarget !== job.user_id && job.reminder_id) {
          const { data: reminderRecord } = await admin
            .from("reminders")
            .select("user_id, assigned_to_user_id")
            .eq("id", job.reminder_id)
            .maybeSingle();
          if (
            reminderRecord &&
            reminderRecord.user_id === job.user_id &&
            reminderRecord.assigned_to_user_id === requestedTarget
          ) {
            targetUserId = requestedTarget;
          }
        }
        const title =
          job.job_type === "commitment_reminder"
            ? customTitle || `Commitment reminder: ${personName}`
            : job.job_type === "personal_reminder"
              ? customTitle
                ? customTitle.toLowerCase().includes(personName.toLowerCase())
                  ? customTitle
                  : `${customTitle} (${personName})`
                : `Meeting reminder: ${personName}`
              : `Pending connection reminder: ${personName}`;
        const body =
          job.job_type === "commitment_reminder"
            ? customTitle
              ? `AI Commitment due: ${customTitle} (${personName}).`
              : `You have a scheduled commitment with ${personName}.`
            : job.job_type === "personal_reminder"
              ? customTitle
                ? `Scheduled reminder: ${customTitle} with ${personName}.`
                : `Scheduled reminder for your meeting with ${personName}.`
              : `Your connection with ${personName} is still pending. Open Connection History to follow up.`;

        const notifDispatch = await dispatchUserNotification({
          userId: targetUserId,
          category: "networking",
          type: job.job_type as NotificationEventType,
          title,
          body,
          connectionId: job.connection_id,
        });
        if (notifDispatch.inAppError) {
          throw new Error(notifDispatch.inAppError);
        }

        if (job.reminder_id) {
          const { error: remUpdateErr } = await admin
            .from("reminders")
            .update({ status: "sent", error_message: null })
            .eq("id", job.reminder_id);
          if (remUpdateErr) {
            throw new Error(remUpdateErr.message);
          }
        }

        const { error: jobUpdateErr } = await admin
          .from("scheduled_jobs")
          .update({
            status: "sent",
            last_error: null,
            processed_at: processedAt,
          })
          .eq("id", job.id);
        if (jobUpdateErr) {
          throw new Error(jobUpdateErr.message);
        }

        summary.sent += 1;
        continue;
      }

      if (job.job_type === "workspace_purge") {
        const targetWsId =
          job.workspace_id ||
          (typeof payload.workspace_id === "string" ? payload.workspace_id : null);

        if (targetWsId) {
          const { data: wsRow } = await admin
            .from("workspaces")
            .select("id, is_personal, status, scheduled_purge_at")
            .eq("id", targetWsId)
            .maybeSingle();

          if (
            wsRow &&
            !wsRow.is_personal &&
            wsRow.status === "pending_deletion" &&
            wsRow.scheduled_purge_at &&
            Date.parse(wsRow.scheduled_purge_at) <= Date.now()
          ) {
            // Deletes only the workspace and its workspace-scoped rows; NEVER touches users' personal accounts
            await admin.from("workspaces").delete().eq("id", wsRow.id);
          }
        }

        await admin
          .from("scheduled_jobs")
          .update({
            status: "sent",
            last_error: null,
            processed_at: processedAt,
          })
          .eq("id", job.id);
        summary.sent += 1;
      }
    } catch (error) {
      const message = sanitizeJobErrorMessage(error);
      const currentAttempt = (job.attempts ?? 0) + 1;
      const canRetry = currentAttempt < MAX_JOB_ATTEMPTS;
      console.error("[cron/process-jobs] job execution failed", {
        jobId: job.id,
        jobType: job.job_type,
        attempt: currentAttempt,
        willRetry: canRetry,
      });
      await admin
        .from("scheduled_jobs")
        .update({
          status: canRetry ? "pending" : "failed",
          last_error: message,
          ...(canRetry
            ? { scheduled_for: computeRetryScheduleIso(currentAttempt) }
            : { processed_at: processedAt }),
        })
        .eq("id", job.id);
      if (!canRetry && job.reminder_id) {
        await admin
          .from("reminders")
          .update({ status: "failed", error_message: message })
          .eq("id", job.reminder_id);
      }
      summary.failed += 1;
    }
  }

  // Automated 90-day AI Notetaker recording retention cleanup (Blueprint Section 7 / AI.05):
  // Purges expired private audio objects and `meeting_recordings` rows while preserving saved `meeting_notes`.
  let recordingsPurged = 0;
  try {
    const { data: expiredRecordings } = await admin
      .from("meeting_recordings")
      .select("id, storage_path")
      .lte("retention_expires_at", nowIso)
      .limit(50);

    const expiredList = Array.isArray(expiredRecordings)
      ? (expiredRecordings as Array<{ id: string; storage_path?: string | null }>)
      : [];

    if (expiredList.length > 0) {
      const pathsToRemove = expiredList
        .map((r) => (typeof r.storage_path === "string" ? r.storage_path.trim() : ""))
        .filter((p) => Boolean(p) && !p.includes(".."));

      if (
        pathsToRemove.length > 0 &&
        typeof admin.storage?.from === "function"
      ) {
        await admin.storage.from("meeting-recordings").remove(pathsToRemove);
      }

      for (const rec of expiredList) {
        if (typeof rec.id === "string") {
          const tableRef = admin.from("meeting_recordings") as unknown as {
            delete?: () => { eq: (col: string, val: string) => Promise<{ error: unknown }> };
          };
          if (typeof tableRef.delete === "function") {
            const { error: delErr } = await tableRef.delete().eq("id", rec.id);
            if (!delErr) {
              recordingsPurged += 1;
            }
          }
        }
      }
    }
  } catch {
    // Do not fail the entire cron tick if retention cleanup encounters a transient storage/schema issue.
  }

  return NextResponse.json(
    {
      ok: true,
      processedAt: nowIso,
      summary,
      recordingsPurged,
    },
    { status: 200 }
  );
}

export async function POST(request: NextRequest) {
  return handleCronDispatch(request);
}

export async function GET(request: NextRequest) {
  return handleCronDispatch(request);
}
