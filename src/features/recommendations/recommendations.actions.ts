"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { getActiveAccountSuspension } from "@/features/auth/auth.queries";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { sendTransactionalEmail } from "@/lib/providers/email";
import { resolveRequestSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { validateEmailDeliverability } from "@/lib/validation/email-domain";
import {
  createRecommendationRequestSchema,
  type CreateRecommendationRequestInput,
} from "./recommendations.schemas";
import {
  canTransitionRecommendationStatus,
  type RecommendationStatus,
} from "./recommendations.types";

export type RecommendationActionResult<T = undefined> =
  | { ok: true; data?: T; message: string }
  | { ok: false; message: string };

export async function createRecommendationRequestAction(
  input: CreateRecommendationRequestInput
): Promise<
  RecommendationActionResult<{
    id: string;
    inviteUrl: string;
    emailSent: boolean;
  }>
> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const parsed = createRecommendationRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review the request fields.",
    };
  }

  const emailCheck = await validateEmailDeliverability(
    parsed.data.recommenderEmail
  );
  if (!emailCheck.ok) {
    return { ok: false, message: emailCheck.message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Your account is currently suspended." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "digital_cards",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
    })
  ) {
    return {
      ok: false,
      message:
        "You do not have permission to request recommendations for this workspace card.",
    };
  }

  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: inserted, error } = await supabase
    .from("recommendation_requests")
    .insert({
      owner_user_id: user.id,
      workspace_id: wsCtx.workspaceId,
      recommender_email: parsed.data.recommenderEmail.toLowerCase(),
      recommender_name: parsed.data.recommenderName || null,
      relationship: parsed.data.relationship,
      position: parsed.data.position,
      request_message: parsed.data.requestMessage || null,
      token_hash: tokenHash,
      status: "pending",
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      message:
        error?.code === "PGRST205" || error?.code === "42P01"
          ? "Recommendations require applying the latest V1 database migration."
          : error?.message || "Unable to create recommendation request.",
    };
  }

  const siteUrl = await resolveRequestSiteUrl();
  const inviteUrl = `${siteUrl}/r/${encodeURIComponent(rawToken)}`;

  let ownerName = "An Avtive member";
  if (wsCtx.workspaceId) {
    const { data: wsCard } = await supabase
      .from("workspace_cards")
      .select("name")
      .eq("workspace_id", wsCtx.workspaceId)
      .maybeSingle();
    ownerName = wsCard?.name?.trim() || "Workspace Team";
  } else {
    const { data: profileRow } = await supabase
      .from("profiles")
      .select("name")
      .eq("id", user.id)
      .maybeSingle();
    ownerName = profileRow?.name?.trim() || "An Avtive member";
  }

  let emailSent = false;
  const emailRes = await sendTransactionalEmail({
    to: [parsed.data.recommenderEmail.toLowerCase()],
    subject: `${ownerName} asked for your recommendation on Avtive`,
    text: [
      `Hi${parsed.data.recommenderName ? ` ${parsed.data.recommenderName}` : ""},`,
      "",
      `${ownerName} (${parsed.data.position}) invited you to write a recommendation on Avtive.`,
      parsed.data.requestMessage ? `\nNote: "${parsed.data.requestMessage}"` : "",
      "",
      `Submit your recommendation here: ${inviteUrl}`,
      "",
      "This private link expires in 30 days.",
    ]
      .filter(Boolean)
      .join("\n"),
  });
  emailSent = emailRes.ok;

  revalidatePath("/recommendations");
  return {
    ok: true,
    data: { id: inserted.id, inviteUrl, emailSent },
    message: emailSent
      ? `Recommendation request sent to ${parsed.data.recommenderEmail}.`
      : `Recommendation link created. Copy and share it with ${parsed.data.recommenderEmail}.`,
  };
}

export async function reviewRecommendationAction(input: {
  recommendationId: string;
  targetStatus: "accepted" | "published_on_profile" | "rejected";
}): Promise<RecommendationActionResult> {
  if (!isPublicSupabaseConfigured()) {
    return { ok: false, message: "Supabase backend is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }
  const suspension = await getActiveAccountSuspension(user.id);
  if (suspension.suspended) {
    return { ok: false, message: "Your account is currently suspended." };
  }

  const wsCtx = await resolveActiveWorkspaceContext(user.id);
  if (
    wsCtx.workspaceId &&
    !hasModulePermission({
      role: wsCtx.role,
      module: "digital_cards",
      action: "edit",
      moduleOverrides: wsCtx.modulePermissions,
    })
  ) {
    return {
      ok: false,
      message: "You do not have permission to moderate workspace recommendations.",
    };
  }

  const fetchQuery = supabase
    .from("recommendations")
    .select("id, status")
    .eq("id", input.recommendationId);

  const { data: existing, error: fetchErr } = wsCtx.workspaceId
    ? await fetchQuery.eq("workspace_id", wsCtx.workspaceId).maybeSingle()
    : await fetchQuery
        .eq("owner_user_id", user.id)
        .is("workspace_id", null)
        .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, message: "Recommendation not found." };
  }

  const currentStatus = existing.status as RecommendationStatus;
  if (!canTransitionRecommendationStatus(currentStatus, input.targetStatus)) {
    return {
      ok: false,
      message: `Cannot transition recommendation from ${currentStatus} to ${input.targetStatus}.`,
    };
  }

  const now = new Date().toISOString();
  const updateQuery = supabase
    .from("recommendations")
    .update({
      status: input.targetStatus,
      reviewed_at: now,
      published_at:
        input.targetStatus === "published_on_profile" ? now : null,
      updated_at: now,
    })
    .eq("id", input.recommendationId);

  const { error: updErr } = wsCtx.workspaceId
    ? await updateQuery.eq("workspace_id", wsCtx.workspaceId)
    : await updateQuery.eq("owner_user_id", user.id).is("workspace_id", null);

  if (updErr) {
    return { ok: false, message: updErr.message };
  }

  revalidatePath("/recommendations");
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message:
      input.targetStatus === "published_on_profile"
        ? "Recommendation approved and published on your public card."
        : input.targetStatus === "accepted"
          ? "Recommendation accepted (hidden from public card until published)."
          : "Recommendation rejected and hidden from your public card.",
  };
}
