import { describe, expect, it } from "vitest";
import {
  canDeleteWorkspace,
  canEditWorkspace,
  canManageWorkspaceMembers,
  createWorkspaceSchema,
  deriveUniqueWorkspaceSlug,
  inviteMemberSchema,
  sanitizeWorkspaceSlug,
} from "@/features/workspaces/workspaces.schemas";
import { hashWorkspaceInviteToken } from "@/features/workspaces/workspaces.queries";

describe("Phase 8 — Individual Workspaces validation, permissions, and security", () => {
  it("sanitizes workspace slugs and derives valid unique identifiers", () => {
    expect(sanitizeWorkspaceSlug("  Design Consulting 2026! ")).toBe(
      "design-consulting-2026"
    );
    expect(sanitizeWorkspaceSlug("___")).toBe("");

    const derived = deriveUniqueWorkspaceSlug("My Event Card", "a1b2c3d4");
    expect(derived).toBe("my-event-card-a1b2c3");
    expect(derived).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("enforces owner/admin/member permission matrix and protects personal workspace from deletion", () => {
    expect(canEditWorkspace("owner")).toBe(true);
    expect(canEditWorkspace("admin")).toBe(true);
    expect(canEditWorkspace("member")).toBe(false);

    expect(canManageWorkspaceMembers("owner")).toBe(true);
    expect(canManageWorkspaceMembers("admin")).toBe(true);
    expect(canManageWorkspaceMembers("member")).toBe(false);

    expect(canDeleteWorkspace("owner", false)).toBe(true);
    expect(canDeleteWorkspace("owner", true)).toBe(false);
    expect(canDeleteWorkspace("admin", false)).toBe(false);
    expect(canDeleteWorkspace("member", false)).toBe(false);
  });

  it("validates workspace creation and collaborator invite schemas", () => {
    expect(
      createWorkspaceSchema.safeParse({
        name: "Product Advisory",
        description: "Advisory digital card & client leads",
      }).success
    ).toBe(true);

    expect(createWorkspaceSchema.safeParse({ name: "A" }).success).toBe(false);

    const invite = inviteMemberSchema.safeParse({
      workspaceId: "11111111-1111-4111-8111-111111111111",
      email: "  Colleague@Example.COM ",
      role: "admin",
    });
    expect(invite.success).toBe(true);
    if (invite.success) {
      expect(invite.data.email).toBe("colleague@example.com");
    }

    expect(
      inviteMemberSchema.safeParse({
        workspaceId: "11111111-1111-4111-8111-111111111111",
        email: "person@example.com",
        role: "owner",
      }).success
    ).toBe(false);
  });

  it("hashes invitation tokens deterministically with SHA-256 so raw tokens are never stored", () => {
    const token = "secret-invite-token-1234567890";
    const hashA = hashWorkspaceInviteToken(token);
    const hashB = hashWorkspaceInviteToken(`  ${token}  `);
    expect(hashA).toBe(hashB);
    expect(hashA).toHaveLength(64);
    expect(hashA).not.toContain(token);
  });
});
