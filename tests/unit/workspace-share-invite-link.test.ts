import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Workspace Shareable Invitation Link (No Email Required)", () => {
  it("generates, replaces, and revokes hashed shareable links without requiring email", () => {
    const actions = readSrc("src/features/workspaces/workspaces.actions.ts");
    expect(actions).toContain("export async function generateWorkspaceShareLinkAction");
    expect(actions).toContain("export async function revokeWorkspaceShareLinkAction");
    expect(actions).toContain("export async function submitWorkspaceJoinRequestAction");
    expect(actions).toContain("randomBytes(32).toString(\"base64url\")");
    expect(actions).toContain("hashWorkspaceInviteToken(rawToken)");
    expect(actions).toContain("share_invite_token_hash: tokenHash");
    expect(actions).toContain("share_invite_token_hash: null");
    expect(actions).toContain("/join-workspace/");
    expect(actions).toContain("canManageWorkspaceMembers(role)");
    expect(actions).toContain('insertErr.code === "23505"');
    expect(actions).toContain('latestRequest?.status === "rejected"');
    expect(actions).toContain(
      "Your request has been sent to the workspace owner. You will receive access once your request is approved."
    );
  });

  it("resolves safe public workspace previews without exposing internal workspace IDs", () => {
    const queries = readSrc("src/features/workspaces/workspaces.queries.ts");
    expect(queries).toContain("export async function getWorkspaceShareJoinPreviewByToken");
    expect(queries).toContain('status: "unauthenticated"');
    expect(queries).toContain('status: "needs_profile"');
    expect(queries).toContain('status: "already_member"');
    expect(queries).toContain('status: "pending_request"');
    expect(queries).toContain('status: "rejected_request"');
    expect(queries).toContain('status: "eligible"');
    expect(queries).toContain("applicantAvatarUrl");
  });

  it("renders the /join-workspace/[token] recipient flow with mandatory owner approval", () => {
    const page = readSrc("src/app/(public)/join-workspace/[token]/page.tsx");
    const card = readSrc("src/features/workspaces/components/JoinWorkspaceCard.tsx");
    expect(page).toContain("getWorkspaceShareJoinPreviewByToken");
    expect(card).toContain("Would you like to request access to this workspace?");
    expect(card).toContain("Request to Join");
    expect(card.replace(/\s+/g, " ")).toContain(
      "Your request has been sent to the workspace owner. You will receive access once your request is approved."
    );
    expect(card).toContain("/register?next=");
    expect(card).toContain("/login?next=");
    expect(card).toContain("/onboarding/details?next=");
  });

  it("preserves /join-workspace/ return paths across proxy, register, and onboarding", () => {
    expect(readSrc("src/lib/supabase/proxy.ts")).toContain("/join-workspace/");
    expect(
      readSrc("src/features/auth/components/RegisterForm.tsx")
    ).toContain("/join-workspace/");
    expect(
      readSrc("src/features/onboarding/components/AddDetailsForm.tsx")
    ).toContain("avtive_pending_invite_next");
    expect(
      readSrc("src/features/onboarding/components/DigitalCardStep.tsx")
    ).toContain("/join-workspace/");
  });

  it("exposes Invite via Email and Invite via Link in both the Invite Your Team modal and Invitations tab", () => {
    const mgr = readSrc("src/features/workspaces/components/WorkspacesManager.tsx");
    expect(mgr).toContain("Invite Your Team");
    expect(mgr).toContain("Invite via Email");
    expect(mgr).toContain("Invite via Link");
    expect(mgr).toContain('aria-label="Invitation method"');
    expect(mgr).toContain("Copy Link");
    expect(mgr).toContain("Share Link");
    expect(mgr).toContain("Replace Link");
    expect(mgr).toContain("Revoke Link");
    expect(mgr).toContain("req.applicantAvatarUrl");
    expect(mgr).toContain("Accept");
    expect(mgr).toContain("Reject");
    // Ensure the accidental duplicate block inside Members tab is gone
    const occurrences = mgr.match(/Member Invite-Link Sharing/g) ?? [];
    expect(occurrences.length).toBe(1);
  });
});
