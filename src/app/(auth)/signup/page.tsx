import { Suspense } from "react";
import { redirect } from "next/navigation";
import { sanitizeRedirectPath } from "@/features/auth/auth.schemas";
import { AccountTypeSelection } from "@/features/auth/components/AccountTypeSelection";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : "";
  const safeNext = rawNext ? sanitizeRedirectPath(rawNext, "") : "";
  if (
    safeNext.startsWith("/join-workspace/") ||
    safeNext.startsWith("/workspaces/invite/")
  ) {
    const forward = new URLSearchParams({ next: safeNext });
    if (typeof params.email === "string" && params.email.trim()) {
      forward.set("email", params.email.trim());
    }
    redirect(`/register?${forward.toString()}`);
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB] text-sm text-gray-500">
          Loading account options...
        </div>
      }
    >
      <AccountTypeSelection />
    </Suspense>
  );
}
