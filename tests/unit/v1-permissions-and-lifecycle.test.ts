import { describe, expect, it } from "vitest";
import { getRequiredLeadFieldsForFollowUp } from "@/features/leads/leads.types";
import { normalizeCardVisibilityConfig } from "@/features/profile/visibility";
import { canTransitionRecommendationStatus } from "@/features/recommendations/recommendations.types";
import { resolveCommitmentAssignment } from "@/features/reminders/commitment-assignment";
import {
  canAssignTargetRole,
  canDeactivateOrReactivateWorkspace,
  canManageViewerShares,
  canReinviteRemovedMember,
  canRequestOrRestoreWorkspaceDeletion,
  canTransferWorkspaceOwnership,
  hasModulePermission,
  MAX_WORKSPACES_PER_USER,
  sanitizeModulePermissions,
  WORKSPACE_ROLES,
} from "@/features/workspaces/permissions";
import {
  escapeCsvCell,
  generateCsv,
  generatePdfBuffer,
  generateZipBuffer,
} from "@/lib/export/generators";

describe("AVTIVE V1 — Workspace Roles, Permissions & Lifecycle Guards", () => {
  it("enforces exactly 5 predefined roles and the 3-workspace cap", () => {
    expect(WORKSPACE_ROLES).toEqual([
      "owner",
      "admin",
      "manager",
      "member",
      "viewer",
    ]);
    expect(MAX_WORKSPACES_PER_USER).toBe(3);
  });

  it("restricts Owner-exclusive lifecycle and rejoin operations strictly to Owner", () => {
    expect(canTransferWorkspaceOwnership("owner", false)).toBe(true);
    expect(canTransferWorkspaceOwnership("owner", true)).toBe(false);
    expect(canTransferWorkspaceOwnership("admin", false)).toBe(false);
    expect(canTransferWorkspaceOwnership("manager", false)).toBe(false);

    expect(canDeactivateOrReactivateWorkspace("owner", false)).toBe(true);
    expect(canDeactivateOrReactivateWorkspace("owner", true)).toBe(false);
    expect(canDeactivateOrReactivateWorkspace("admin", false)).toBe(false);

    expect(canRequestOrRestoreWorkspaceDeletion("owner", false)).toBe(true);
    expect(canRequestOrRestoreWorkspaceDeletion("admin", false)).toBe(false);

    expect(canReinviteRemovedMember("owner")).toBe(true);
    expect(canReinviteRemovedMember("admin")).toBe(false);
    expect(canReinviteRemovedMember("manager")).toBe(false);

    expect(canManageViewerShares("owner")).toBe(true);
    expect(canManageViewerShares("admin")).toBe(true);
    expect(canManageViewerShares("manager")).toBe(false);
    expect(canManageViewerShares("member")).toBe(false);
  });

  it("evaluates Viewer explicit shares and immediate revocation accurately", () => {
    // Viewer has zero access by default
    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "view",
        viewerShares: [],
      })
    ).toBe(false);
    expect(
      hasModulePermission({
        role: "viewer",
        module: "ai_assistant",
        action: "use_ai",
        viewerShares: [],
      })
    ).toBe(false);

    // Active explicit share grants only allowed actions on shared module/item
    const activeShare = {
      id: "share-1",
      workspaceId: "ws-1",
      viewerUserId: "u-viewer",
      sharedByUserId: "u-owner",
      moduleKey: "contacts" as const,
      recordId: "contact-123",
      allowedActions: ["view" as const],
      notifyOnRevoke: true,
      revokedAt: null,
      createdAt: "2026-12-19T00:00:00Z",
    };

    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "view",
        viewerShares: [activeShare],
        recordId: "contact-123",
      })
    ).toBe(true);

    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "delete",
        viewerShares: [activeShare],
        recordId: "contact-123",
      })
    ).toBe(false);

    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "view",
        viewerShares: [activeShare],
        recordId: "other-contact",
      })
    ).toBe(false);

    // Revoking immediately removes access
    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "view",
        viewerShares: [{ ...activeShare, revokedAt: "2026-12-19T01:00:00Z" }],
        recordId: "contact-123",
      })
    ).toBe(false);
  });

  it("blocks lower roles from escalating into workspace_settings or workspace_members via overrides", () => {
    const sanitized = sanitizeModulePermissions("member", {
      workspace_settings: ["view", "edit"],
      workspace_members: ["invite", "remove"],
      contacts: ["view", "create"],
    });
    expect(sanitized.workspace_settings).toBeUndefined();
    expect(sanitized.workspace_members).toBeUndefined();
    expect(sanitized.contacts).toEqual(["view", "create"]);

    expect(
      hasModulePermission({
        role: "member",
        module: "workspace_settings",
        action: "edit",
        moduleOverrides: { workspace_settings: ["edit"] },
      })
    ).toBe(false);

    expect(canAssignTargetRole("owner", "admin")).toBe(true);
    expect(canAssignTargetRole("admin", "manager")).toBe(true);
    expect(canAssignTargetRole("manager", "member")).toBe(false);
  });
});

