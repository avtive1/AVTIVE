import { calculateProfileCompletion } from "@/features/dashboard/dashboard.utils";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CardPreviewData } from "./cards.types";

export type CardShareEligibility = {
  exists: boolean;
  isPublic: boolean;
  isWorkspaceCard: boolean;
  ownerUserId: string | null;
  completionPercent: number;
  isShareable: boolean;
  reason: "eligible" | "incomplete" | "private" | "not_found" | "error";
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
 * Evaluates whether a digital card exists, is public, and meets the mandatory 100%
 * profile completion rule using the canonical `calculateProfileCompletion` helper
 * on unmasked persisted rows (including empty-string-safe `company_profiles.company_name`
 * fallback for personal cards). Returns ONLY non-PII eligibility metadata.
 */
export async function getCardShareEligibilityBySlug(
  rawSlug: string,
  fallbackCard?: CardPreviewData | null
): Promise<CardShareEligibility> {
  const slug = rawSlug.trim().toLowerCase();

  if (slug && isServerSupabaseAdminConfigured()) {
    try {
      const admin = createAdminClient();
      const { data: profileRow, error: profileErr } = await admin
        .from("profiles")
        .select("id, name, title, organization, about, avatar_url, is_public")
        .eq("username_slug", slug)
        .maybeSingle();

      if (profileErr) {
        return {
          exists: false,
          isPublic: false,
          isWorkspaceCard: false,
          ownerUserId: null,
          completionPercent: 0,
          isShareable: false,
          reason: "error",
        };
      }

      if (profileRow?.id) {
        const [contactRes, linksRes, expertiseRes, companyRes] = await Promise.all([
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
          admin
            .from("company_profiles")
            .select("company_name")
            .eq("user_id", profileRow.id)
            .maybeSingle(),
        ]);

        const effectiveOrganization =
          profileRow.organization?.trim() ||
          companyRes.data?.company_name?.trim() ||
          "";

        const contactConfigured = Boolean(
          contactRes.data?.email?.trim() &&
            (contactRes.data?.phone?.trim() || contactRes.data?.address?.trim())
        );

        const completionPercent = calculateProfileCompletion({
          fullName: profileRow.name?.trim() || "",
          title: profileRow.title?.trim() || "",
          organization: effectiveOrganization,
          about: profileRow.about?.trim() || "",
          avatarUrl: profileRow.avatar_url?.trim() || null,
          linksCount: linksRes.count ?? 0,
          contactConfigured,
          skillsCount:
            countSkills(expertiseRes.data?.skills) +
            countNonEmptyStrings(expertiseRes.data?.services),
        });

        const isPublic = profileRow.is_public !== false;
        const isShareable = isPublic && completionPercent >= 100;

        return {
          exists: true,
          isPublic,
          isWorkspaceCard: false,
          ownerUserId: profileRow.id,
          completionPercent,
          isShareable,
          reason: !isPublic
            ? "private"
            : completionPercent < 100
              ? "incomplete"
              : "eligible",
        };
      }

      const { data: wsCardRow, error: wsErr } = await admin
        .from("workspace_cards")
        .select(
          "workspace_id, name, title, organization, about, avatar_url, is_public, contact_email, contact_phone, contact_address, social_links, skills, services"
        )
        .eq("username_slug", slug)
        .maybeSingle();

      if (wsErr) {
        return {
          exists: false,
          isPublic: false,
          isWorkspaceCard: true,
          ownerUserId: null,
          completionPercent: 0,
          isShareable: false,
          reason: "error",
        };
      }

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

        const isPublic = wsCardRow.is_public !== false;
        const isShareable = isPublic && completionPercent >= 100;

        return {
          exists: true,
          isPublic,
          isWorkspaceCard: true,
          ownerUserId,
          completionPercent,
          isShareable,
          reason: !isPublic
            ? "private"
            : completionPercent < 100
              ? "incomplete"
              : "eligible",
        };
      }

      return {
        exists: false,
        isPublic: false,
        isWorkspaceCard: false,
        ownerUserId: null,
        completionPercent: 0,
        isShareable: false,
        reason: "not_found",
      };
    } catch {
      return {
        exists: false,
        isPublic: false,
        isWorkspaceCard: false,
        ownerUserId: null,
        completionPercent: 0,
        isShareable: false,
        reason: "error",
      };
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
    const isShareable = fallbackCard.isPublic && completionPercent >= 100;
    return {
      exists: true,
      isPublic: fallbackCard.isPublic,
      isWorkspaceCard: false,
      ownerUserId: null,
      completionPercent,
      isShareable,
      reason: !fallbackCard.isPublic
        ? "private"
        : completionPercent < 100
          ? "incomplete"
          : "eligible",
    };
  }

  return {
    exists: false,
    isPublic: false,
    isWorkspaceCard: false,
    ownerUserId: null,
    completionPercent: 0,
    isShareable: false,
    reason: "not_found",
  };
}
