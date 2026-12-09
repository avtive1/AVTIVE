import { WelcomeVirtualWorld } from "@/features/onboarding/components/WelcomeVirtualWorld";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

export default async function OnboardingWelcomePage() {
  const state = await getOnboardingState();

  return (
    <WelcomeVirtualWorld
      fullName={state.fullName}
      initial={state.initial}
      avatarUrl={state.avatarUrl}
    />
  );
}
