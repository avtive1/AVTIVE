"use server";

import { revalidatePath } from "next/cache";
import { hasModulePermission } from "@/features/workspaces/permissions";
import { resolveActiveWorkspaceContext } from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { formatUserSafeDbError } from "@/lib/security/safe-error";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import {
  sharingConfigPatchSchema,
  type SharingConfigPatch,
} from "./sharing.schemas";
import type { SharingActionResult } from "./sharing.types";

type SharingInsert = Database["public"]["Tables"]["sharing_configs"]["Insert"];

/**
 * Validates and persists Sharing customization settings to `public.sharing_configs`.
 */
export async function saveSharingConfigAction(
  patch: SharingConfigPatch
): Promise<SharingActionResult> {
  const parsed = sharingConfigPatchSchema.safeParse(patch);
  if (!parsed.success) {
    return {
      ok: false,
      formError:
        parsed.error.issues[0]?.message ?? "Invalid sharing configuration.",
    };
  }

  if (!isPublicSupabaseConfigured()) {
    return { ok: false, formError: "Supabase is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      formError: "Your session has expired. Please sign in again.",
    };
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
      formError:
        "You do not have permission to modify sharing settings for this workspace.",
    };
  }

  const data = parsed.data;
  // Temporarily block writes for Badge, Virtual Background, and Email Signature (Coming Soon).
  // QR code settings (qrColor, qrStyle, qrLogoUrl) remain fully active.
  const touchesComingSoonFeature =
    data.badgeType !== undefined ||
    data.badgeFields !== undefined ||
    data.badgeCta !== undefined ||
    data.vbColor !== undefined ||
    data.vbFields !== undefined ||
    data.vbSource !== undefined ||
    data.vbImageUrl !== undefined ||
    data.sigAvatarUrl !== undefined ||
    data.sigBannerUrl !== undefined ||
    data.sigLinkUrl !== undefined ||
    data.sigFields !== undefined ||
    data.sigDisclaimer !== undefined;
  if (touchesComingSoonFeature) {
    return {
      ok: false,
      formError: "This sharing feature is coming soon.",
    };
  }

  const payload: SharingInsert = {
    user_id: user.id,
    workspace_id: wsCtx.workspaceId,
    updated_at: new Date().toISOString(),
  };

  if (data.qrColor !== undefined) payload.qr_color = data.qrColor;
  if (data.qrStyle !== undefined) payload.qr_style = data.qrStyle;
  if (data.qrLogoUrl !== undefined) payload.qr_logo_url = data.qrLogoUrl;
  if (data.badgeType !== undefined) payload.badge_type = data.badgeType;
  if (data.badgeFields !== undefined) payload.badge_fields = data.badgeFields;
  if (data.badgeCta !== undefined) payload.badge_cta = data.badgeCta;
  if (data.vbColor !== undefined) payload.vb_color = data.vbColor;
  if (data.vbFields !== undefined) payload.vb_fields = data.vbFields;
  if (data.vbSource !== undefined) payload.vb_source = data.vbSource;
  if (data.vbImageUrl !== undefined) payload.vb_image_url = data.vbImageUrl;
  if (data.sigAvatarUrl !== undefined) payload.sig_avatar_url = data.sigAvatarUrl;
  if (data.sigBannerUrl !== undefined) payload.sig_banner_url = data.sigBannerUrl;
  if (data.sigLinkUrl !== undefined) {
    payload.sig_link_url = data.sigLinkUrl
      ? /^https?:\/\//i.test(data.sigLinkUrl)
        ? data.sigLinkUrl
        : `https://${data.sigLinkUrl}`
      : null;
  }
  if (data.sigFields !== undefined) payload.sig_fields = data.sigFields;
  if (data.sigDisclaimer !== undefined) {
    payload.sig_disclaimer = data.sigDisclaimer;
  }

  // Scope write strictly to either the active Team workspace or Personal workspace (workspace_id IS NULL)
  const existingQuery = wsCtx.workspaceId
    ? supabase
        .from("sharing_configs")
        .select("id")
        .eq("workspace_id", wsCtx.workspaceId)
        .maybeSingle()
    : supabase
        .from("sharing_configs")
        .select("id")
        .eq("user_id", user.id)
        .is("workspace_id", null)
        .maybeSingle();

  const existingRes = await existingQuery;
  let error = existingRes.error;

  if (
    error &&
    (error.code === "42703" || error.message?.includes("workspace_id"))
  ) {
    // Pre-Migration #17 fallback: only save Personal workspace rows (never overwrite personal row from Team!)
    if (wsCtx.workspaceId) {
      return {
        ok: false,
        formError:
          "Workspace-specific sharing settings require the latest database migration before saving.",
      };
    }
    const { workspace_id: _omitted, ...legacyPayload } = payload;
    void _omitted;
    const legacyRes = await supabase
      .from("sharing_configs")
      .upsert(legacyPayload, { onConflict: "user_id" });
    error = legacyRes.error;
  } else if (!error) {
    if (existingRes.data?.id) {
      const updateRes = await supabase
        .from("sharing_configs")
        .update(payload)
        .eq("id", existingRes.data.id);
      error = updateRes.error;
    } else {
      const insertRes = await supabase.from("sharing_configs").insert(payload);
      error = insertRes.error;
    }
  }

  if (error) {
    return {
      ok: false,
      formError: formatUserSafeDbError(
        error,
        "Unable to save sharing settings right now."
      ),
    };
  }

  revalidatePath("/sharing/qr-code");
  revalidatePath("/sharing/badge");
  revalidatePath("/sharing/virtual-background");
  revalidatePath("/sharing/email-signature");

  return { ok: true, message: "Sharing settings saved." };
}
