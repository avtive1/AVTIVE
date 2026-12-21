import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { AddDetailsForm } from "@/features/onboarding/components/AddDetailsForm";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

type OnboardingDetailsPageProps = {
  searchParams: Promise<{ next?: string }>;
};

export default async function OnboardingDetailsPage({
  searchParams,
}: OnboardingDetailsPageProps) {
  const [state, params] = await Promise.all([
    getOnboardingState(),
    searchParams,
  ]);
  const nextPath = params.next ? sanitizeRedirectPath(params.next, "") : "";

  return (
    <AddDetailsForm
      userId={state.userId}
      fullName={state.fullName}
      initialEmail={state.email}
      initial={state.initial}
      avatarUrl={state.avatarUrl}
      initialTitle={state.title}
      initialOrganization={state.organization}
      linkedinUrl={state.linkedinUrl}
      nextPath={nextPath}
    />
  );
}