describe("AVTIVE V1 — Commitment Responsibility Assignment (REM.01–REM.06)", () => {
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const counterpartyId = "22222222-2222-4222-8222-222222222222";

  it("never misassigns a non-Avtive counterparty commitment to the workspace owner", () => {
    const selfRes = resolveCommitmentAssignment({
      ownerUserId: ownerId,
      counterpartyUserId: null,
      responsibleParty: "self",
    });
    expect(selfRes.shouldCreateReminder).toBe(true);
    expect(selfRes.assignedToUserId).toBe(ownerId);

    const otherRes = resolveCommitmentAssignment({
      ownerUserId: ownerId,
      counterpartyUserId: null,
      responsibleParty: "counterparty",
    });
    expect(otherRes.shouldCreateReminder).toBe(false);
    expect(otherRes.assignedToUserId).toBeNull();
  });

  it("assigns counterparty commitment reminders when counterparty is a confirmed Avtive user", () => {
    const otherRes = resolveCommitmentAssignment({
      ownerUserId: ownerId,
      counterpartyUserId: counterpartyId,
      responsibleParty: "counterparty",
    });
    expect(otherRes.shouldCreateReminder).toBe(true);
    expect(otherRes.assignedToUserId).toBe(counterpartyId);

    const unassignedRes = resolveCommitmentAssignment({
      ownerUserId: ownerId,
      counterpartyUserId: counterpartyId,
      responsibleParty: "unassigned",
    });
    expect(unassignedRes.shouldCreateReminder).toBe(false);
    expect(unassignedRes.assignedToUserId).toBeNull();
  });
});

describe("AVTIVE V1 — Visibility Config, Channel-Synced Lead Capture & Recommendations", () => {
  it("normalizes partial visibility config and appends missing sections in deterministic order", () => {
    const cfg = normalizeCardVisibilityConfig({
      fields: { email: false, phone: false },
      sections: { skills: false },
      sectionOrder: ["recommendations", "about", "invalid-key"],
    });

    expect(cfg.fields.email).toBe(false);
    expect(cfg.fields.phone).toBe(false);
    expect(cfg.fields.title).toBe(true);
    expect(cfg.sections.skills).toBe(false);
    expect(cfg.sections.about).toBe(true);
    expect(cfg.sectionOrder[0]).toBe("recommendations");
    expect(cfg.sectionOrder[1]).toBe("about");
    expect(cfg.sectionOrder).toHaveLength(8);
  });

  it("derives channel-dependent required lead capture fields from active follow-up settings", () => {
    const emailAndWhatsApp = getRequiredLeadFieldsForFollowUp({
      emailEnabled: true,
      messageEnabled: true,
      messagePlatform: "whatsapp",
    });
    expect(emailAndWhatsApp.map((f) => f.key)).toEqual(["email", "phone"]);

    const linkedInOnly = getRequiredLeadFieldsForFollowUp({
      emailEnabled: false,
      messageEnabled: true,
      messagePlatform: "linkedin",
    });
    expect(linkedInOnly.map((f) => f.key)).toEqual(["linkedin"]);

    const noneEnabled = getRequiredLeadFieldsForFollowUp({
      emailEnabled: false,
      messageEnabled: false,
      messagePlatform: "sms",
    });
    expect(noneEnabled).toEqual([]);
  });

  it("enforces recommendation approval lifecycle transitions", () => {
    expect(
      canTransitionRecommendationStatus("pending_approval", "published_on_profile")
    ).toBe(true);
    expect(canTransitionRecommendationStatus("pending_approval", "rejected")).toBe(
      true
    );
    expect(
      canTransitionRecommendationStatus("published_on_profile", "accepted")
    ).toBe(true);
    expect(canTransitionRecommendationStatus("submitted", "published_on_profile")).toBe(
      false
    );
  });
});

describe("AVTIVE V1 — Data Export Generators (CSV, PDF, ZIP)", () => {
  it("escapes CSV cells and neutralizes spreadsheet formula injection", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+12345")).toBe("'+12345");
    expect(escapeCsvCell("Hello, \"World\"")).toBe('"Hello, ""World"""');

    const csv = generateCsv(["name", "note"], [
      { name: "Alice", note: "=HYPERLINK(\"http://evil\")" },
    ]);
    expect(csv).toContain("name,note");
    expect(csv).toContain("'=HYPERLINK");
  });

  it("produces a valid PDF 1.4 buffer and PKZIP archive buffer", () => {
    const pdf = generatePdfBuffer({
      title: "Avtive Export Test",
      subtitle: "Generated in unit test",
      sections: [{ heading: "Contacts (1)", lines: ["Jane Doe - jane@example.com"] }],
    });
    expect(pdf.subarray(0, 8).toString("utf8")).toBe("%PDF-1.4");
    expect(pdf.toString("utf8")).toContain("%%EOF");
    expect(pdf.toString("utf8")).toContain("Jane Doe");

    const zip = generateZipBuffer([
      { name: "manifest.json", content: '{"ok":true}' },
      { name: "contacts.csv", content: "name\r\nJane\r\n" },
    ]);
    // Local file header signature PK\x03\x04
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    // End of Central Directory signature PK\x05\x06 at tail
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
  });
});
