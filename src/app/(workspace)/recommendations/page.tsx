import { getRecommendationsBundle } from "@/features/recommendations/recommendations.queries";
import { RecommendationsWorkspace } from "@/features/recommendations/components/RecommendationsWorkspace";

export const dynamic = "force-dynamic";

export default async function RecommendationsPage() {
  const bundle = await getRecommendationsBundle();

  return (
    <RecommendationsWorkspace
      profile={bundle.profile}
      initialRequests={bundle.requests}
      initialRecommendations={bundle.recommendations}
      emailConfigured={bundle.emailConfigured}
      tablesReady={bundle.tablesReady}
    />
  );
}
