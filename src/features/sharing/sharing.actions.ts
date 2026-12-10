"use server";

import { revalidatePath } from "next/cache";
import { isPublicSupabaseConfigured } from "@/lib/env";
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

  const data = parsed.data;
  const payload: SharingInsert = {
    user_id: user.id,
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

  const { error } = await supabase
    .from("sharing_configs")
    .upsert(payload, { onConflict: "user_id" });

  if (error) {
    const msg = error.message ?? "";
    if (
      msg.toLowerCase().includes("pgrst205") ||
      msg.toLowerCase().includes("does not exist")
    ) {
      return {
        ok: false,
        formError:
          "Sharing settings table has not been pushed yet (PGRST205). Apply supabase/migrations/20261210091749_individual_sharing_configs.sql to persist changes.",
      };
    }
    return {
      ok: false,
      formError: msg || "Unable to save sharing settings.",
    };
  }

  revalidatePath("/sharing/qr-code");
  revalidatePath("/sharing/badge");
  revalidatePath("/sharing/virtual-background");
  revalidatePath("/sharing/email-signature");

  return { ok: true, message: "Sharing settings saved." };
}
