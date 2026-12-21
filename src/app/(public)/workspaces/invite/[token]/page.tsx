import crypto from "node:crypto";
import { headers } from "next/headers";
import { getCurrentUser } from "@/features/auth/auth.queries";
import { WorkspaceInviteAcceptCard } from "@/features/workspaces/components/WorkspaceInviteAcceptCard";
import {
  getPublicWorkspaceInvitePreviewByToken,
  getWorkspaceInvitePreviewByToken,
} from "@/features/workspaces/workspaces.queries";
import { isPublicSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type WorkspaceInvitePageProps = {
  params: Promise<{ token: string }>;
};

function resolveHeaderIpHash(headerStore: Headers): string {
  const forwarded =
    headerStore.get("x-vercel-forwarded-for") ||
    headerStore.get("x-forwarded-for") ||
    headerStore.get("x-real-ip") ||
    "unknown";
  const ip = forwarded.split(",")[0]?.trim() || "unknown";
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 24);
}

/**
 * Public-accessible workspace invitation page (`/workspaces/invite/[token]`).
 * - Unauthenticated invitees immediately see workspace name, logo, invited email, role,
 *   and Login / Create Account / Google Sign-In actions preserving `?next=`.
 * - Authenticated invitees get email-match validation, optional Personal Profile Setup
 *   routing before acceptance, and one-click Accept / Decline.
 */
export default async function WorkspaceInvitePage({
  params,
}: WorkspaceInvitePageProps) {
  const [{ token }, user, headerStore] = await Promise.all([
    params,
    getCurrentUser(),
    headers(),
  ]);

  if (!user) {
    const rateKey = `ws-invite-preview:${resolveHeaderIpHash(headerStore)}`;
    const preview = await getPublicWorkspaceInvitePreviewByToken(token, rateKey);
    return (
      <WorkspaceInviteAcceptCard
        token={token}
        isAuthenticated={false}
        signedInEmail=""
        needsProfileSetup={false}
        preview={preview}
      />
    );
  }

  const [authPreview, publicDetails] = await Promise.all([
    getWorkspaceInvitePreviewByToken(token),
    getPublicWorkspaceInvitePreviewByToken(
      token,
      `ws-invite-auth:${user.id.slice(0, 16)}`
    ),
  ]);

  // Merge safe invitedEmail/department/type metadata when authenticated RPC returns pending
  const preview =
    authPreview.status === "pending" && publicDetails.status === "pending"
      ? {
          ...authPreview,
          invitedEmail: authPreview.invitedEmail ?? publicDetails.invitedEmail,
          departmentName:
            authPreview.departmentName ?? publicDetails.departmentName,
          workspaceType:
            authPreview.workspaceType ?? publicDetails.workspaceType,
        }
      : authPreview;

  // Check whether authenticated user has completed required Personal Profile Setup
  let needsProfileSetup = false;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const hasMetaCompleted = Boolean(meta.onboarding_completed);
  if (!hasMetaCompleted && isPublicSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data: profileRow } = await supabase
        .from("profiles")
        .select("name, title")
        .eq("id", user.id)
        .maybeSingle();
      needsProfileSetup = !profileRow?.name?.trim() || !profileRow?.title?.trim();
    } catch {
      needsProfileSetup = false;
    }
  }

  return (
    <WorkspaceInviteAcceptCard
      token={token}
      isAuthenticated
      signedInEmail={user.email ?? ""}
      needsProfileSetup={needsProfileSetup}
      preview={preview}
    />
  );
}
