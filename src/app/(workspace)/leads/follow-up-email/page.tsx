import Link from "next/link";
import { Clock } from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import { getDashboardOverview } from "@/features/dashboard/dashboard.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";

export const dynamic = "force-dynamic";

export default async function FollowUpEmailPage() {
  const [profile, overview] = await Promise.all([
    getFullUserProfile(),
    getDashboardOverview(),
  ]);

  return (
    <DashboardToolShell
      profile={profile}
      notifications={overview.notifications}
      title="Follow-up"
      subtitle="Coming soon."
      badge="Coming Soon"
    >
      <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-2xs">
        <Clock className="mx-auto size-8 text-gray-400" />
        <h2 className="mt-3 text-base font-semibold text-gray-900">
          Coming Soon
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Automated follow-up emails are temporarily unavailable in V1.
        </p>
        <Link
          href="/profile"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-[#335CFF] px-5 text-sm font-medium text-white hover:bg-[#294EE0]"
        >
          Back to Profile
        </Link>
      </div>
    </DashboardToolShell>
  );
}
