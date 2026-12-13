import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatCustomFieldLabel } from "@/features/leads/leads.types";

const createClientMock = vi.fn();

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  isServerSupabaseAdminConfigured: () => true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: (...args: unknown[]) => createClientMock(...args),
}));

import { GET as getIncoming } from "@/app/api/dashboard/incoming/route";

type MockRow = Record<string, unknown>;

type MockDatabase = {
  user_settings: MockRow[];
  workspaces: MockRow[];
  workspace_members: MockRow[];
  connections: MockRow[];
  lead_submissions: MockRow[];
  lead_capture_configs: MockRow[];
  notifications: MockRow[];
};

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const WS_A_SECONDARY = "33333333-3333-4333-8333-333333333333";
const CONN_A_PERSONAL = "44444444-4444-4444-8444-444444444444";
const CONN_A_WORKSPACE = "55555555-5555-4555-8555-555555555555";
const CONN_A_MINIMAL = "66666666-6666-4666-8666-666666666666";

/**
 * In-memory RLS-faithful Supabase query mock so integration tests exercise
 * `GET /api/dashboard/incoming`, `getUserConnectionsAndMetrics`, `getOwnedConnectionById`,
 * `resolveActiveWorkspaceContext`, and `getUserNotifications` end-to-end.
 */
function buildRlsMockSupabase(callerUserId: string | null, db: MockDatabase) {
  const isMember = (workspaceId: unknown) =>
    Boolean(
      callerUserId &&
        typeof workspaceId === "string" &&
        db.workspace_members.some(
          (m) => m.workspace_id === workspaceId && m.user_id === callerUserId
        )
    );

  const rlsFilter = (table: keyof MockDatabase, rows: MockRow[]): MockRow[] => {
    if (!callerUserId) return [];
    switch (table) {
      case "connections":
        return rows.filter(
          (r) =>
            (r.workspace_id === null && r.user_id === callerUserId) ||
            (r.workspace_id !== null && isMember(r.workspace_id))
        );
      case "lead_submissions":
        return rows.filter((r) => r.owner_user_id === callerUserId);
      case "lead_capture_configs":
      case "notifications":
      case "user_settings":
        return rows.filter((r) => r.user_id === callerUserId);
      case "workspaces":
        return rows.filter(
          (r) => r.owner_user_id === callerUserId || isMember(r.id)
        );
      case "workspace_members":
        return rows.filter((r) => r.user_id === callerUserId);
      default:
        return [];
    }
  };

  return {
    auth: {
      getUser: vi.fn(async () => ({
        data: {
          user: callerUserId
            ? { id: callerUserId, email: `${callerUserId}@example.test` }
            : null,
        },
        error: null,
      })),
    },
    from: vi.fn((table: keyof MockDatabase) => {
      const filters: Array<(row: MockRow) => boolean> = [];
      let limitCount: number | null = null;
      let orderBy: { col: string; ascending: boolean } | null = null;

      const execute = () => {
        let rows = rlsFilter(table, db[table] ?? []).filter((row) =>
          filters.every((fn) => fn(row))
        );
        if (orderBy) {
          const { col, ascending } = orderBy;
          rows = [...rows].sort((a, b) => {
            const av = String(a[col] ?? "");
            const bv = String(b[col] ?? "");
            return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
          });
        }
        if (limitCount !== null) {
          rows = rows.slice(0, limitCount);
        }
        return rows;
      };

      const builder = {
        select: vi.fn(() => builder),
        eq: vi.fn((col: string, val: unknown) => {
          filters.push((row) => row[col] === val);
          return builder;
        }),
        is: vi.fn((col: string, val: unknown) => {
          filters.push((row) => (row[col] ?? null) === val);
          return builder;
        }),
        in: vi.fn((col: string, vals: unknown[]) => {
          filters.push((row) => vals.includes(row[col]));
          return builder;
        }),
        gte: vi.fn((col: string, val: string) => {
          filters.push((row) => String(row[col] ?? "") >= val);
          return builder;
        }),
        order: vi.fn((col: string, opts?: { ascending?: boolean }) => {
          orderBy = { col, ascending: opts?.ascending ?? true };
          return builder;
        }),
        limit: vi.fn((n: number) => {
          limitCount = n;
          return builder;
        }),
        maybeSingle: vi.fn(async () => {
          const rows = execute();
          return { data: rows[0] ?? null, error: null };
        }),
        then: (
          resolve: (value: { data: MockRow[]; error: null; count: number }) => unknown
        ) => {
          const rows = execute();
          return Promise.resolve(
            resolve({ data: rows, error: null, count: rows.length })
          );
        },
      };

      return builder;
    }),
  };
}

