import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PERMISSION_ACTION_LABELS,
  WORKSPACE_MODULES,
  WORKSPACE_ROLE_DETAILS,
  WORKSPACE_ROLES,
} from "@/features/workspaces/permissions";
import { formatUserSafeDbError } from "@/lib/security/safe-error";
import {
  getAllSuggestedSkills,
  searchSuggestedSkills,
  SKILL_CATEGORIES,
} from "@/lib/validation/skills-catalog";

const mockRpc = vi.fn();
const mockFromInsert = vi.fn();
const mockGetUser = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  isServerSupabaseAdminConfigured: () => true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
    from: () => ({
      insert: mockFromInsert,
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  }),
}));

const cronJobUpdates: Array<{ id: string; patch: Record<string, unknown> }> = [];
const cronTables: Record<string, unknown[]> = {};

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => {
        const filters: Record<string, unknown> = {};
        const chain = {
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return chain;
          },
          lte: () => chain,
          order: () => chain,
          limit: async () => ({
            data: (cronTables[table] ?? []) as unknown[],
            error: null,
          }),
          maybeSingle: async () => {
            const rows = (cronTables[table] ?? []) as Record<string, unknown>[];
            const found = rows.find((r) =>
              Object.entries(filters).every(([k, v]) => r[k] === v)
            );
            return { data: found ?? null, error: null };
          },
        };
        return chain;
      },
      update: (patch: Record<string, unknown>) => {
        const filters: Record<string, unknown> = {};
        const chain = {
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return chain;
          },
          neq: () => chain,
          lt: () => chain,
          gte: () => chain,
          select: () => ({
            maybeSingle: async () => ({
              data: { id: filters.id },
              error: null,
            }),
          }),
          then: (resolve: (val: { error: null }) => void) => {
            if (table === "scheduled_jobs" && typeof filters.id === "string") {
              cronJobUpdates.push({ id: filters.id, patch });
            }
            resolve({ error: null });
          },
        };
        return chain;
      },
      insert: async () => ({ error: null }),
    }),
  }),
}));

vi.mock("@/lib/providers/email", () => ({
  isEmailProviderConfigured: () => true,
  sendTransactionalEmail: vi.fn(async () => ({
    ok: false,
    unconfigured: false,
    provider: "resend",
    error: "Upstream Resend 503 temporary outage",
  })),
}));

import { POST as postCron } from "@/app/api/cron/process-jobs/route";
import { createWorkspaceAction } from "@/features/workspaces/workspaces.actions";

