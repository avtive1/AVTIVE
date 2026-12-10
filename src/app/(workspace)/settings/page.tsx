import { GeneralSettingsEditor } from "@/features/cards/components/GeneralSettingsEditor";
import { getFullUserProfile } from "@/features/profile/profile.queries";

export default async function GeneralSettingsPage() {
  const profile = await getFullUserProfile();
  return <GeneralSettingsEditor initialProfile={profile} />;
}
