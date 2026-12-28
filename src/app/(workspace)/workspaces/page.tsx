import { getUserNotifications } from "@/features/dashboard/integrations.queries";
import { getFullUserProfile } from "@/features/profile/profile.queries";
import { WorkspacesManager } from "@/features/workspaces/components/WorkspacesManager";
import {
  getUserWorkspacesState,
  getWorkspaceCollaborationData,
} from "@/features/workspaces/workspaces.queries";
import { canManageWorkspaceMembers } from "@/features/workspaces/workspaces.schemas";

export const dynamic = "force-dynamic";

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
  const personalDefaultName = `${profile.firstName}'s Workspace`;
  const [notifications, collab, wsState] = await Promise.all([
    getUserNotifications(profile.userId),
    getWorkspaceCollaborationData(profile.activeWorkspace.id, canViewInvites),
    getUserWorkspacesState(profile.userId, personalDefaultName),
  ]);

  return (
    <WorkspacesManager
      profile={profile}
      notifications={notifications}
      members={collab.members}
      invitations={collab.invitations}
      viewerShares={collab.viewerShares}
      joinRequests={collab.joinRequests}
      inactiveOwnedWorkspaces={wsState.inactiveOwnedWorkspaces}
      ownedWorkspaceCount={wsState.ownedWorkspaceCount}
      openCreateInitially={params.create === "1"}
    />
  );
}
