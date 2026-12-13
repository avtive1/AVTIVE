import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const envState = { adminConfigured: true };
const adminTables: Record<string, unknown[]> = {};
const jobUpdates: Array<{ id: string; patch: Record<string, unknown> }> = [];
const insertedNotifications: Array<Record<string, unknown>> = [];

vi.mock("@/lib/env", () => ({
  isServerSupabaseAdminConfigured: () => envState.adminConfigured,
}));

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
            data: (adminTables[table] ?? []) as unknown[],
            error: null,
          }),
          maybeSingle: async () => {
            const rows = (adminTables[table] ?? []) as Record<string, unknown>[];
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
          then: (resolve: (value: { error: null }) => void) => {
            if (table === "scheduled_jobs" && typeof filters.id === "string") {
              jobUpdates.push({ id: filters.id, patch });
            }
            resolve({ error: null });
          },
        };
        return chain;
      },
      insert: async (row: Record<string, unknown>) => {
        if (table === "notifications") {
          insertedNotifications.push(row);
        }
        return { error: null };
      },
    }),
  }),
}));

import { POST as processCronJobs } from "@/app/api/cron/process-jobs/route";

describe("Persistent Scheduled Jobs Cron Worker (/api/cron/process-jobs)", () => {
  const origSecret = process.env.CRON_SECRET;
  const origResend = process.env.RESEND_API_KEY;
  const origEmailFrom = process.env.EMAIL_FROM;

  beforeEach(() => {
    envState.adminConfigured = true;
    jobUpdates.length = 0;
    insertedNotifications.length = 0;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
  });

  afterEach(() => {
    if (origSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origSecret;
    if (origResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = origResend;
    if (origEmailFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = origEmailFrom;
  });

  it("rejects unauthorized or unconfigured cron requests", async () => {
    delete process.env.CRON_SECRET;
    const unconfRes = await processCronJobs(
      new NextRequest("http://localhost:3000/api/cron/process-jobs", {
        method: "POST",
      })
    );
    expect(unconfRes.status).toBe(503);

    process.env.CRON_SECRET = "super-secret-cron-token";
    const unauthRes = await processCronJobs(
      new NextRequest("http://localhost:3000/api/cron/process-jobs", {
        method: "POST",
        headers: { authorization: "Bearer wrong-token" },
      })
    );
    expect(unauthRes.status).toBe(401);
  });

  it("processes reminders, cancels obsolete pending reminders, and flags unconfigured email providers honestly", async () => {
    process.env.CRON_SECRET = "super-secret-cron-token";

    adminTables.connections = [
      {
        id: "conn-accepted",
        status: "accepted",
        follow_up_status: "none",
        contact_name: "Accepted User",
      },
      {
        id: "conn-pending",
        status: "pending",
        follow_up_status: "scheduled",
        contact_name: "Pending Lead",
      },
    ];
    adminTables.lead_submissions = [
      {
        id: "sub-1",
        communication_consent: true,
        opted_out_at: null,
      },
    ];
    adminTables.scheduled_jobs = [
      {
        id: "job-cancelled-rem",
        user_id: "user-1",
        job_type: "pending_connection_reminder",
        connection_id: "conn-accepted",
        lead_submission_id: null,
        reminder_id: "rem-1",
        status: "pending",
        attempts: 0,
        payload: { person_name: "Accepted User" },
      },
      {
        id: "job-email-unconf",
        user_id: "user-1",
        job_type: "follow_up_email",
        connection_id: "conn-pending",
        lead_submission_id: "sub-1",
        reminder_id: null,
        status: "pending",
        attempts: 0,
        payload: {
          owner_name: "Alex Rivera",
          lead_name: "Pending Lead",
          lead_email: "lead@example.com",
          subject: "Hi {{lead_name}}",
          body: "Nice meeting you!",
        },
      },
      {
        id: "job-personal-rem",
        user_id: "user-1",
        job_type: "personal_reminder",
        connection_id: null,
        lead_submission_id: null,
        reminder_id: "rem-2",
        status: "pending",
        attempts: 0,
        payload: { person_name: "Samira Khan" },
      },
    ];

    const res = await processCronJobs(
      new NextRequest("http://localhost:3000/api/cron/process-jobs", {
        method: "POST",
        headers: { authorization: "Bearer super-secret-cron-token" },
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.summary).toEqual({
      scanned: 3,
      sent: 1,
      cancelled: 1,
      providerUnconfigured: 1,
      failed: 0,
    });

    expect(insertedNotifications).toHaveLength(1);
    expect(insertedNotifications[0].title).toContain("Samira Khan");

    expect(
      jobUpdates.find((u) => u.id === "job-cancelled-rem")?.patch.status
    ).toBe("cancelled");
    expect(
      jobUpdates.find((u) => u.id === "job-email-unconf")?.patch.status
    ).toBe("provider_unconfigured");
    expect(
      jobUpdates.find((u) => u.id === "job-personal-rem")?.patch.status
    ).toBe("sent");
  });
});
