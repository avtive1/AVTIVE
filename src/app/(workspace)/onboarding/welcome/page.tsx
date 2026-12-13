import { redirect } from "next/navigation";
import { WelcomeVirtualWorld } from "@/features/onboarding/components/WelcomeVirtualWorld";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

type OnboardingWelcomePageProps = {
  searchParams: Promise<{ restart?: string }>;
};

export default async function OnboardingWelcomePage({
  searchParams,
}: OnboardingWelcomePageProps) {
  const [state, params] = await Promise.all([
    getOnboardingState(),
    searchParams,
  ]);
  const isRestart = params.restart === "1";

  // Returning users should not repeatedly see the first-time celebration
  // unless they explicitly restart onboarding.
  if (state.onboardingCompleted && !isRestart) {
    redirect("/dashboard");
  }

  return (
    <WelcomeVirtualWorld
      fullName={state.fullName}
      initial={state.initial}
      avatarUrl={state.avatarUrl}
    />
  );
}
