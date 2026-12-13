import { getUserNotifications } from "@/features/dashboard/integrations.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import { WorkspacesManager } from "@/features/workspaces/components/WorkspacesManager";
import { getWorkspaceCollaborationData } from "@/features/workspaces/workspaces.queries";
import { canManageWorkspaceMembers } from "@/features/workspaces/workspaces.schemas";

type WorkspacesPageProps = {
  searchParams: Promise<{ create?: string }>;
};

export default async function WorkspacesPage({
  searchParams,
}: WorkspacesPageProps) {
  const [profile, params] = await Promise.all([
    getFullUserProfile(),
    searchParams,
  ]);

  const canViewInvites = canManageWorkspaceMembers(profile.activeWorkspace.role);
  const [notifications, collab] = await Promise.all([
    getUserNotifications(profile.userId),
    getWorkspaceCollaborationData(profile.activeWorkspace.id, canViewInvites),
  ]);

  return (
    <WorkspacesManager
      profile={profile}
      notifications={notifications}
      members={collab.members}
      invitations={collab.invitations}
      openCreateInitially={params.create === "1"}
    />
  );
}
