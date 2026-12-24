import { extractAttributionParams } from "@/features/auth/account-type-intent";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { LoginForm } from "@/features/auth/components/LoginForm";

const CALLBACK_ERROR_MESSAGES: Record<string, string> = {
  auth_not_configured:
    "Authentication service is not configured yet. Configure Supabase environment variables to continue.",
  google_not_configured:
    "Google sign-in is not enabled in Supabase Auth yet. Enable Google under Supabase Dashboard -> Authentication -> Providers.",
  auth_callback_failed:
    "The authentication or recovery link is invalid or has expired. Please try again.",
};

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const rawReason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email;

  const initialError = rawError
    ? CALLBACK_ERROR_MESSAGES[rawError] ?? ""
    : rawReason === "session_expired"
      ? "Your session expired due to inactivity. Please log in again to continue."
      : "";
  const nextPath = rawNext ? sanitizeRedirectPath(rawNext, "") : "";
  const initialEmail = (rawEmail ?? "").trim();
  const attribution = extractAttributionParams(params);

  return (
    <LoginForm
      initialError={initialError}
      initialEmail={initialEmail}
      nextPath={nextPath}
      attribution={attribution}
    />
  );
}
