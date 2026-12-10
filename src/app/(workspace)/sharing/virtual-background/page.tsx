import { VirtualBackgroundSection } from "@/features/sharing/components/VirtualBackgroundSection";
import { getSharingWorkspaceBundle } from "@/features/sharing/sharing.queries";

export default async function SharingVirtualBackgroundPage() {
  const bundle = await getSharingWorkspaceBundle();
  return <VirtualBackgroundSection bundle={bundle} />;
}
