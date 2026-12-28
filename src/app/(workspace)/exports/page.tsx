import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { DashboardToolShell } from "@/features/dashboard/components/DashboardToolShell";
import { getFullUserProfile } from "@/features/profile/profile.queries";

export const dynamic = "force-dynamic";

export default async function ExportsPage() {
  const profile = await getFullUserProfile();

  return (
    <DashboardToolShell
      profile={profile}
      notifications={profile.notifications ?? []}
      title="Data Export"
      subtitle="Paused for V1 while we finalize export formats and permissions."
      badge="Coming Soon"
    >
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-2xs">
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-gray-100 text-gray-500">
          <Download className="size-5" />
        </div>
        <h2 className="text-base font-semibold text-gray-900">
          Data Export — Coming Soon
        </h2>
        <p className="mt-2 text-sm text-gray-500">
          This feature is not active in Avtive V1. No export jobs will run until
          it is released.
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