describe("V1 Simplification, Hardening, Skills Catalogue & Fail-Closed Security", () => {
  const origCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    mockRpc.mockReset();
    mockFromInsert.mockReset();
    mockGetUser.mockReset();
    cronJobUpdates.length = 0;
  });

  afterEach(() => {
    if (origCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origCronSecret;
  });

  it("provides a complete 12-category searchable skills catalogue with duplicate exclusion", () => {
    expect(SKILL_CATEGORIES).toHaveLength(12);
    const all = getAllSuggestedSkills();
    expect(all.length).toBeGreaterThanOrEqual(120);

    const designSkills = searchSuggestedSkills("", "Design");
    expect(designSkills.length).toBeGreaterThanOrEqual(8);
    expect(designSkills.every((s) => s.category === "Design")).toBe(true);

    const filtered = searchSuggestedSkills("type", "All", ["TypeScript"]);
    expect(filtered.some((s) => s.name === "TypeScript")).toBe(false);
  });

  it("maps every role and permission action to human-readable labels (zero raw keys)", () => {
    expect(WORKSPACE_ROLES).toEqual([
      "owner",
      "admin",
      "manager",
      "member",
      "viewer",
    ]);
    for (const role of WORKSPACE_ROLES) {
      expect(WORKSPACE_ROLE_DETAILS[role].label.length).toBeGreaterThan(2);
      expect(WORKSPACE_ROLE_DETAILS[role].details.length).toBeGreaterThan(20);
    }
    for (const mod of WORKSPACE_MODULES) {
      for (const act of mod.actions) {
        expect(PERMISSION_ACTION_LABELS[act]).toBeTruthy();
        expect(PERMISSION_ACTION_LABELS[act]).not.toContain("_");
      }
    }
  });

  it("sanitizes database & PostgREST error codes cleanly without exposing SQL internals", () => {
    const pgrst = formatUserSafeDbError(
      { code: "PGRST202", message: "Could not find function public.foo" },
      "Fallback error"
    );
    expect(pgrst).not.toContain("PGRST202");
    expect(pgrst).not.toContain("public.foo");

    const rls = formatUserSafeDbError(
      { code: "42501", message: "new row violates row-level security policy" },
      "Fallback error"
    );
    expect(rls).toBe("You don't have permission to perform this action.");

    const rawSql = formatUserSafeDbError(
      { code: "XX000", message: "SELECT * FROM auth.users crashed" },
      "Safe user fallback."
    );
    expect(rawSql).toBe("Safe user fallback.");
  });

  it("fails closed in createWorkspaceAction when atomic create_workspace_enforced RPC is missing (no non-atomic fallback)", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-uuid-1", email: "owner@avtive.app" } },
      error: null,
    });
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: "PGRST202",
        message: "Could not find the function public.create_workspace_enforced",
      },
    });

    const result = await createWorkspaceAction({
      name: "Acme Sales",
      workspaceType: "business",
      description: "Sales team workspace",
      switchImmediately: true,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).not.toContain("PGRST202");
      expect(result.formError).toContain("workspace service is not ready");
    }
    expect(mockFromInsert).not.toHaveBeenCalled();
  });

  it("retries transient email provider failures with backoff up to 3 attempts before marking failed", async () => {
    process.env.CRON_SECRET = "test-cron-secret-backoff";
    cronTables.connections = [
      { id: "c-retry", status: "pending", follow_up_status: "scheduled", contact_name: "Lead Retry" },
      { id: "c-max", status: "pending", follow_up_status: "scheduled", contact_name: "Lead Terminal" },
    ];
    cronTables.lead_submissions = [
      { id: "s-retry", communication_consent: true, opted_out_at: null },
      { id: "s-max", communication_consent: true, opted_out_at: null },
    ];
    cronTables.scheduled_jobs = [
      {
        id: "job-attempt-1",
        user_id: "u1",
        job_type: "follow_up_email",
        connection_id: "c-retry",
        lead_submission_id: "s-retry",
        reminder_id: null,
        status: "pending",
        attempts: 0,
        payload: {
          owner_name: "Alex",
          lead_name: "Lead Retry",
          lead_email: "lead@avtive-test.org",
          subject: "Hello",
          body: "Great meeting you",
        },
      },
      {
        id: "job-attempt-3",
        user_id: "u1",
        job_type: "follow_up_email",
        connection_id: "c-max",
        lead_submission_id: "s-max",
        reminder_id: null,
        status: "pending",
        attempts: 2,
        payload: {
          owner_name: "Alex",
          lead_name: "Lead Terminal",
          lead_email: "lead2@avtive-test.org",
          subject: "Hello",
          body: "Great meeting you",
        },
      },
    ];

    const res = await postCron(
      new NextRequest("http://localhost:3000/api/cron/process-jobs", {
        method: "POST",
        headers: { authorization: "Bearer test-cron-secret-backoff" },
      })
    );
    expect(res.status).toBe(200);

    const retryUpdate = cronJobUpdates.find((u) => u.id === "job-attempt-1");
    expect(retryUpdate?.patch.status).toBe("pending");
    expect(typeof retryUpdate?.patch.scheduled_for).toBe("string");

    const terminalUpdate = cronJobUpdates.find((u) => u.id === "job-attempt-3");
    expect(terminalUpdate?.patch.status).toBe("failed");
  });

  it("verifies Migration #16 additive indexes, enriched invite preview RPC, and CSP header configuration", () => {
    const mig16 = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase",
        "migrations",
        "20261221120000_v1_public_invite_preview_and_indexes.sql"
      ),
      "utf8"
    );

    expect(mig16).toContain("idx_workspace_invitations_ws_created_at");
    expect(mig16).toContain("idx_scheduled_jobs_pending_due");
    expect(mig16).toContain("idx_connections_ws_meeting_at");
    expect(mig16).toContain("idx_connections_personal_meeting_at");
    expect(mig16).toContain("'invited_email', v_inv.email");
    expect(mig16).toContain("'department_name', v_inv.department_name");
    expect(mig16).toContain("set search_path = ''");
    expect(mig16).toContain(
      "revoke all on function public.get_workspace_invitation_preview(text) from public, anon;"
    );
    expect(mig16).not.toMatch(/drop\s+table/i);
    expect(mig16).not.toMatch(/truncate\s+/i);

    const nextConfigSrc = fs.readFileSync(
      path.join(process.cwd(), "next.config.ts"),
      "utf8"
    );
    expect(nextConfigSrc).toContain("Content-Security-Policy");
    expect(nextConfigSrc).toContain("frame-ancestors 'none'");
    expect(nextConfigSrc).toContain("Strict-Transport-Security");
  });
});
