import { getPlatformAdminBundle } from "@/features/admin/admin.queries";
import { PlatformAdminWorkspace } from "@/features/admin/components/PlatformAdminWorkspace";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  const bundle = await getPlatformAdminBundle();

  return (
    <PlatformAdminWorkspace
      profile={bundle.profile}
      adminRole={bundle.adminRole}
      initialUsers={bundle.users}
      initialVerifications={bundle.verifications}
      initialReports={bundle.reports}
      initialAdminActions={bundle.adminActions}
      adminConfigured={bundle.adminConfigured}
    />
  );
}
