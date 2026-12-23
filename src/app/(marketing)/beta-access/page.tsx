import { redirect } from "next/navigation";

/**
 * Legacy /beta-access waitlist screen has been removed per product requirements.
 * Redirect visitors cleanly to the unified /welcome authentication entry screen.
 */
export default function BetaAccessPage() {
  redirect("/welcome");
}
