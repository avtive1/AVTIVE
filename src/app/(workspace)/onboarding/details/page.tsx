import { AddDetailsForm } from "@/features/onboarding/components/AddDetailsForm";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

export default async function OnboardingDetailsPage() {
  const state = await getOnboardingState();

  return (
    <AddDetailsForm
      fullName={state.fullName}
      initial={state.initial}
      avatarUrl={state.avatarUrl}
      initialTitle={state.title}
      initialOrganization={state.organization}
      linkedinUrl={state.linkedinUrl}
    />
  );
}
