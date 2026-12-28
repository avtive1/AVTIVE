import Link from "next/link";
import { ArrowLeft, Link2 } from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import { getFullUserProfile } from "@/features/profile/profile.queries";

export const dynamic = "force-dynamic";

export default async function DashboardLinkedAccountsPage() {
  const profile = await getFullUserProfile();

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Linked Accounts"
      subtitle="External social account linking is paused for Avtive V1."
      badge="Coming Soon"
    >
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-2xs">
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-gray-100 text-gray-500">
          <Link2 className="size-5" />
        </div>
        <h2 className="text-base font-semibold text-gray-900">
          Linked Accounts — Coming Soon
        </h2>
        <p className="mt-2 text-sm text-gray-500">
          This feature is paused for V1 while third-party OAuth integrations are
          completed. Your existing sign-in methods remain active.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#335CFF] px-4 text-sm font-medium text-white hover:bg-[#294EE0]"
        >
          <ArrowLeft className="size-4" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    </DashboardToolShell>
  );
}
