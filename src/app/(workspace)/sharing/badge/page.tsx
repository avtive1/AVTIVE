import { EventBadgeSection } from "@/features/sharing/components/EventBadgeSection";
import { getSharingWorkspaceBundle } from "@/features/sharing/sharing.queries";

export default async function SharingBadgePage() {
  const bundle = await getSharingWorkspaceBundle();
  return <EventBadgeSection bundle={bundle} />;
}
