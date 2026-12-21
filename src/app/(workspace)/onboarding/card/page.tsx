import { DigitalCardStep } from "@/features/onboarding/components/DigitalCardStep";
import { getFullUserProfile } from "@/features/profile/profile.queries";

type OnboardingCardPageProps = {
  searchParams?: Promise<{ next?: string }>;
};

export default async function OnboardingCardPage({
  searchParams,
}: OnboardingCardPageProps) {
  const [profile, sp] = await Promise.all([
    getFullUserProfile(),
    searchParams ?? Promise.resolve({} as { next?: string }),
  ]);

  return (
    <DigitalCardStep
      profile={profile}
      nextPath={typeof sp.next === "string" ? sp.next : ""}
    />
  );
}
