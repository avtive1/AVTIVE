import { getExportsBundle } from "@/features/exports/exports.queries";
import { ExportsWorkspace } from "@/features/exports/components/ExportsWorkspace";

export const dynamic = "force-dynamic";

export default async function ExportsPage() {
  const bundle = await getExportsBundle();

  return (
    <ExportsWorkspace
      profile={bundle.profile}
      initialExports={bundle.exports}
      canExportContacts={bundle.canExportContacts}
      canExportNotes={bundle.canExportNotes}
      tablesReady={bundle.tablesReady}
    />
  );
}
