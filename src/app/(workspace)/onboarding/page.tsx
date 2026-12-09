import { GetStartedView } from "@/features/onboarding/components/GetStartedView";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

export default async function OnboardingGetStartedPage() {
  const state = await getOnboardingState();

  return (
    <GetStartedView
      userId={state.userId}
      fullName={state.fullName}
      firstName={state.firstName}
      initial={state.initial}
      avatarUrl={state.avatarUrl}
      linkedinUrl={state.linkedinUrl}
    />
  );
}
