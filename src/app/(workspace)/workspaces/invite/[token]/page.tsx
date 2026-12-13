import { requireAuthenticatedUser } from "@/features/auth/auth.queries";
import { WorkspaceInviteAcceptCard } from "@/features/workspaces/components/WorkspaceInviteAcceptCard";
import { getWorkspaceInvitePreviewByToken } from "@/features/workspaces/workspaces.queries";

type WorkspaceInvitePageProps = {
  params: Promise<{ token: string }>;
};

export default async function WorkspaceInvitePage({
  params,
}: WorkspaceInvitePageProps) {
  const [user, { token }] = await Promise.all([
    requireAuthenticatedUser(),
    params,
  ]);
  const preview = await getWorkspaceInvitePreviewByToken(token);

  return (
    <WorkspaceInviteAcceptCard
      token={token}
      signedInEmail={user.email ?? ""}
      preview={preview}
    />
  );
}
