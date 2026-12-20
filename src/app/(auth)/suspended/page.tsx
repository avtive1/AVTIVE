import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AvtiveLogo } from "@/components/layout/AvtiveLogo";
import {
  getActiveAccountSuspension,
  getCurrentUser,
} from "@/features/auth/auth.queries";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SuspendedAccountPage() {
  const user = await getCurrentUser();
  const suspension = user
    ? await getActiveAccountSuspension(user.id)
    : { suspended: false, reason: null };

  async function handleSignOut() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mb-6 flex justify-center">
          <AvtiveLogo href="/" />
        </div>
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <ShieldAlert className="size-6" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-gray-900">
          Account Suspended
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Your Avtive account is currently suspended. Your existing data has been
          preserved, but workspace access and public card sharing are temporarily
          restricted.
        </p>
        {suspension.reason ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-left text-xs text-red-800">
            <p className="font-semibold">Suspension Notice</p>
            <p className="mt-1">{suspension.reason}</p>
          </div>
        ) : null}
        <p className="mt-4 text-xs text-gray-500">
          Need help? Contact Avtive Support at{" "}
          <a
            href="mailto:support@avtive.app"
            className="font-medium text-[#335CFF] hover:underline"
          >
            support@avtive.app
          </a>
          .
        </p>
        <div className="mt-6 flex flex-col gap-2">
          {user ? (
            <form action={handleSignOut}>
              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-gray-900 text-sm font-medium text-white hover:bg-gray-800"
              >
                Sign Out
              </button>
            </form>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#335CFF] text-sm font-medium text-white hover:bg-[#294EE0]"
            >
              Return to Login
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
