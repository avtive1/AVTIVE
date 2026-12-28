import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCardShareEligibilityBySlug } from "@/features/cards/share-eligibility";
import { publicLeadSubmitSchema } from "@/features/leads/leads.schemas";
import { normalizePublicLeadSource } from "@/features/leads/leads.types";
import { buildNewConnectionOwnerEmail } from "@/features/notifications/connection-emails";
import { dispatchUserNotification } from "@/features/notifications/notifications.server";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { extractTrustedClientIp } from "@/lib/security/client-ip";
import { resolveRequestSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  classifySupabaseRpcError,
  sanitizeDiagnosticMessage,
} from "@/lib/supabase/rpc-diagnostics";
import { validateEmailDeliverability } from "@/lib/validation/email-domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Public visitor lead submission endpoint (`POST /api/public/leads`).
 * Invokes the server-only (`service_role`) `submit_public_lead` Postgres RPC
 * using a server-derived, IP-hashed rate-limit key so anonymous callers cannot
 * bypass rate limiting by calling the RPC directly.
 */
export async function POST(request: NextRequest) {
  if (!isServerSupabaseAdminConfigured()) {
    console.error("[public/leads] server admin client misconfigured", {
      category: "missing_config",
    });
    return NextResponse.json(
      {
        error:
          "Lead capture service is not configured on the server. Please try again later.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = publicLeadSubmitSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Please review the submitted details.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (data.visitorEmail) {
    const emailCheck = await validateEmailDeliverability(data.visitorEmail);
    if (!emailCheck.ok) {
      return NextResponse.json(
        {
          error: emailCheck.message,
          fieldErrors: { visitorEmail: [emailCheck.message] },
        },
        { status: 400 }
      );
    }
  }
  const eligibility = await getCardShareEligibilityBySlug(data.slug);
  if (!eligibility.isShareable) {
    return NextResponse.json(
      {
        error:
          "This profile is not yet available for public sharing or connections.",
      },
      { status: 403 }
    );
  }

  const normalizedSource = normalizePublicLeadSource(data.source);
  const clientIp = extractTrustedClientIp(request);
  const ipHash = sha256Hex(clientIp).slice(0, 24);
  const rateKey = `lead:${data.slug}:${ipHash}`;

  const responseToken = crypto.randomBytes(24).toString("hex");
  const responseTokenHash = sha256Hex(responseToken);

  try {
    const admin = createAdminClient();
    const { data: rpcResult, error, status: rpcStatus } = await admin.rpc(
      "submit_public_lead",
      {
        p_slug: data.slug,
        p_rate_key: rateKey,
        p_source: normalizedSource,
        p_client_submission_id: data.clientSubmissionId,
        p_visitor_name: data.visitorName,
        p_visitor_email: data.visitorEmail || null,
        p_visitor_phone: data.visitorPhone || null,
        p_location: data.location || null,
        p_custom_fields: data.customFields,
        p_communication_consent: data.communicationConsent,
        p_submitted_offline_at: data.submittedOfflineAt ?? null,
        p_response_token_hash: responseTokenHash,
      }
    );

    if (error) {
      const diagnosed = classifySupabaseRpcError(error, rpcStatus);
      console.error("[public/leads] submit_public_lead rpc failed", {
        category: diagnosed.category,
        code: diagnosed.code,
        upstreamStatus: diagnosed.upstreamStatus,
        source: normalizedSource,
        message: diagnosed.sanitizedMessage,
      });

      if (diagnosed.category === "missing_migration") {
        return NextResponse.json(
          {
            error:
              "Lead capture service is currently unavailable. Please try again shortly.",
          },
          { status: 503 }
        );
      }

      if (diagnosed.category === "permission_or_auth") {
        return NextResponse.json(
          {
            error:
              "Lead capture service is temporarily unavailable due to a server permission issue. Please try again later.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json(
        { error: "Could not submit your details right now. Please try again." },
        { status: 500 }
      );
    }

    const result = (rpcResult ?? {}) as {
      status?: string;
      owner_user_id?: string;
      submission_id?: string;
      connection_id?: string;
      follow_up_scheduled?: boolean;
    };

    switch (result.status) {
      case "created": {
        let notificationEmailSent = false;
        if (result.owner_user_id) {
          const siteUrl = await resolveRequestSiteUrl();
          const emailPayload = buildNewConnectionOwnerEmail({
            visitorName: data.visitorName,
            visitorEmail: data.visitorEmail || null,
            visitorPhone: data.visitorPhone || null,
            connectionDate: new Date(),
            source: normalizedSource,
            connectionId: result.connection_id ?? null,
            siteUrl,
          });
          // In-app notification is inserted atomically inside `submit_public_lead`
          // honoring `notification_preferences`; send email notification here and
          // inspect delivery outcome instead of swallowing errors.
          const dispatchResult = await dispatchUserNotification({
            userId: result.owner_user_id,
            category: "networking",
            type: "lead_captured",
            title: "New Connection Received",
            body: `${data.visitorName} shared their contact details with you via your Avtive digital card.`,
            connectionId: result.connection_id ?? null,
            emailSubject: emailPayload.subject,
            emailText: emailPayload.text,
            emailHtml: emailPayload.html,
            skipInApp: true,
          });
          notificationEmailSent = dispatchResult.emailSent;
          if (!dispatchResult.emailSent) {
            console.warn("[public/leads] owner notification email not sent", {
              reason: dispatchResult.emailSkippedReason ?? "provider_error",
              hasError: Boolean(dispatchResult.emailError),
            });
          }
        }
        return NextResponse.json(
          {
            status: "created",
            submissionId: result.submission_id ?? null,
            connectionId: result.connection_id ?? null,
            followUpScheduled: Boolean(result.follow_up_scheduled),
            notificationEmailSent,
            responseUrl: `/c/${responseToken}`,
          },
          { status: 201 }
        );
      }
      case "duplicate":
        return NextResponse.json(
          {
            status: "duplicate",
            submissionId: result.submission_id ?? null,
            connectionId: result.connection_id ?? null,
          },
          { status: 200 }
        );
      case "rate_limited":
        return NextResponse.json(
          {
            error:
              "Too many submissions from this connection. Please wait a few minutes before retrying.",
          },
          { status: 429 }
        );
      case "disabled":
        return NextResponse.json(
          { error: "Lead capture is currently disabled on this digital card." },
          { status: 403 }
        );
      case "not_found":
        return NextResponse.json(
          { error: "This digital card could not be found or is private." },
          { status: 404 }
        );
      default:
        return NextResponse.json(
          { error: "Unable to process submission." },
          { status: 400 }
        );
    }
  } catch (err) {
    console.error("[public/leads] unexpected server exception", {
      category: "unexpected_exception",
      message: sanitizeDiagnosticMessage(err),
    });
    return NextResponse.json(
      { error: "Unexpected error while submitting your contact details." },
      { status: 500 }
    );
  }
}
