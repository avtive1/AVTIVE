import { getFullUserProfile } from "@/features/profile/profile.queries";
import { getSiteUrl, isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_SHARING_CONFIG,
  type BadgeFieldToggles,
  type BadgeType,
  type EmailSignatureFieldToggles,
  type QrStyle,
  type SharingConfig,
  type SharingWorkspaceBundle,
  type VirtualBackgroundFieldToggles,
} from "./sharing.types";

function mergeBooleanRecord<T extends Record<string, boolean>>(
  defaults: T,
  raw: unknown
): T {
  if (typeof raw !== "object" || raw === null) return { ...defaults };
  const input = raw as Record<string, unknown>;
  const out = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    if (typeof input[key as string] === "boolean") {
      out[key] = input[key as string] as T[keyof T];
    }
  }
  return out;
}

/**
 * Loads authenticated profile data plus persisted Sharing configuration (`sharing_configs`),
 * gracefully defaulting if Stage 3 migration is awaiting remote push.
 */
export async function getSharingWorkspaceBundle(): Promise<SharingWorkspaceBundle> {
  const profile = await getFullUserProfile();

  let siteBase = "http://localhost:3000";
  try {
    siteBase = getSiteUrl();
  } catch {
    // Keep localhost fallback when NEXT_PUBLIC_SITE_URL is absent
  }

  const slug = encodeURIComponent(profile.card.usernameSlug);
  const publicProfileUrl = `${siteBase}/p/${slug}`;
  const qrProfileUrl = `${publicProfileUrl}?src=qr`;

  const config: SharingConfig = {
    ...DEFAULT_SHARING_CONFIG,
    badgeFields: { ...DEFAULT_SHARING_CONFIG.badgeFields },
    vbFields: { ...DEFAULT_SHARING_CONFIG.vbFields },
    sigFields: { ...DEFAULT_SHARING_CONFIG.sigFields },
    sigAvatarUrl: profile.card.avatarUrl,
    sigLinkUrl: publicProfileUrl,
  };

  let sharingTableReady = true;

  if (isPublicSupabaseConfigured()) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("sharing_configs")
      .select(
        "qr_color, qr_style, qr_logo_url, badge_type, badge_fields, badge_cta, vb_color, vb_fields, vb_source, vb_image_url, sig_avatar_url, sig_banner_url, sig_link_url, sig_fields, sig_disclaimer"
      )
      .eq("user_id", profile.userId)
      .maybeSingle();

    if (error) {
      sharingTableReady = false;
    } else if (data) {
      config.qrColor = data.qr_color || DEFAULT_SHARING_CONFIG.qrColor;
      config.qrStyle = (
        data.qr_style === "rounded" || data.qr_style === "circle"
          ? data.qr_style
          : "square"
      ) as QrStyle;
      config.qrLogoUrl = data.qr_logo_url ?? null;

      config.badgeType = (
        data.badge_type === "name_tag" || data.badge_type === "square"
          ? data.badge_type
          : "badge"
      ) as BadgeType;
      config.badgeFields = mergeBooleanRecord<BadgeFieldToggles>(
        DEFAULT_SHARING_CONFIG.badgeFields,
        data.badge_fields
      );
      config.badgeCta = data.badge_cta || DEFAULT_SHARING_CONFIG.badgeCta;

      config.vbColor = data.vb_color || DEFAULT_SHARING_CONFIG.vbColor;
      config.vbFields = mergeBooleanRecord<VirtualBackgroundFieldToggles>(
        DEFAULT_SHARING_CONFIG.vbFields,
        data.vb_fields
      );
      config.vbSource = data.vb_source === "upload" ? "upload" : "library";
      config.vbImageUrl = data.vb_image_url || DEFAULT_SHARING_CONFIG.vbImageUrl;

      config.sigAvatarUrl = data.sig_avatar_url ?? profile.card.avatarUrl;
      config.sigBannerUrl = data.sig_banner_url ?? null;
      config.sigLinkUrl = data.sig_link_url?.trim() || publicProfileUrl;
      config.sigFields = mergeBooleanRecord<EmailSignatureFieldToggles>(
        DEFAULT_SHARING_CONFIG.sigFields,
        data.sig_fields
      );
      config.sigDisclaimer = data.sig_disclaimer ?? "";
    }
  }

  return {
    profile,
    config,
    publicProfileUrl,
    qrProfileUrl,
    sharingTableReady,
  };
}
