import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { AddDetailsForm } from "@/features/onboarding/components/AddDetailsForm";
import { getOnboardingState } from "@/features/onboarding/onboarding.queries";

type OnboardingDetailsPageProps = {
  searchParams: Promise<{ next?: string; source?: string }>;
};

export default async function OnboardingDetailsPage({
  searchParams,
}: OnboardingDetailsPageProps) {
  const [state, params] = await Promise.all([
    getOnboardingState(),
    searchParams,
  ]);
  const nextPath = params.next ? sanitizeRedirectPath(params.next, "") : "";
  const source = typeof params.source === "string" ? params.source : "";

  return (
    <AddDetailsForm
      userId={state.userId}
      fullName={state.fullName}
      initialEmail={state.contactEmail}
      initialLocation={state.location}
      accountType={state.accountType}
      teamPromptCompleted={Boolean(state.teamPromptCompleted)}
      initial={state.initial}
      avatarUrl={state.avatarUrl}
      initialTitle={state.title}
      initialOrganization={state.organization}
      initialAbout={state.about}
      initialCountryCode={state.countryCode}
      initialPhone={state.phone}
      initialWebsite={state.websiteUrl}
      initialSkills={state.skills}
      initialServices={state.services}
      initialSocialLinks={state.socialLinks}
      initialPortfolioLinks={state.portfolioLinks}
      linkedinUrl={state.linkedinUrl}
      serverDraft={state.serverDraft}
      source={source}
      nextPath={nextPath}
    />
  );
}
