import crypto from "node:crypto";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import { PublicRecommendationForm } from "@/features/recommendations/components/PublicRecommendationForm";
import { isServerSupabaseAdminConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

type RecommendationPreviewPayload = {
  ok?: boolean;
  status?: string;
  error?: string;
  owner_name?: string;
  recipient_name?: string;
  workspace_name?: string | null;
  relationship?: string;
  position?: string;
  request_message?: string | null;
  recommender_name?: string | null;
};

export default async function PublicRecommendationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const cleanToken = (token ?? "").trim();

  let preview: RecommendationPreviewPayload | null = null;

  if (cleanToken && isServerSupabaseAdminConfigured()) {
    const tokenHash = crypto
      .createHash("sha256")
      .update(cleanToken)
      .digest("hex");
    const admin = createAdminClient();
    const { data } = await admin.rpc("get_recommendation_request_preview", {
      p_token_hash: tokenHash,
    });
    if (data && typeof data === "object" && !Array.isArray(data)) {
      preview = data as unknown as RecommendationPreviewPayload;
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F9FAFB] px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex justify-center">
          <AvtiveLogo href="/" />
        </div>

        {preview && (preview.status === "pending" || preview.ok) ? (
          <PublicRecommendationForm
            token={cleanToken}
            recipientName={
              preview.owner_name || preview.recipient_name || "Avtive Member"
            }
            relationship={preview.relationship || "Colleague"}
            position={preview.position || "Professional"}
            requestMessage={preview.request_message}
            defaultRecommenderName={preview.recommender_name}
          />
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
            <h1 className="text-base font-semibold text-gray-900">
              Recommendation Link Unavailable
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
              {preview?.status === "already_submitted" ||
              preview?.error === "already_submitted"
                ? "A recommendation has already been submitted using this invitation link."
                : preview?.status === "expired" || preview?.error === "expired"
                  ? "This recommendation invitation link has expired."
                  : "This recommendation invitation link is invalid or no longer active."}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
