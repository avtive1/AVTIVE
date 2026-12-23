import { redirect } from "next/navigation";

/**
 * Extra card-completion onboarding screen has been removed.
 * Active journey: Welcome -> Get Started -> Pick Your Style -> Add Details -> Dashboard.
 */
export default function OnboardingCardPage() {
  redirect("/dashboard");
}
