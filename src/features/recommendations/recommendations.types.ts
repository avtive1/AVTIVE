export type RecommendationStatus =
  | "submitted"
  | "pending_approval"
  | "accepted"
  | "rejected"
  | "published_on_profile";

export type RecommendationRequestStatus =
  | "pending"
  | "submitted"
  | "expired"
  | "cancelled";

export type RecommendationRequestRecord = {
  id: string;
  workspaceId: string | null;
  recommenderEmail: string;
  recommenderName: string;
  relationship: string;
  position: string;
  requestMessage: string;
  status: RecommendationRequestStatus;
  expiresAt: string;
  createdAt: string;
};

export type RecommendationRecord = {
  id: string;
  requestId: string | null;
  workspaceId: string | null;
  recommenderName: string;
  recommenderEmail: string;
  recommenderPosition: string;
  relationship: string;
  rating: number;
  content: string;
  status: RecommendationStatus;
  reviewedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
};

export const RECOMMENDATION_RELATIONSHIPS = [
  "Client",
  "Manager",
  "Direct Report",
  "Colleague",
  "Business Partner",
  "Mentor",
  "Vendor / Supplier",
  "Other",
] as const;

/**
 * Validates V1 Recommendation lifecycle transitions (`REC.03`):
 * Submitted recommendations always enter `pending_approval` and can only be published
 * after explicit owner review/approval.
 */
export function canTransitionRecommendationStatus(
  from: RecommendationStatus,
  to: RecommendationStatus
): boolean {
  if (from === to) return true;
  switch (from) {
    case "submitted":
      return to === "pending_approval" || to === "accepted" || to === "rejected";
    case "pending_approval":
      return (
        to === "accepted" ||
        to === "published_on_profile" ||
        to === "rejected"
      );
    case "accepted":
      return to === "published_on_profile" || to === "rejected";
    case "published_on_profile":
      return to === "accepted" || to === "rejected";
    case "rejected":
      return to === "accepted" || to === "published_on_profile";
  }
}
