import { EmailSignatureSection } from "@/features/sharing/components/EmailSignatureSection";
import { getSharingWorkspaceBundle } from "@/features/sharing/sharing.queries";

export default async function SharingEmailSignaturePage() {
  const bundle = await getSharingWorkspaceBundle();
  return <EmailSignatureSection bundle={bundle} />;
}
