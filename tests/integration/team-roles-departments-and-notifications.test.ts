import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasModulePermission } from "@/features/workspaces/permissions";
import type { WorkspaceViewerShareRecord } from "@/features/workspaces/workspaces.types";
import { contactTagSchema } from "@/features/contacts/contacts.schemas";
import {
  DEFAULT_WHATSAPP_GRAPH_API_VERSION,
  resolveWhatsAppGraphApiVersion,
  sendFollowUpMessage,
} from "@/lib/providers/messaging";

const envMock = { adminConfigured: true };
const notifPrefRows = new Map<string, Record<string, unknown>>();
const insertedNotifs: Array<Record<string, unknown>> = [];
const sentEmails: Array<Record<string, unknown>> = [];

vi.mock("@/lib/env", () => ({
  isServerSupabaseAdminConfigured: () => envMock.adminConfigured,
}));

vi.mock("@/lib/providers/email", () => ({
  isEmailProviderConfigured: () => true,
  sendTransactionalEmail: vi.fn(async (req: Record<string, unknown>) => {
    sentEmails.push(req);
    return { ok: true, provider: "resend", messageId: "email-msg-1" };
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, val: string) => ({
          maybeSingle: async () => ({
            data: table === "notification_preferences" ? notifPrefRows.get(val) ?? null : null,
            error: null,
          }),
        }),
      }),
      insert: async (row: Record<string, unknown>) => {
        if (table === "notifications") insertedNotifs.push(row);
        return { error: null };
      },
    }),
    auth: {
      admin: {
        getUserById: async (uid: string) => ({
          data: { user: { id: uid, email: `${uid}@avtive-test.org` } },
          error: null,
        }),
      },
    },
  }),
}));

import { dispatchUserNotification } from "@/features/notifications/notifications.server";

