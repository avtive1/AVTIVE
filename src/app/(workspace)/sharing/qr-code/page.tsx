import { QrCodeSection } from "@/features/sharing/components/QrCodeSection";
import { getSharingWorkspaceBundle } from "@/features/sharing/sharing.queries";

export default async function SharingQrCodePage() {
  const bundle = await getSharingWorkspaceBundle();
  return <QrCodeSection bundle={bundle} />;
}
