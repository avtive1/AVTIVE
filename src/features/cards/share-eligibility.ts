import { calculateProfileCompletion } from "@/features/dashboard/dashboard.utils";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CardPreviewData } from "./cards.types";

export type CardShareEligibility = {
  ownerUserId: string | null;
  completionPercent: number;
  isShareable: boolean;
};

function countNonEmptyStrings(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  return raw.filter((item) => typeof item === "string" && item.trim().length > 0).length;
}

function countSkills(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  return raw.filter((entry) => {
    if (typeof entry === "string") return entry.trim().length > 0;
    if (entry && typeof entry === "object") {
      const name = (entry as Record<string, unknown>).name;
      return typeof name === "string" && name.trim().length > 0;
    }
    return false;
  }).length;
}

function countSocialLinks(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  return raw.filter((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const rec = entry as Record<string, unknown>;
    return (
      typeof rec.platform === "string" &&
      rec.platform.trim().length > 0 &&
      typeof rec.username === "string" &&
      rec.username.trim().length > 0
    );
  }).length;
}

/**
 * Evaluates whether a digital card meets the mandatory 100% profile completion rule
 * using the canonical `calculateProfileCompletion` helper on unmasked persisted rows.
 * Returns ONLY non-PII eligibility metadata (`ownerUserId`, `completionPercent`, `isShareable`).
 */
export async function getCardShareEligibilityBySlug(
  rawSlug: string,
  fallbackCard?: CardPreviewData | null
): Promise<CardShareEligibility> {
  const slug = rawSlug.trim().toLowerCase();

  if (slug && isServerSupabaseAdminConfigured()) {
    try {
      const admin = createAdminClient();
      const { data: profileRow } = await admin
        .from("profiles")
        .select("id, name, title, organization, about, avatar_url")
        .eq("username_slug", slug)
        .maybeSingle();

      if (profileRow?.id) {
        const [contactRes, linksRes, expertiseRes] = await Promise.all([
          admin
            .from("contact_information")
            .select("email, phone, address")
            .eq("user_id", profileRow.id)
            .maybeSingle(),
          admin
            .from("social_links")
            .select("id", { count: "exact", head: true })
            .eq("user_id", profileRow.id),
          admin
            .from("profile_expertise_skills")
            .select("skills, services")
            .eq("user_id", profileRow.id)
            .maybeSingle(),
        ]);

        const contactConfigured = Boolean(
          contactRes.data?.email?.trim() &&
            (contactRes.data?.phone?.trim() || contactRes.data?.address?.trim())
        );

        const completionPercent = calculateProfileCompletion({
          fullName: profileRow.name?.trim() || "",
          title: profileRow.title?.trim() || "",
          organization: profileRow.organization?.trim() || "",
          about: profileRow.about?.trim() || "",
          avatarUrl: profileRow.avatar_url?.trim() || null,
          linksCount: linksRes.count ?? 0,
          contactConfigured,
          skillsCount:
            countSkills(expertiseRes.data?.skills) +
            countNonEmptyStrings(expertiseRes.data?.services),
        });

        return {
          ownerUserId: profileRow.id,
          completionPercent,
          isShareable: completionPercent >= 100,
        };
      }

      const { data: wsCardRow } = await admin
        .from("workspace_cards")
        .select(
          "workspace_id, name, title, organization, about, avatar_url, contact_email, contact_phone, contact_address, social_links, skills, services"
        )
        .eq("username_slug", slug)
        .maybeSingle();

      if (wsCardRow) {
        const contactConfigured = Boolean(
          wsCardRow.contact_email?.trim() &&
            (wsCardRow.contact_phone?.trim() || wsCardRow.contact_address?.trim())
        );

        const completionPercent = calculateProfileCompletion({
          fullName: wsCardRow.name?.trim() || "",
          title: wsCardRow.title?.trim() || "",
          organization: wsCardRow.organization?.trim() || "",
          about: wsCardRow.about?.trim() || "",
          avatarUrl: wsCardRow.avatar_url?.trim() || null,
          linksCount: countSocialLinks(wsCardRow.social_links),
          contactConfigured,
          skillsCount:
            countSkills(wsCardRow.skills) +
            countNonEmptyStrings(wsCardRow.services),
        });

        let ownerUserId: string | null = null;
        if (wsCardRow.workspace_id) {
          const { data: wsRow } = await admin
            .from("workspaces")
            .select("owner_user_id")
            .eq("id", wsCardRow.workspace_id)
            .maybeSingle();
          ownerUserId = wsRow?.owner_user_id ?? null;
        }

        return {
          ownerUserId,
          completionPercent,
          isShareable: completionPercent >= 100,
        };
      }
    } catch {
      // Fall through to conservative fallback check
    }
  }

  if (fallbackCard) {
    const completionPercent = calculateProfileCompletion({
      fullName: fallbackCard.name,
      title: fallbackCard.title,
      organization: fallbackCard.organization,
      about: fallbackCard.about,
      avatarUrl: fallbackCard.avatarUrl,
      linksCount: fallbackCard.socialLinks.length,
      contactConfigured: Boolean(
        fallbackCard.contact.email.trim() &&
          (fallbackCard.contact.phone.trim() ||
            fallbackCard.contact.address.trim())
      ),
      skillsCount:
        fallbackCard.expertise.skills.length +
        fallbackCard.expertise.services.length,
    });
    return {
      ownerUserId: null,
      completionPercent,
      isShareable: completionPercent >= 100,
    };
  }

  return {
    ownerUserId: null,
    completionPercent: 0,
    isShareable: false,
  };
}