function createFixtureDb(activeWorkspaceIdForA: string | null = null): MockDatabase {
  const nowIso = new Date().toISOString();
  return {
    user_settings: [
      { user_id: USER_A, active_workspace_id: activeWorkspaceIdForA },
      { user_id: USER_B, active_workspace_id: null },
    ],
    workspaces: [
      {
        id: WS_A_SECONDARY,
        owner_user_id: USER_A,
        name: "Consulting Studio",
        is_personal: false,
        archived_at: null,
      },
    ],
    workspace_members: [
      { workspace_id: WS_A_SECONDARY, user_id: USER_A, role: "owner" },
    ],
    connections: [
      {
        id: CONN_A_PERSONAL,
        user_id: USER_A,
        workspace_id: null,
        contact_name: "Sarah Ahmed",
        contact_title: null,
        contact_company: null,
        contact_email: "sarah.ahmed@example.com",
        contact_phone: "+1 415 555 0188",
        contact_website: null,
        contact_handle: null,
        location: "San Francisco, CA",
        meeting_at: nowIso,
        source: "shared_link",
        status: "pending",
        follow_up_status: "none",
        notes: null,
        responded_at: null,
        created_at: nowIso,
      },
      {
        id: CONN_A_MINIMAL,
        user_id: USER_A,
        workspace_id: null,
        contact_name: "Minimal Visitor",
        contact_title: null,
        contact_company: null,
        contact_email: null,
        contact_phone: null,
        contact_website: null,
        contact_handle: null,
        location: null,
        meeting_at: nowIso,
        source: "nfc",
        status: "pending",
        follow_up_status: "none",
        notes: null,
        responded_at: null,
        created_at: nowIso,
      },
      {
        id: CONN_A_WORKSPACE,
        user_id: USER_A,
        workspace_id: WS_A_SECONDARY,
        contact_name: "Omar Malik",
        contact_title: null,
        contact_company: null,
        contact_email: "omar.malik@studio.example",
        contact_phone: "+44 20 7946 0958",
        contact_website: null,
        contact_handle: null,
        location: "London, UK",
        meeting_at: nowIso,
        source: "qr_code",
        status: "pending",
        follow_up_status: "scheduled",
        notes: null,
        responded_at: null,
        created_at: nowIso,
      },
    ],
    lead_submissions: [
      {
        id: "sub-personal-1",
        owner_user_id: USER_A,
        connection_id: CONN_A_PERSONAL,
        custom_fields: {
          company_name: "Northstar Ventures",
          how_we_met: "Product Summit Demo Booth",
          empty_field: "   ",
        },
      },
      {
        id: "sub-workspace-1",
        owner_user_id: USER_A,
        connection_id: CONN_A_WORKSPACE,
        custom_fields: {
          project_budget: "$25k - $50k",
        },
      },
    ],
    lead_capture_configs: [
      {
        user_id: USER_A,
        fields: [
          {
            id: "full_name",
            key: "full_name",
            label: "Full Name",
            type: "text",
            placeholder: "Your name",
            enabled: true,
            required: true,
            order: 0,
          },
          {
            id: "company_name",
            key: "company_name",
            label: "Company Name",
            type: "text",
            placeholder: "Company",
            enabled: true,
            required: false,
            order: 1,
          },
          {
            id: "how_we_met",
            key: "how_we_met",
            label: "How did we meet?",
            type: "textarea",
            placeholder: "Notes",
            enabled: true,
            required: false,
            order: 2,
          },
        ],
      },
    ],
    notifications: [
      {
        id: "notif-1",
        user_id: USER_A,
        type: "lead_captured",
        title: "New Connection Received",
        body: "Sarah Ahmed has shared their contact details with you via shared link.",
        connection_id: CONN_A_PERSONAL,
        read_at: null,
        created_at: nowIso,
      },
      {
        id: "notif-2",
        user_id: USER_A,
        type: "lead_captured",
        title: "New Connection Received",
        body: "Omar Malik has shared their contact details with you via QR code.",
        connection_id: CONN_A_WORKSPACE,
        read_at: null,
        created_at: nowIso,
      },
    ],
  };
}

