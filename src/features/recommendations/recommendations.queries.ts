import { getFullUserProfile } from "@/features/profile/profile.queries";
import type { UserProfileBundle } from "@/features/profile/profile.types";
import { isEmailProviderConfigured } from "@/lib/providers/email";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type {
  RecommendationRecord,
  RecommendationRequestRecord,
  RecommendationRequestStatus,
  RecommendationStatus,
} from "./recommendations.types";

export type RecommendationsBundle = {
  profile: UserProfileBundle;
  requests: RecommendationRequestRecord[];
  recommendations: RecommendationRecord[];
  emailConfigured: boolean;
  tablesReady: boolean;
};

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.message?.includes("schema cache") === true
  );
}

export async function getRecommendationsBundle(): Promise<RecommendationsBundle> {
  const profile = await getFullUserProfile();
  const scopedWorkspaceId = profile.activeWorkspace.isPersonal
    ? null
    : profile.activeWorkspace.id;

  if (!isPublicSupabaseConfigured()) {
    return {
      profile,
      requests: [],
      recommendations: [],
      emailConfigured: isEmailProviderConfigured(),
      tablesReady: false,
    };
  }

  const supabase = await createClient();
  const reqBase = supabase
    .from("recommendation_requests")
    .select(
      "id, workspace_id, recommender_email, recommender_name, relationship, position, request_message, status, expires_at, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  const recBase = supabase
    .from("recommendations")
    .select(
      "id, request_id, workspace_id, recommender_name, recommender_email, recommender_position, relationship, rating, content, status, reviewed_at, published_at, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  const [reqRes, recRes] = await Promise.all([
    scopedWorkspaceId
      ? reqBase.eq("workspace_id", scopedWorkspaceId)
      : reqBase.eq("owner_user_id", profile.userId).is("workspace_id", null),
    scopedWorkspaceId
      ? recBase.eq("workspace_id", scopedWorkspaceId)
      : recBase.eq("owner_user_id", profile.userId).is("workspace_id", null),
  ]);

  if (isMissingTableError(reqRes.error) || isMissingTableError(recRes.error)) {
    return {
      profile,
      requests: [],
      recommendations: [],
      emailConfigured: isEmailProviderConfigured(),
      tablesReady: false,
    };
  }

  const requests: RecommendationRequestRecord[] = (reqRes.data ?? []).map(
    (row) => ({
      id: row.id,
      workspaceId: row.workspace_id,
      recommenderEmail: row.recommender_email,
      recommenderName: row.recommender_name ?? "",
      relationship: row.relationship,
      position: row.position,
      requestMessage: row.request_message ?? "",
      status: row.status as RecommendationRequestStatus,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    })
  );

  const recommendations: RecommendationRecord[] = (recRes.data ?? []).map(
    (row) => ({
      id: row.id,
      requestId: row.request_id,
      workspaceId: row.workspace_id,
      recommenderName: row.recommender_name,
      recommenderEmail: row.recommender_email,
      recommenderPosition: row.recommender_position,
      relationship: row.relationship,
      rating: row.rating,
      content: row.content,
      status: row.status as RecommendationStatus,
      reviewedAt: row.reviewed_at,
      publishedAt: row.published_at,
      createdAt: row.created_at,
    })
  );

  return {
    profile,
    requests,
    recommendations,
    emailConfigured: isEmailProviderConfigured(),
    tablesReady: true,
  };
}
