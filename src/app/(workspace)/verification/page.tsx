import { getVerificationBundle } from "@/features/verification/verification.queries";
import { VerificationWorkspace } from "@/features/verification/components/VerificationWorkspace";

export const dynamic = "force-dynamic";

export default async function VerificationPage() {
  const bundle = await getVerificationBundle();

  return (
    <VerificationWorkspace
      profile={bundle.profile}
      initialSubmissions={bundle.submissions}
      isVerified={bundle.isVerified}
      emailVerified={bundle.emailVerified}
      tablesReady={bundle.tablesReady}
    />
  );
}
