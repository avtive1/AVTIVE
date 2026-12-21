import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  user: { id: "user-normal-1", email: "member@example.com" } as {
    id: string;
    email?: string;
  } | null,
  isSuspended: false,
  adminRecord: { isAdmin: false, adminRole: null } as {
    isAdmin: boolean;
    adminRole: "super_admin" | "moderator" | "verifier" | null;
  },
  rpcResponses: new Map<string, { data: unknown; error: unknown }>(),
  insertedRows: [] as Array<{ table: string; payload: Record<string, unknown> }>,
  removedStorage: [] as Array<{ bucket: string; paths: string[] }>,
  sentEmails: [] as Array<Record<string, unknown>>,
};

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  isServerSupabaseAdminConfigured: () => true,
  getSiteUrl: () => "https://avtive-rho.vercel.app",
}));

vi.mock("@/features/auth/auth.queries", () => ({
  getActiveAccountSuspension: async () => ({
    suspended: state.isSuspended,
    reason: state.isSuspended ? "Suspended for QA test" : null,
  }),
  getPlatformAdminRecord: async () => state.adminRecord,
}));

vi.mock("@/features/notifications/notifications.server", () => ({
  dispatchUserNotification: vi.fn(
    async (opts: {
      userId: string;
      type: string;
      title: string;
      body: string;
      connectionId?: string | null;
      skipInApp?: boolean;
    }) => {
      if (!opts.skipInApp) {
        state.insertedRows.push({
          table: "notifications",
          payload: {
            user_id: opts.userId,
            type: opts.type,
            title: opts.title,
            body: opts.body,
            connection_id: opts.connectionId ?? null,
          },
        });
      }
      return { inAppSent: !opts.skipInApp, emailSent: false };
    }
  ),
}));

vi.mock("@/lib/providers/email", () => ({
  sendTransactionalEmail: vi.fn(async (req: Record<string, unknown>) => {
    state.sentEmails.push(req);
    return { ok: true, provider: "resend", messageId: "msg-qa-1" };
  }),
  isEmailProviderConfigured: () => true,
}));

vi.mock("@/lib/providers/messaging", () => ({
  sendFollowUpMessage: vi.fn(async () => ({
    ok: false,
    unconfigured: true,
    error: "Not configured",
  })),
}));

vi.mock("@/features/workspaces/workspaces.queries", () => ({
  resolveActiveWorkspaceContext: async () => ({
    workspaceId: null,
    role: "owner",
    isPersonal: true,
    departmentName: null,
    modulePermissions: {},
    viewerShares: [],
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user }, error: null }),
    },
    storage: {
      from: (bucket: string) => ({
        upload: async () => ({ error: null }),
        remove: async (paths: string[]) => {
          state.removedStorage.push({ bucket, paths });
          return { error: null };
        },
        createSignedUrl: async (p: string) => ({
          data: { signedUrl: `https://signed.example/${bucket}/${p}` },
          error: null,
        }),
      }),
    },
    from: (table: string) => ({
      select: () => {
        const chain = {
          eq: () => chain,
          in: () => chain,
          is: () => chain,
          or: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => {
            if (table === "meeting_recordings") {
              return {
                data: {
                  id: "11111111-1111-4111-8111-111111111111",
                  user_id: state.user?.id ?? "user-normal-1",
                  workspace_id: null,
                  storage_path: "user-normal-1/rec.webm",
                  mime_type: "audio/webm",
                  retention_expires_at: new Date(
                    Date.now() + 86_400_000
                  ).toISOString(),
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
        };
        return chain;
      },
      insert: (payload: Record<string, unknown>) => {
        state.insertedRows.push({ table, payload });
        return {
          select: () => ({
            single: async () => ({
              data: {
                id: "22222222-2222-4222-8222-222222222222",
                format: payload.format ?? "csv",
                status: payload.status ?? "completed",
                file_name: payload.file_name ?? "export.csv",
                file_size_bytes: payload.file_size_bytes ?? 100,
                expires_at: payload.expires_at ?? new Date().toISOString(),
                created_at: new Date().toISOString(),
              },
              error: null,
            }),
          }),
        };
      },
      update: () => ({
        eq: () => ({ eq: async () => ({ error: null }) }),
      }),
      delete: () => ({
        eq: async () => ({ error: null }),
      }),
    }),
  }),
}));

