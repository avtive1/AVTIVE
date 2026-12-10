import { ProfileSettingsEditor } from "@/features/profile/components/ProfileSettingsEditor";
import { getFullUserProfile } from "@/features/profile/profile.queries";

export default async function ProfileSettingsPage() {
  const profile = await getFullUserProfile();
  return (
    <ProfileSettingsEditor
      initialProfile={profile}
      initialSection="user-info"
    />
  );
}
