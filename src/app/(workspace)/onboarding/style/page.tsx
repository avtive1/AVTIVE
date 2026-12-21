import { PickStyleStep } from "@/features/onboarding/components/PickStyleStep";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

type OnboardingStylePageProps = {
  searchParams?: Promise<{ source?: string; next?: string }>;
};

export default async function OnboardingStylePage({
  searchParams,
}: OnboardingStylePageProps) {
  const [state, sp] = await Promise.all([
    getOnboardingState(),
    searchParams ?? Promise.resolve({} as { source?: string; next?: string }),
  ]);

  return (
    <PickStyleStep
      state={state}
      source={typeof sp.source === "string" ? sp.source : ""}
      nextPath={typeof sp.next === "string" ? sp.next : ""}
    />
  );
}