const adminMockTables: Record<string, Record<string, unknown>[]> = {};

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (fn: string) =>
      state.rpcResponses.get(fn) ?? { data: null, error: null },
    storage: {
      from: (bucket: string) => ({
        createSignedUrl: async (p: string) => ({
          data: { signedUrl: `https://signed.example/${bucket}/${p}` },
          error: null,
        }),
        download: async () => ({
          data: new Blob(["hello attachment"], { type: "text/plain" }),
          error: null,
        }),
        remove: async (paths: string[]) => {
          state.removedStorage.push({ bucket, paths });
          return { error: null };
        },
      }),
    },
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
            data: adminMockTables[table] ?? [],
            error: null,
          }),
          maybeSingle: async () => {
            const rows = adminMockTables[table] ?? [];
            const found = rows.find((r) =>
              Object.entries(filters).every(([k, v]) => r[k] === v)
            );
            return { data: found ?? null, error: null };
          },
        };
        return chain;
      },
      update: () => {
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
              data: { id: filters.id ?? "job-1" },
              error: null,
            }),
          }),
          then: (resolve: (v: { error: null }) => void) =>
            resolve({ error: null }),
        };
        return chain;
      },
      insert: async (payload: Record<string, unknown>) => {
        state.insertedRows.push({ table, payload });
        return { error: null };
      },
      delete: () => ({
        eq: async () => ({ error: null }),
      }),
    }),
  }),
}));

import {
  moderateProfileReportAction,
  reviewIdentityVerificationAction,
  setAccountSuspensionAction,
} from "@/features/admin/admin.actions";
import { GET as getVerificationDoc } from "@/app/api/admin/verification-doc/route";
import { POST as postExport } from "@/app/api/exports/route";
import { POST as postPublicRecommendation } from "@/app/api/public/recommendations/route";
import { POST as postCronJobs } from "@/app/api/cron/process-jobs/route";
import { GET as getRecordingSignedUrl } from "@/app/api/dashboard/smart-notes/recordings/route";
import { POST as postVerificationUpload } from "@/app/api/verification/upload/route";
import { submitIdentityVerificationAction } from "@/features/verification/verification.actions";
import { requestAccountLifecycleAction } from "@/features/account/account.actions";

