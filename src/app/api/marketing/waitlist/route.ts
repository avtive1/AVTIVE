import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getCanonicalAppOrigin,
  getCanonicalMarketingOrigin,
} from "@/features/marketing/marketing-links";
import { buildEarlyAccessWelcomeEmail } from "@/features/marketing/waitlist-email";
import {
  normalizeWaitlistEmail,
  normalizeWaitlistPhone,
  waitlistSubmitSchema,
} from "@/features/marketing/waitlist.schemas";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { sendTransactionalEmail } from "@/lib/providers/email";
import { extractTrustedClientIp } from "@/lib/security/client-ip";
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

function firstFieldErrorMap(
  flattened: Record<string, string[] | undefined>
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, messages] of Object.entries(flattened)) {
    if (messages?.[0]) {
      result[key] = messages[0];
    }
  }
  return result;
}

/**
 * Hardened server-side Early Access Waitlist registration endpoint
 * (`POST /api/marketing/waitlist`).
 *
 * Replaces the legacy marketing website's browser-exposed Firebase Firestore
 * `Users` writes and Gmail SMTP transporter with:
 * - Strict Zod validation + honeypot spam protection + DNS/MX deliverability check
 * - Server-derived IP rate limiting via `check_public_rate_limit`
 * - Isolated `public.marketing_waitlist_leads` persistence via `service_role`
 *   (NEVER writes to `auth.users`, `profiles`, `connections`, or `lead_submissions`)
 * - Signed-token unsubscribe links + Resend transactional email delivery
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = waitlistSubmitSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = firstFieldErrorMap(parsed.error.flatten().fieldErrors);
    const firstMessage =
      parsed.error.issues[0]?.message ?? "Please review the submitted details.";
    return NextResponse.json(
      { ok: false, error: firstMessage, fieldErrors },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Honeypot anti-spam trap: silently refuse automated bot submissions
  if (data.website && data.website.trim().length > 0) {
    return NextResponse.json(
      { ok: false, error: "Unable to process waitlist submission." },
      { status: 400 }
    );
  }

  const emailNormalized = normalizeWaitlistEmail(data.email);
  const phoneNormalized = normalizeWaitlistPhone(data.phone);

  const emailCheck = await validateEmailDeliverability(emailNormalized);
  if (!emailCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: emailCheck.message,
        fieldErrors: { email: emailCheck.message },
      },
      { status: 400 }
    );
  }

  if (!isServerSupabaseAdminConfigured()) {
    console.error("[marketing/waitlist] server admin client misconfigured", {
      category: "missing_config",
    });
    return NextResponse.json(
      {
        ok: false,
        error:
          "Waitlist service is not configured on this environment. You can still create an Avtive account directly.",
      },
      { status: 503 }
    );
  }

  const clientIp = extractTrustedClientIp(request);
  const ipHash = sha256Hex(clientIp).slice(0, 24);
  const rateKey = `waitlist:${ipHash}`;

  try {
    const admin = createAdminClient();

    const { data: rateData, error: rateError } = await admin.rpc(
      "check_public_rate_limit",
      {
        p_bucket_key: rateKey,
        p_max_hits: 8,
        p_window_seconds: 600,
      }
    );

    if (rateError) {
      const diagnosedRate = classifySupabaseRpcError(rateError);
      console.warn("[marketing/waitlist] rate-limit rpc unavailable", {
        category: diagnosedRate.category,
        code: diagnosedRate.code,
      });
    } else if (
      rateData &&
      typeof rateData === "object" &&
      "allowed" in rateData &&
      (rateData as { allowed?: boolean }).allowed === false
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Too many waitlist requests from your connection. Please wait a few minutes before trying again.",
        },
        { status: 429 }
      );
    }

    // Check existing email duplicate
    const { data: existingEmail, error: emailLookupError } = await admin
      .from("marketing_waitlist_leads")
      .select("id")
      .eq("email_normalized", emailNormalized)
      .maybeSingle();

    if (emailLookupError) {
      const diagnosed = classifySupabaseRpcError(emailLookupError);
      console.error("[marketing/waitlist] email lookup failed", {
        category: diagnosed.category,
        code: diagnosed.code,
        message: diagnosed.sanitizedMessage,
      });
      if (diagnosed.category === "missing_migration") {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Waitlist database storage is awaiting activation. Please create an Avtive account directly or try again shortly.",
          },
          { status: 503 }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error: "Could not verify waitlist status right now. Please try again.",
        },
        { status: 500 }
      );
    }

    if (existingEmail) {
      return NextResponse.json(
        {
          ok: false,
          error: "This email address is already registered on the Avtive waitlist.",
          fieldErrors: {
            email: "This email address is already registered.",
          },
        },
        { status: 409 }
      );
    }

    // Check existing phone duplicate
    if (phoneNormalized) {
      const { data: existingPhone, error: phoneLookupError } = await admin
        .from("marketing_waitlist_leads")
        .select("id")
        .eq("phone_normalized", phoneNormalized)
        .maybeSingle();

      if (phoneLookupError) {
        const diagnosed = classifySupabaseRpcError(phoneLookupError);
        console.error("[marketing/waitlist] phone lookup failed", {
          category: diagnosed.category,
          code: diagnosed.code,
          message: diagnosed.sanitizedMessage,
        });
        return NextResponse.json(
          {
            ok: false,
            error: "Could not verify waitlist status right now. Please try again.",
          },
          { status: 500 }
        );
      }

      if (existingPhone) {
        return NextResponse.json(
          {
            ok: false,
            error: "This phone number is already registered on the Avtive waitlist.",
            fieldErrors: {
              phone: "This phone number is already registered.",
            },
          },
          { status: 409 }
        );
      }
    }

    const unsubscribeToken = crypto.randomBytes(24).toString("hex");
    const unsubscribeTokenHash = sha256Hex(unsubscribeToken);

    const { data: inserted, error: insertError } = await admin
      .from("marketing_waitlist_leads")
      .insert({
        full_name: data.name,
        email: data.email,
        email_normalized: emailNormalized,
        phone: data.phone,
        phone_normalized: phoneNormalized || null,
        role: data.role,
        source_system: "web_marketing",
        consent_source: data.consentSource,
        utm_source: data.utmSource ?? null,
        utm_medium: data.utmMedium ?? null,
        utm_campaign: data.utmCampaign ?? null,
        utm_term: data.utmTerm ?? null,
        utm_content: data.utmContent ?? null,
        ref_code: data.ref ?? null,
        is_subscribed: true,
        unsubscribe_token_hash: unsubscribeTokenHash,
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      if (insertError?.code === "23505") {
        const detail = insertError.message?.toLowerCase() ?? "";
        const isPhoneConflict = detail.includes("phone");
        return NextResponse.json(
          {
            ok: false,
            error: isPhoneConflict
              ? "This phone number is already registered on the Avtive waitlist."
              : "This email address is already registered on the Avtive waitlist.",
            fieldErrors: isPhoneConflict
              ? { phone: "This phone number is already registered." }
              : { email: "This email address is already registered." },
          },
          { status: 409 }
        );
      }

      const diagnosed = classifySupabaseRpcError(insertError ?? {});
      console.error("[marketing/waitlist] insert failed", {
        category: diagnosed.category,
        code: diagnosed.code,
        message: diagnosed.sanitizedMessage,
      });

      return NextResponse.json(
        {
          ok: false,
          error:
            diagnosed.category === "missing_migration"
              ? "Waitlist database storage is awaiting activation. Please create an Avtive account directly or try again shortly."
              : "Could not save your waitlist request right now. Please try again.",
        },
        { status: diagnosed.httpStatus }
      );
    }

    const marketingOrigin = getCanonicalMarketingOrigin();
    const appOrigin = getCanonicalAppOrigin();
    const unsubscribeUrl = `${marketingOrigin}/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
    const appRegisterUrl = `${appOrigin}/register?source=waitlist_welcome_email`;

    const welcomeEmail = buildEarlyAccessWelcomeEmail({
      name: data.name,
      role: data.role,
      baseUrl: marketingOrigin,
      unsubscribeUrl,
      appRegisterUrl,
    });

    const emailResult = await sendTransactionalEmail({
      to: [emailNormalized],
      subject: welcomeEmail.subject,
      text: welcomeEmail.text,
      html: welcomeEmail.html,
    });

    if (!emailResult.ok && !emailResult.unconfigured) {
      console.warn("[marketing/waitlist] welcome email delivery failed", {
        provider: emailResult.provider,
        message: sanitizeDiagnosticMessage(emailResult.error),
      });
    }

    return NextResponse.json(
      {
        ok: true,
        id: inserted.id,
        emailSent: emailResult.ok,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[marketing/waitlist] unexpected server exception", {
      category: "unexpected_exception",
      message: sanitizeDiagnosticMessage(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: "Unexpected error while saving your waitlist request.",
      },
      { status: 500 }
    );
  }
}
