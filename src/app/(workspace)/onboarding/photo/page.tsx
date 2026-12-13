import { redirect } from "next/navigation";
import { ProfilePhotoStep } from "@/features/onboarding/components/ProfilePhotoStep";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

type OnboardingPhotoPageProps = {
  searchParams: Promise<{ restart?: string }>;
};

export default async function OnboardingPhotoPage({
  searchParams,
}: OnboardingPhotoPageProps) {
  const [state, params] = await Promise.all([
    getOnboardingState(),
    searchParams,
  ]);
  const isRestart = params.restart === "1";

  // Returning users who already completed onboarding should not be forced back here.
  if (state.onboardingCompleted && !isRestart) {
    redirect("/dashboard");
  }

  // Existing users (or OAuth accounts) who already have a valid profile picture skip this step.
  if (state.avatarUrl) {
    redirect(isRestart ? "/onboarding/welcome?restart=1" : "/onboarding/welcome");
  }

  return (
    <ProfilePhotoStep
      fullName={state.fullName}
      initial={state.initial}
      initialAvatarUrl={state.avatarUrl}
    />
  );
}
