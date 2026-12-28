import { JoinWorkspaceCard } from "@/features/workspaces/components/JoinWorkspaceCard";
import { getWorkspaceShareJoinPreviewByToken } from "@/features/workspaces/workspaces.queries";

export const dynamic = "force-dynamic";

type JoinWorkspacePageProps = {
  params: Promise<{ token: string }>;
};

export default async function JoinWorkspacePage({
  params,
}: JoinWorkspacePageProps) {
  const { token } = await params;
  const preview = await getWorkspaceShareJoinPreviewByToken(token);

  return <JoinWorkspaceCard token={token} preview={preview} />;
}
