import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { extractTrustedClientIp } from "@/lib/security/client-ip";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { validateEmailDeliverability } from "@/lib/validation/email-domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reportSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/i, "Invalid profile handle."),
  reason: z.enum([
    "impersonation",
    "spam",
    "harassment",
    "inappropriate",
    "other",
  ]),
  details: z.string().trim().max(500).optional().default(""),
  reporterEmail: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(160)
    .optional(),
});

function resolveRateKey(request: NextRequest): string {
  const ip = extractTrustedClientIp(request);
  return crypto
    .createHash("sha256")
    .update(`profile-report:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Public Profile Report endpoint (`POST /api/public/reports`, ADM.03).
 * Rate-limited and server-persisted via `service_role` into `public.profile_reports`.
 */
export async function POST(request: NextRequest) {
  if (!isServerSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Profile reporting is not configured on the server." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid report submission." },
      { status: 400 }
    );
  }

  if (parsed.data.reporterEmail) {
    const emailCheck = await validateEmailDeliverability(
      parsed.data.reporterEmail
    );
    if (!emailCheck.ok) {
      return NextResponse.json({ error: emailCheck.message }, { status: 400 });
    }
  }

  const admin = createAdminClient();
  const rateRes = await admin.rpc("check_public_rate_limit", {
    p_bucket_key: resolveRateKey(request),
    p_max_hits: 5,
    p_window_seconds: 3600,
  });

  const rateObj =
    rateRes.data && typeof rateRes.data === "object" && !Array.isArray(rateRes.data)
      ? (rateRes.data as { allowed?: boolean })
      : null;

  if (rateObj && rateObj.allowed === false) {
    return NextResponse.json(
      { error: "Too many reports submitted recently. Please try again later." },
      { status: 429 }
    );
  }

  const slug = parsed.data.slug.toLowerCase();

  // Resolve optional authenticated reporter
  let reporterUserId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    reporterUserId = data.user?.id ?? null;
  } catch {
    reporterUserId = null;
  }

  // Look up target card without leaking existence to caller
  const [{ data: profileRow }, { data: wsCardRow }] = await Promise.all([
    admin
      .from("profiles")
      .select("id")
      .eq("username_slug", slug)
      .maybeSingle(),
    admin
      .from("workspace_cards")
      .select("workspace_id, workspaces!inner(owner_user_id)")
      .eq("username_slug", slug)
      .maybeSingle(),
  ]);

  let reportedUserId: string | null = profileRow?.id ?? null;
  const reportedWorkspaceId: string | null = wsCardRow?.workspace_id ?? null;

  if (!reportedUserId && wsCardRow?.workspace_id) {
    const { data: wsRow } = await admin
      .from("workspaces")
      .select("owner_user_id")
      .eq("id", wsCardRow.workspace_id)
      .maybeSingle();
    reportedUserId = wsRow?.owner_user_id ?? null;
  }

  const { error } = await admin.from("profile_reports").insert({
    reported_slug: slug,
    reported_user_id: reportedUserId,
    reported_workspace_id: reportedWorkspaceId,
    reporter_user_id: reporterUserId,
    reporter_email: parsed.data.reporterEmail?.toLowerCase() ?? null,
    reason: parsed.data.reason,
    details: parsed.data.details || null,
    status: "open",
  });

  if (error) {
    return NextResponse.json(
      { error: "Unable to record report at this time." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      message: "Report received for platform moderation review.",
    },
    { status: 201 }
  );
}