describe("V1 Complete QA Hardening Regressions", () => {
  const origCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    state.user = { id: "user-normal-1", email: "member@example.com" };
    state.isSuspended = false;
    state.adminRecord = { isAdmin: false, adminRole: null };
    state.rpcResponses.clear();
    state.insertedRows.length = 0;
    state.removedStorage.length = 0;
    state.sentEmails.length = 0;
    for (const key of Object.keys(adminMockTables)) {
      delete adminMockTables[key];
    }
    process.env.CRON_SECRET = "qa-cron-secret-123456";
  });

  afterEach(() => {
    if (origCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origCronSecret;
  });

  it("V1: blocks non-admin authenticated users from Platform Admin actions and private verification docs", async () => {
    const revRes = await reviewIdentityVerificationAction({
      verificationId: "11111111-1111-4111-8111-111111111111",
      decision: "approved",
    });
    expect(revRes.ok).toBe(false);
    expect(revRes.message).toContain("Forbidden");

    const suspRes = await setAccountSuspensionAction({
      targetUserId: "22222222-2222-4222-8222-222222222222",
      suspend: true,
    });
    expect(suspRes.ok).toBe(false);
    expect(suspRes.message).toContain("Forbidden");

    const modRes = await moderateProfileReportAction({
      reportId: "33333333-3333-4333-8333-333333333333",
      status: "dismissed",
    });
    expect(modRes.ok).toBe(false);
    expect(modRes.message).toContain("Forbidden");

    const docRes = await getVerificationDoc(
      new NextRequest(
        "http://localhost:3000/api/admin/verification-doc?id=11111111-1111-4111-8111-111111111111&slot=document_front"
      )
    );
    expect(docRes.status).toBe(403);

    // Role granularity: verifier cannot suspend accounts; moderator cannot view KYC docs
    state.adminRecord = { isAdmin: true, adminRole: "verifier" };
    const verifierSuspend = await setAccountSuspensionAction({
      targetUserId: "22222222-2222-4222-8222-222222222222",
      suspend: true,
    });
    expect(verifierSuspend.ok).toBe(false);
    expect(verifierSuspend.message).toContain("Forbidden");

    state.adminRecord = { isAdmin: true, adminRole: "moderator" };
    const modDoc = await getVerificationDoc(
      new NextRequest(
        "http://localhost:3000/api/admin/verification-doc?id=11111111-1111-4111-8111-111111111111&slot=document_front"
      )
    );
    expect(modDoc.status).toBe(403);
  });

  it("V2: POST /api/exports records DB-valid status 'completed' and blocks suspended accounts", async () => {
    const res = await postExport(
      new NextRequest("http://localhost:3000/api/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modules: ["contacts"], format: "csv" }),
      })
    );
    expect(res.status).toBe(201);
    const inserted = state.insertedRows.find((r) => r.table === "export_requests");
    expect(inserted?.payload.status).toBe("completed");

    state.isSuspended = true;
    const blocked = await postExport(
      new NextRequest("http://localhost:3000/api/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modules: ["contacts"], format: "csv" }),
      })
    );
    expect(blocked.status).toBe(403);
  });

  it("V3 & Sec 4/7: cron worker blocks forged follow-ups, prevents cross-user notification injection, sends email attachments, and purges expired 90-day recordings", async () => {
    adminMockTables.connections = [
      {
        id: "conn-1",
        status: "pending",
        follow_up_status: "scheduled",
        contact_name: "Lead One",
      },
    ];
    adminMockTables.lead_submissions = [
      { id: "sub-1", communication_consent: true, opted_out_at: null },
    ];
    adminMockTables.reminders = [
      {
        id: "rem-legit",
        user_id: "user-normal-1",
        assigned_to_user_id: "user-normal-1",
      },
    ];
    adminMockTables.meeting_recordings = [
      {
        id: "rec-expired-1",
        storage_path: "user-normal-1/old-91d.webm",
      },
    ];
    adminMockTables.scheduled_jobs = [
      {
        id: "job-forged-spam",
        user_id: "user-normal-1",
        job_type: "follow_up_email",
        connection_id: null,
        lead_submission_id: null,
        reminder_id: null,
        status: "pending",
        attempts: 0,
        payload: { to: "victim@example.com", subject: "Spam", body: "Spam" },
      },
      {
        id: "job-forged-notif",
        user_id: "user-normal-1",
        job_type: "commitment_reminder",
        connection_id: null,
        lead_submission_id: null,
        reminder_id: "rem-legit",
        status: "pending",
        attempts: 0,
        payload: {
          person_name: "Victim",
          assigned_to_user_id: "victim-user-uuid",
        },
      },
      {
        id: "job-valid-email-att",
        user_id: "user-normal-1",
        job_type: "follow_up_email",
        connection_id: "conn-1",
        lead_submission_id: "sub-1",
        reminder_id: null,
        status: "pending",
        attempts: 0,
        payload: {
          owner_name: "Alex",
          lead_name: "Lead One",
          lead_email: "lead@example.com",
          subject: "Hi {{lead_name}}",
          body: "Attached brochure",
          attachments: [
            {
              name: "brochure.txt",
              path: "user-normal-1/brochure.txt",
              mimeType: "text/plain",
            },
            {
              name: "evil.txt",
              path: "other-user/secret.txt",
              mimeType: "text/plain",
            },
          ],
        },
      },
    ];

    const res = await postCronJobs(
      new NextRequest("http://localhost:3000/api/cron/process-jobs", {
        method: "POST",
        headers: { authorization: "Bearer qa-cron-secret-123456" },
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.summary.cancelled).toBe(1);
    expect(json.summary.sent).toBe(2);
    expect(json.recordingsPurged).toBe(1);

    // Cross-user notification injection must fall back strictly to job.user_id
    const notif = state.insertedRows.find((r) => r.table === "notifications");
    expect(notif?.payload.user_id).toBe("user-normal-1");

    // Valid follow-up email must include ONLY owner-scoped attachment (never other-user)
    expect(state.sentEmails).toHaveLength(1);
    expect(state.sentEmails[0].attachments).toHaveLength(1);

    // Expired recording storage object must be removed
    expect(state.removedStorage).toContainEqual({
      bucket: "meeting-recordings",
      paths: ["user-normal-1/old-91d.webm"],
    });
  });

  it("Sec 8: POST /api/public/recommendations handles SQL RPC { status: 'pending_approval' } cleanly", async () => {
    state.rpcResponses.set("submit_public_recommendation", {
      data: {
        status: "pending_approval",
        recommendation_id: "44444444-4444-4444-8444-444444444444",
        owner_user_id: "user-normal-1",
      },
      error: null,
    });

    const okRes = await postPublicRecommendation(
      new NextRequest("http://localhost:3000/api/public/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "valid-recommendation-token-123456",
          recommenderName: "Sara Khan",
          recommenderPosition: "VP Product",
          rating: 5,
          content: "Fantastic partner to work with on digital transformation projects.",
        }),
      })
    );
    expect(okRes.status).toBe(201);
    const okJson = await okRes.json();
    expect(okJson.ok).toBe(true);
    expect(okJson.status).toBe("pending_approval");

    state.rpcResponses.set("submit_public_recommendation", {
      data: { status: "already_submitted" },
      error: null,
    });
    const dupRes = await postPublicRecommendation(
      new NextRequest("http://localhost:3000/api/public/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "valid-recommendation-token-123456",
          recommenderName: "Sara Khan",
          recommenderPosition: "VP Product",
          rating: 5,
          content: "Fantastic partner to work with on digital transformation projects.",
        }),
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it("Sec 7: GET /api/dashboard/smart-notes/recordings issues short-lived signed playback URL and blocks suspended users", async () => {
    const res = await getRecordingSignedUrl(
      new NextRequest(
        "http://localhost:3000/api/dashboard/smart-notes/recordings?id=11111111-1111-4111-8111-111111111111"
      )
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.signedUrl).toContain("meeting-recordings");

    state.isSuspended = true;
    const blocked = await getRecordingSignedUrl(
      new NextRequest(
        "http://localhost:3000/api/dashboard/smart-notes/recordings?id=11111111-1111-4111-8111-111111111111"
      )
    );
    expect(blocked.status).toBe(403);
  });

  it("V5 & Sec 2: verification rejects javascript: XSS URLs, path traversal, and spoofed MIME files; maps composite safely; account lifecycle uses DB-valid enums", async () => {
    const xssRes = await submitIdentityVerificationAction({
      method: "linkedin",
      linkedinUrl: "javascript:alert(1)",
      submissionNotes: "",
    });
    expect(xssRes.ok).toBe(false);

    const traversalRes = await submitIdentityVerificationAction({
      method: "cnic",
      documentFrontPath: "user-normal-1/../other-user/id.png",
      submissionNotes: "",
    });
    expect(traversalRes.ok).toBe(false);

    const compRes = await submitIdentityVerificationAction({
      method: "composite",
      documentFrontPath: "user-normal-1/front.png",
      submissionNotes: "Bundle submission",
    });
    expect(compRes.ok).toBe(true);
    const verInsert = state.insertedRows.find(
      (r) => r.table === "identity_verifications"
    );
    expect(verInsert?.payload.method).toBe("cnic");
    expect(String(verInsert?.payload.submission_notes)).toContain(
      "[Full Verification Bundle]"
    );

    const fakePngForm = new FormData();
    fakePngForm.append("slot", "document_front");
    fakePngForm.append(
      "file",
      new File(["<html>not a png</html>"], "fake.png", { type: "image/png" })
    );
    const uploadRes = await postVerificationUpload(
      new NextRequest("http://localhost:3000/api/verification/upload", {
        method: "POST",
        body: fakePngForm,
      })
    );
    expect(uploadRes.status).toBe(400);

    const lifeRes = await requestAccountLifecycleAction({
      requestType: "deactivation",
      reason: "Taking a short break",
    });
    expect(lifeRes.ok).toBe(true);
    const lifeInsert = state.insertedRows.find(
      (r) => r.table === "account_lifecycle_requests"
    );
    expect(lifeInsert?.payload.request_type).toBe("deactivate");
    expect(lifeInsert?.payload.status).toBe("active");
  });

  it("Migration #14 contains all forward-only security, linter, and RBAC hardening SQL clauses", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261220120000_v1_qa_security_rbac_and_schema_hardening.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("((select auth.jwt()) ->> 'email')");
    expect(sql).toContain("public.rls_auto_enable()");
    expect(sql).toContain(
      "revoke all on function public.is_user_suspended(uuid) from public, anon, authenticated"
    );
    expect(sql).toContain("protect_workspace_member_privilege_escalation");
    expect(sql).toContain("workspace_removed_members_update_admin");
    expect(sql).toContain("idx_connections_user_workspace_dedupe_key");
  });
});
