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
  searchParams: Promise<{ error?: string; next?: string; email?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const initialError = params.error
    ? CALLBACK_ERROR_MESSAGES[params.error] ?? ""
    : "";
  const nextPath = params.next ? sanitizeRedirectPath(params.next, "") : "";
  const initialEmail = (params.email ?? "").trim();

  return (
    <LoginForm
      initialError={initialError}
      initialEmail={initialEmail}
      nextPath={nextPath}
    />
  );
}