describe("Team Role Matrix, Department Isolation & Viewer Share Boundaries (11 Identities)", () => {
  type SimulatedRow = {
    id: string;
    ownerId: string;
    departmentName: string | null;
  };

  const salesManagerId = "mgr-sales";
  const designManagerId = "mgr-design";
  const salesMemberId = "mem-sales";
  const designMemberId = "mem-design";
  const viewerId = "viewer-1";
  const ownerId = "owner-1";
  const adminId = "admin-1";

  const workspaceRows: SimulatedRow[] = [
    { id: "c-sales-1", ownerId: salesMemberId, departmentName: "Sales" },
    { id: "c-sales-2", ownerId: salesManagerId, departmentName: "Sales" },
    { id: "c-design-1", ownerId: designMemberId, departmentName: "Design" },
    { id: "c-design-2", ownerId: designManagerId, departmentName: "Design" },
  ];

  function canRoleSeeRow(options: {
    role: "owner" | "admin" | "manager" | "member" | "viewer";
    userId: string;
    departmentName?: string | null;
    viewerShares?: WorkspaceViewerShareRecord[];
    row: SimulatedRow;
  }): boolean {
    if (options.role === "owner" || options.role === "admin") return true;
    if (options.role === "member") return options.row.ownerId === options.userId;
    if (options.role === "manager") {
      if (options.row.ownerId === options.userId) return true;
      const a = (options.departmentName ?? "").trim().toLowerCase();
      const b = (options.row.departmentName ?? "").trim().toLowerCase();
      return Boolean(a && b && a === b);
    }
    return hasModulePermission({
      role: "viewer",
      module: "contacts",
      action: "view",
      viewerShares: options.viewerShares,
      recordId: options.row.id,
    });
  }

  it("enforces ai_assistant.manage_settings strictly for Owner and Admin (Blueprint 20.6)", () => {
    expect(
      hasModulePermission({
        role: "owner",
        module: "ai_assistant",
        action: "manage_settings",
      })
    ).toBe(true);
    expect(
      hasModulePermission({
        role: "admin",
        module: "ai_assistant",
        action: "manage_settings",
      })
    ).toBe(true);
    expect(
      hasModulePermission({
        role: "manager",
        module: "ai_assistant",
        action: "manage_settings",
      })
    ).toBe(false);
    expect(
      hasModulePermission({
        role: "member",
        module: "ai_assistant",
        action: "manage_settings",
      })
    ).toBe(false);
    expect(
      hasModulePermission({
        role: "viewer",
        module: "ai_assistant",
        action: "manage_settings",
      })
    ).toBe(false);

    // Managers and Members can still use AI
    expect(
      hasModulePermission({
        role: "manager",
        module: "ai_assistant",
        action: "use_ai",
      })
    ).toBe(true);
    expect(
      hasModulePermission({
        role: "member",
        module: "ai_assistant",
        action: "use_ai",
      })
    ).toBe(true);
  });

  it("isolates Sales Manager and Design Manager strictly to their assigned departments", () => {
    const ownerVisible = workspaceRows
      .filter((row) => canRoleSeeRow({ role: "owner", userId: ownerId, row }))
      .map((r) => r.id);
    expect(ownerVisible).toEqual([
      "c-sales-1",
      "c-sales-2",
      "c-design-1",
      "c-design-2",
    ]);

    const adminVisible = workspaceRows
      .filter((row) => canRoleSeeRow({ role: "admin", userId: adminId, row }))
      .map((r) => r.id);
    expect(adminVisible).toHaveLength(4);

    const salesMgrVisible = workspaceRows
      .filter((row) =>
        canRoleSeeRow({
          role: "manager",
          userId: salesManagerId,
          departmentName: "Sales",
          row,
        })
      )
      .map((r) => r.id);
    expect(salesMgrVisible).toEqual(["c-sales-1", "c-sales-2"]);
    expect(salesMgrVisible).not.toContain("c-design-1");
    expect(salesMgrVisible).not.toContain("c-design-2");

    const designMgrVisible = workspaceRows
      .filter((row) =>
        canRoleSeeRow({
          role: "manager",
          userId: designManagerId,
          departmentName: "Design",
          row,
        })
      )
      .map((r) => r.id);
    expect(designMgrVisible).toEqual(["c-design-1", "c-design-2"]);
    expect(designMgrVisible).not.toContain("c-sales-1");

    const salesMemberVisible = workspaceRows
      .filter((row) =>
        canRoleSeeRow({
          role: "member",
          userId: salesMemberId,
          departmentName: "Sales",
          row,
        })
      )
      .map((r) => r.id);
    expect(salesMemberVisible).toEqual(["c-sales-1"]);
  });

  it("grants Viewer zero default access, enforces single-record explicit share, and revokes immediately without data loss", () => {
    // 1. Default zero access
    const initialVisible = workspaceRows.filter((row) =>
      canRoleSeeRow({ role: "viewer", userId: viewerId, viewerShares: [], row })
    );
    expect(initialVisible).toHaveLength(0);

    // 2. Grant view-only access to single record c-sales-1
    const activeShare: WorkspaceViewerShareRecord = {
      id: "share-1",
      workspaceId: "ws-1",
      viewerUserId: viewerId,
      sharedByUserId: ownerId,
      moduleKey: "contacts",
      recordId: "c-sales-1",
      allowedActions: ["view"],
      notifyOnRevoke: true,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };

    const sharedVisible = workspaceRows
      .filter((row) =>
        canRoleSeeRow({
          role: "viewer",
          userId: viewerId,
          viewerShares: [activeShare],
          row,
        })
      )
      .map((r) => r.id);
    expect(sharedVisible).toEqual(["c-sales-1"]);

    // Blocked from edit/delete on c-sales-1 and blocked from viewing c-design-1
    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "edit",
        viewerShares: [activeShare],
        recordId: "c-sales-1",
      })
    ).toBe(false);
    expect(
      hasModulePermission({
        role: "viewer",
        module: "contacts",
        action: "delete",
        viewerShares: [activeShare],
        recordId: "c-sales-1",
      })
    ).toBe(false);

    // 3. Revoke share -> immediate 0 visibility while original workspaceRows remain intact
    const revokedShare: WorkspaceViewerShareRecord = {
      ...activeShare,
      revokedAt: new Date().toISOString(),
    };
    const afterRevokeVisible = workspaceRows.filter((row) =>
      canRoleSeeRow({
        role: "viewer",
        userId: viewerId,
        viewerShares: [revokedShare],
        row,
      })
    );
    expect(afterRevokeVisible).toHaveLength(0);
    expect(workspaceRows).toHaveLength(4);
  });

  it("validates Contact tag names and hex colors", () => {
    expect(
      contactTagSchema.safeParse({ name: "Enterprise VIP", color: "#335CFF" })
        .success
    ).toBe(true);
    expect(
      contactTagSchema.safeParse({ name: "", color: "#335CFF" }).success
    ).toBe(false);
    expect(
      contactTagSchema.safeParse({ name: "a".repeat(41), color: "#335CFF" })
        .success
    ).toBe(false);
    expect(
      contactTagSchema.safeParse({ name: "Partner", color: "blue" }).success
    ).toBe(false);
  });
});