describe("Incoming connections sync route, custom fields hydration & RLS isolation", () => {
  beforeEach(() => {
    createClientMock.mockReset();
  });

  it("rejects unauthenticated requests with 401 and no-store cache headers", async () => {
    createClientMock.mockResolvedValue(
      buildRlsMockSupabase(null, createFixtureDb())
    );

    const res = await getIncoming(
      new NextRequest("http://localhost:3000/api/dashboard/incoming")
    );

    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("hydrates personal workspace connections with full contact details, custom fields, labels, and notifications", async () => {
    createClientMock.mockResolvedValue(
      buildRlsMockSupabase(USER_A, createFixtureDb(null))
    );

    const res = await getIncoming(
      new NextRequest("http://localhost:3000/api/dashboard/incoming")
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.activeWorkspaceId).toBeNull();
    // Personal workspace returns only personal connections (not WS_A_SECONDARY)
    expect(body.connections).toHaveLength(2);
    expect(body.connectionMetrics.daily).toBe(2);

    const sarah = body.connections.find(
      (c: { id: string }) => c.id === CONN_A_PERSONAL
    );
    expect(sarah).toBeDefined();
    expect(sarah.contactEmail).toBe("sarah.ahmed@example.com");
    expect(sarah.contactPhone).toBe("+1 415 555 0188");
    expect(sarah.location).toBe("San Francisco, CA");
    expect(sarah.source).toBe("shared_link");
    expect(sarah.customFields).toEqual({
      company_name: "Northstar Ventures",
      how_we_met: "Product Summit Demo Booth",
    });
    expect(sarah.customFieldLabels).toEqual({
      company_name: "Company Name",
      how_we_met: "How did we meet?",
    });

    // Missing optional fields handled cleanly without undefined/errors
    const minimal = body.connections.find(
      (c: { id: string }) => c.id === CONN_A_MINIMAL
    );
    expect(minimal.contactEmail).toBeNull();
    expect(minimal.contactPhone).toBeNull();
    expect(minimal.location).toBeNull();
    expect(minimal.customFields).toBeUndefined();

    expect(body.notifications).toHaveLength(2);
  });

  it("scopes secondary workspace connections and still resolves a cross-workspace focused notification safely", async () => {
    createClientMock.mockResolvedValue(
      buildRlsMockSupabase(USER_A, createFixtureDb(WS_A_SECONDARY))
    );

    const res = await getIncoming(
      new NextRequest(
        `http://localhost:3000/api/dashboard/incoming?connectionId=${CONN_A_PERSONAL}`
      )
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.activeWorkspaceId).toBe(WS_A_SECONDARY);
    // Active workspace list only shows WS_A_SECONDARY connections
    expect(body.connections).toHaveLength(1);
    expect(body.connections[0].id).toBe(CONN_A_WORKSPACE);
    expect(body.connections[0].customFields).toEqual({
      project_budget: "$25k - $50k",
    });

    // Clicking a notification for a personal lead resolves focusedConnection cleanly
    expect(body.focusedConnection).not.toBeNull();
    expect(body.focusedConnection.id).toBe(CONN_A_PERSONAL);
    expect(body.focusedConnection.workspaceName).toBe("Personal Workspace");
    expect(body.focusedConnection.contactEmail).toBe("sarah.ahmed@example.com");
    expect(body.focusedConnection.customFields).toEqual({
      company_name: "Northstar Ventures",
      how_we_met: "Product Summit Demo Booth",
    });
  });

  it("enforces strict two-user RLS isolation so Account B cannot read Account A connections or focused details", async () => {
    createClientMock.mockResolvedValue(
      buildRlsMockSupabase(USER_B, createFixtureDb(null))
    );

    const res = await getIncoming(
      new NextRequest(
        `http://localhost:3000/api/dashboard/incoming?connectionId=${CONN_A_PERSONAL}`
      )
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.connections).toEqual([]);
    expect(body.notifications).toEqual([]);
    expect(body.focusedConnection).toBeNull();
    expect(body.connectionMetrics).toEqual({ daily: 0, weekly: 0, monthly: 0 });
  });

  it("supports notificationsOnly=1 fast refresh and formats custom field labels safely", async () => {
    createClientMock.mockResolvedValue(
      buildRlsMockSupabase(USER_A, createFixtureDb(null))
    );

    const res = await getIncoming(
      new NextRequest(
        "http://localhost:3000/api/dashboard/incoming?notificationsOnly=1"
      )
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.notifications).toHaveLength(2);
    expect(body.connections).toBeUndefined();

    expect(
      formatCustomFieldLabel("how_we_met", { how_we_met: "How did we meet?" })
    ).toBe("How did we meet?");
    expect(formatCustomFieldLabel("project_budget")).toBe("Project Budget");
  });
});
