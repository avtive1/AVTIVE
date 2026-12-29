import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  canAssignTargetRole,
  canDeactivateOrReactivateWorkspace,
  canTransferWorkspaceOwnership,
  hasModulePermission,
  WORKSPACE_ROLE_DETAILS,
} from "@/features/workspaces/permissions";
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
} from "@/features/workspaces/workspaces.schemas";

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Team module audit, phone persistence, and simplification", () => {
  it("validates optional international phone numbers in create and update team schemas", () => {
    const validCreate = createWorkspaceSchema.safeParse({
      name: "Acme Sales",
      workspaceType: "team",
      contactEmail: "sales@acme.com",
      contactCountryCode: "+92",
      contactPhone: "300 1234567",
    });
    expect(validCreate.success).toBe(true);

    const invalidCreate = createWorkspaceSchema.safeParse({
      name: "Acme Sales",
      workspaceType: "team",
      contactCountryCode: "+92",
      contactPhone: "12",
    });
    expect(invalidCreate.success).toBe(false);

    const validWithoutPhone = createWorkspaceSchema.safeParse({
      name: "Acme Design",
      workspaceType: "business",
      contactPhone: "",
    });
    expect(validWithoutPhone.success).toBe(true);

    const validUpdate = updateWorkspaceSchema.safeParse({
      workspaceId: "00000000-0000-4000-8000-000000000001",
      name: "Acme Sales HQ",
      contactEmail: "hq@acme.com",
      contactCountryCode: "+1",
      contactPhone: "415 555 0192",
    });
    expect(validUpdate.success).toBe(true);
  });

  it("wires PhoneInput and team contact persistence end-to-end", () => {
    const mgr = readSrc("src/features/workspaces/components/WorkspacesManager.tsx");
    const queries = readSrc("src/features/workspaces/workspaces.queries.ts");
    const actions = readSrc("src/features/workspaces/workspaces.actions.ts");

    expect(mgr).toContain("PhoneInput");
    expect(mgr).toContain('id="create-ws-phone"');
    expect(mgr).toContain('id="edit-ws-phone"');
    expect(mgr).toContain("Team Information");
    expect(queries).toContain("contact_country_code, contact_phone");
    expect(actions).toContain("contact_country_code: cleanCountryCode");
    expect(actions).toContain("contact_phone: cleanPhone");
  });

  it("removes dead and cluttered team controls while preserving core flows", () => {
    const mgr = readSrc("src/features/workspaces/components/WorkspacesManager.tsx");
    expect(mgr).not.toContain("Member Invite-Link Sharing");
    expect(mgr).not.toContain("setWorkspaceInviteSharingAction");
    expect(mgr).not.toContain("restore access to their prior workspace records");
    expect(mgr).toContain("Roles &amp; Permissions");
    expect(mgr).toContain("Adjust access (optional)");
  });

  it("keeps role descriptions simple and short while preserving authorization guards", () => {
    for (const role of ["owner", "admin", "manager", "member", "viewer"] as const) {
      expect(WORKSPACE_ROLE_DETAILS[role].details.length).toBeLessThan(120);
    }

    // Authorization boundaries remain strictly enforced
    expect(canTransferWorkspaceOwnership("owner", false)).toBe(true);
    expect(canTransferWorkspaceOwnership("admin", false)).toBe(false);
    expect(canDeactivateOrReactivateWorkspace("owner", false)).toBe(true);
    expect(canDeactivateOrReactivateWorkspace("admin", false)).toBe(false);
    expect(canAssignTargetRole("member", "admin")).toBe(false);
    expect(
      hasModulePermission({
        role: "member",
        module: "workspace_settings",
        action: "edit",
      })
    ).toBe(false);
    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "view",
        viewerShares: [],
      })
    ).toBe(false);
  });
});