describe("Multi-Channel Notification Preferences Enforcement (NTF.01–NTF.02)", () => {
  beforeEach(() => {
    envMock.adminConfigured = true;
    notifPrefRows.clear();
    insertedNotifs.length = 0;
    sentEmails.length = 0;
  });

  it("respects independent In-App and Email preferences across networking and workspace events", async () => {
    // Case 1: In-App OFF, Email ON
    notifPrefRows.set("user-email-only", {
      in_app_enabled: false,
      email_enabled: true,
      workspace_events_in_app: true,
      workspace_events_email: true,
      networking_events_in_app: true,
      networking_events_email: true,
    });
    const res1 = await dispatchUserNotification({
      userId: "user-email-only",
      category: "networking",
      type: "lead_captured",
      title: "New Connection Received",
      body: "Taylor shared details.",
    });
    expect(res1.inAppSent).toBe(false);
    expect(res1.emailSent).toBe(true);
    expect(insertedNotifs).toHaveLength(0);
    expect(sentEmails).toHaveLength(1);

    // Case 2: In-App ON, Email OFF
    notifPrefRows.set("user-inapp-only", {
      in_app_enabled: true,
      email_enabled: false,
      workspace_events_in_app: true,
      workspace_events_email: true,
      networking_events_in_app: true,
      networking_events_email: true,
    });
    const res2 = await dispatchUserNotification({
      userId: "user-inapp-only",
      category: "workspace",
      type: "workspace_role_changed",
      title: "Role Updated",
      body: "You are now a Manager.",
    });
    expect(res2.inAppSent).toBe(true);
    expect(res2.emailSent).toBe(false);
    expect(insertedNotifs).toHaveLength(1);
    expect(sentEmails).toHaveLength(1);

    // Case 3: Both disabled -> sends neither
    notifPrefRows.set("user-muted", {
      in_app_enabled: true,
      email_enabled: true,
      workspace_events_in_app: false,
      workspace_events_email: false,
      networking_events_in_app: false,
      networking_events_email: false,
    });
    const res3 = await dispatchUserNotification({
      userId: "user-muted",
      category: "networking",
      type: "personal_reminder",
      title: "Meeting Reminder",
      body: "Reminder due.",
    });
    expect(res3.inAppSent).toBe(false);
    expect(res3.emailSent).toBe(false);

    // Case 4: skipInApp avoids duplicate in-app row while honoring email preference
    notifPrefRows.set("user-rpc-email", {
      in_app_enabled: true,
      email_enabled: true,
      workspace_events_in_app: true,
      workspace_events_email: true,
      networking_events_in_app: true,
      networking_events_email: true,
    });
    const res4 = await dispatchUserNotification({
      userId: "user-rpc-email",
      category: "networking",
      type: "recommendation_submitted",
      title: "New Recommendation Received",
      body: "5-star recommendation submitted.",
      skipInApp: true,
    });
    expect(res4.inAppSent).toBe(false);
    expect(res4.emailSent).toBe(true);
    expect(insertedNotifs).toHaveLength(1);
    expect(sentEmails).toHaveLength(2);
  });
});

describe("Meta WhatsApp Cloud API v25.0 Configuration & Honest Delivery Status", () => {
  const originalFetch = global.fetch;
  const origToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const origVersion = process.env.WHATSAPP_GRAPH_API_VERSION;

  afterEach(() => {
    global.fetch = originalFetch;
    if (origToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
    else process.env.WHATSAPP_ACCESS_TOKEN = origToken;
    if (origPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId;
    if (origVersion === undefined) delete process.env.WHATSAPP_GRAPH_API_VERSION;
    else process.env.WHATSAPP_GRAPH_API_VERSION = origVersion;
  });

  it("defaults to Meta Graph API v25.0 (off deprecated v21.0) and validates custom versions", () => {
    expect(DEFAULT_WHATSAPP_GRAPH_API_VERSION).toBe("v25.0");
    expect(resolveWhatsAppGraphApiVersion(undefined)).toBe("v25.0");
    expect(resolveWhatsAppGraphApiVersion("v26.0")).toBe("v26.0");
    expect(resolveWhatsAppGraphApiVersion("invalid/../../etc")).toBe("v25.0");
  });

  it("reports honest accepted_by_provider state using v25.0 and reports unconfigured when secrets absent", async () => {
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    const unconf = await sendFollowUpMessage({
      platform: "whatsapp",
      toPhone: "+14155550192",
      text: "Hello!",
    });
    expect(unconf.ok).toBe(false);
    if (!unconf.ok) {
      expect(unconf.unconfigured).toBe(true);
    }

    process.env.WHATSAPP_ACCESS_TOKEN = "test-wa-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    delete process.env.WHATSAPP_GRAPH_API_VERSION;

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ messages: [{ id: "wamid.123" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    global.fetch = fetchMock as typeof fetch;

    const sent = await sendFollowUpMessage({
      platform: "whatsapp",
      toPhone: "+1 (415) 555-0192",
      text: "Great meeting you!",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl] = fetchMock.mock.calls[0] as unknown as [string];
    expect(calledUrl).toBe("https://graph.facebook.com/v25.0/1234567890/messages");
    expect(sent.ok).toBe(true);
    if (sent.ok) {
      expect(sent.apiVersion).toBe("v25.0");
      expect(sent.deliveryState).toBe("accepted_by_provider");
      expect(sent.messageId).toBe("wamid.123");
    }
  });
});
