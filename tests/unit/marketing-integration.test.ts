import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildAuthFlowHref,
  extractAttributionParams,
} from "@/features/auth/account-type-intent";
import {
  parseLegacyExportContent,
  planLegacyImportOperations,
} from "@/features/marketing/legacy-import";
import {
  buildMarketingToAppHref,
  getCanonicalAppOrigin,
  isAppOnlyPathname,
  isMarketingHostname,
  normalizeHostname,
} from "@/features/marketing/marketing-links";
import { buildEarlyAccessWelcomeEmail } from "@/features/marketing/waitlist-email";
import {
  normalizeWaitlistEmail,
  normalizeWaitlistPhone,
  waitlistSubmitSchema,
  waitlistUnsubscribeSchema,
} from "@/features/marketing/waitlist.schemas";

const updateSessionMock = vi.fn(async (_req: NextRequest) => {
  void _req;
  return NextResponse.next();
});

vi.mock("@/lib/supabase/proxy", () => ({
  updateSession: (req: NextRequest) => updateSessionMock(req),
}));

import { proxy } from "@/proxy";

describe("Marketing Website Integration — Hostname Routing, Attribution & Legacy Importer", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    updateSessionMock.mockClear();
  });

  describe("Hostname & Route Separation", () => {
    it("identifies marketing domains strictly without capturing app, preview, or localhost hosts", () => {
      expect(isMarketingHostname("www.avtive.app")).toBe(true);
      expect(isMarketingHostname("avtive.app")).toBe(true);
      expect(isMarketingHostname("WWW.AVTIVE.APP:443")).toBe(true);
      expect(isMarketingHostname("www.avtive.app, proxy.internal")).toBe(true);

      expect(isMarketingHostname("app.avtive.app")).toBe(false);
      expect(isMarketingHostname("avtive-rho.vercel.app")).toBe(false);
      expect(isMarketingHostname("avtive-git-feat.vercel.app")).toBe(false);
      expect(isMarketingHostname("localhost:3000")).toBe(false);
      expect(isMarketingHostname("")).toBe(false);

      process.env.MARKETING_HOSTNAMES = "staging-www.avtive.app";
      expect(isMarketingHostname("staging-www.avtive.app")).toBe(true);
    });

    it("classifies app-only pathnames without intercepting marketing or public card routes", () => {
      expect(isAppOnlyPathname("/login")).toBe(true);
      expect(isAppOnlyPathname("/register")).toBe(true);
      expect(isAppOnlyPathname("/signup")).toBe(true);
      expect(isAppOnlyPathname("/dashboard")).toBe(true);
      expect(isAppOnlyPathname("/workspaces/invite/abc")).toBe(true);
      expect(isAppOnlyPathname("/auth/callback")).toBe(true);

      expect(isAppOnlyPathname("/")).toBe(false);
      expect(isAppOnlyPathname("/marketing")).toBe(false);
      expect(isAppOnlyPathname("/beta-access")).toBe(false);
      expect(isAppOnlyPathname("/unsubscribe")).toBe(false);
      expect(isAppOnlyPathname("/p/jane-doe")).toBe(false);
    });

    it("builds safe relative links on preview/app hosts and canonical App URLs on marketing hosts", () => {
      process.env.NEXT_PUBLIC_APP_URL = "https://app.avtive.app";

      const incoming = new URLSearchParams(
        "utm_source=google&utm_campaign=launch_2026&evil=ignore"
      );

      // On preview / localhost -> relative URL
      const localRegister = buildMarketingToAppHref("/register", {
        source: "marketing_hero",
        incomingParams: incoming,
        currentHost: "avtive-rho.vercel.app",
      });
      expect(localRegister).toBe(
        "/register?source=marketing_hero&utm_source=google&utm_campaign=launch_2026"
      );

      // On www.avtive.app -> absolute App origin URL
      const prodRegister = buildMarketingToAppHref("/register", {
        source: "marketing_hero",
        accountType: "team",
        incomingParams: incoming,
        currentHost: "www.avtive.app",
      });
      expect(prodRegister).toBe(
        "https://app.avtive.app/register?accountType=team&source=marketing_hero&utm_source=google&utm_campaign=launch_2026"
      );

      // Rejects open-redirect external next URLs
      const safeNext = buildMarketingToAppHref("/login", {
        source: "marketing_navbar",
        next: "https://evil.example/phish",
        currentHost: "www.avtive.app",
      });
      expect(safeNext).toBe(
        "https://app.avtive.app/login?source=marketing_navbar"
      );
      expect(safeNext).not.toContain("evil.example");
    });

    it("never falls back to a marketing hostname as the canonical app origin", () => {
      process.env.NEXT_PUBLIC_APP_URL = "https://www.avtive.app";
      process.env.NEXT_PUBLIC_SITE_URL = "https://avtive.app";
      expect(getCanonicalAppOrigin()).toBe("https://app.avtive.app");
      expect(normalizeHostname("App.Avtive.App:443")).toBe("app.avtive.app");
    });

    it("preserves safe attribution params across auth routes (/signup, /register, /login)", () => {
      const extracted = extractAttributionParams(
        new URLSearchParams(
          "source=marketing_hero&utm_source=linkedin&utm_medium=social&next=/dashboard&bad=<script>"
        )
      );
      expect(extracted).toEqual({
        source: "marketing_hero",
        utm_source: "linkedin",
        utm_medium: "social",
      });

      expect(
        buildAuthFlowHref("/register", {
          accountType: "team",
          next: "/dashboard",
          attribution: extracted,
        })
      ).toBe(
        "/register?accountType=team&next=%2Fdashboard&source=marketing_hero&utm_source=linkedin&utm_medium=social"
      );

      expect(
        buildAuthFlowHref("/login", {
          accountType: "team",
          attribution: extracted,
        })
      ).toBe(
        "/login?source=marketing_hero&utm_source=linkedin&utm_medium=social"
      );
    });

    it("proxy rewrites / on www.avtive.app to /marketing, redirects app routes to app origin, and leaves app/preview root untouched", async () => {
      process.env.NEXT_PUBLIC_APP_URL = "https://app.avtive.app";

      // 1. Marketing domain root -> internal rewrite to /marketing
      const marketingRootReq = new NextRequest("https://www.avtive.app/", {
        headers: { host: "www.avtive.app" },
      });
      const marketingRootRes = await proxy(marketingRootReq);
      expect(marketingRootRes.headers.get("x-middleware-rewrite")).toContain(
        "/marketing"
      );
      expect(updateSessionMock).not.toHaveBeenCalled();

      // 2. App route hit on marketing domain -> 307 redirect to canonical app origin
      const appOnMarketingReq = new NextRequest(
        "https://www.avtive.app/register?source=marketing_hero&utm_source=x",
        { headers: { host: "www.avtive.app" } }
      );
      const appOnMarketingRes = await proxy(appOnMarketingReq);
      expect(appOnMarketingRes.status).toBe(307);
      expect(appOnMarketingRes.headers.get("location")).toBe(
        "https://app.avtive.app/register?source=marketing_hero&utm_source=x"
      );

      // 3. Preview/App domain root -> passes through to updateSession (Welcome Back preserved)
      const previewRootReq = new NextRequest("https://avtive-rho.vercel.app/", {
        headers: { host: "avtive-rho.vercel.app" },
      });
      await proxy(previewRootReq);
      expect(updateSessionMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("Waitlist Validation & Email Safety", () => {
    it("normalizes email and phone consistently and validates payloads", () => {
      expect(normalizeWaitlistEmail("  Jane.Doe@Example.COM ")).toBe(
        "jane.doe@example.com"
      );
      expect(normalizeWaitlistPhone("+1 (415) 555-0192")).toBe("+14155550192");
      expect(normalizeWaitlistPhone("0300-1234567")).toBe("03001234567");

      const valid = waitlistSubmitSchema.safeParse({
        name: "Jane Doe",
        email: "Jane@Example.com",
        phone: "+1 415 555 0192",
        role: "Business Owner / Founder",
        consentSource: "marketing_navbar_waitlist",
      });
      expect(valid.success).toBe(true);

      const badPhone = waitlistSubmitSchema.safeParse({
        name: "Jane Doe",
        email: "jane@example.com",
        phone: "123",
        role: "Student",
      });
      expect(badPhone.success).toBe(false);

      expect(waitlistUnsubscribeSchema.safeParse({}).success).toBe(false);
      expect(
        waitlistUnsubscribeSchema.safeParse({ token: "a".repeat(32) }).success
      ).toBe(true);
      expect(
        waitlistUnsubscribeSchema.safeParse({ userId: "firestoreDocId123" })
          .success
      ).toBe(true);
    });

    it("escapes user-supplied name and role in welcome email HTML", () => {
      const email = buildEarlyAccessWelcomeEmail({
        name: '<script>alert("xss")</script>',
        role: 'Founder & "CEO"',
        baseUrl: "https://www.avtive.app",
        unsubscribeUrl: "https://www.avtive.app/unsubscribe?token=abc",
        appRegisterUrl: "https://app.avtive.app/register?source=waitlist",
      });
      expect(email.html).not.toContain("<script>");
      expect(email.html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
      expect(email.html).toContain("Founder &amp; &quot;CEO&quot;");
    });
  });

  describe("Legacy Data Import Parser, Deduplication & Safety Planner", () => {
    it("parses Firestore __collections__.Users exports preserving original IDs, timestamps, opt-outs, and unmapped fields", () => {
      const firestoreExport = JSON.stringify({
        __collections__: {
          Users: {
            doc_001: {
              name: "Ali Khan",
              email: "Ali.Khan@Example.com",
              phone: "+92 300 1234567",
              role: "Business Owner / Founder",
              createdAt: { _seconds: 1735689600, _nanoseconds: 0 },
              isSubscribed: true,
              legacyCampaignTag: "nstp_launch",
            },
            doc_002: {
              name: "Sara Ahmed",
              email: "sara@example.com",
              phone: "0311-9876543",
              role: "Student",
              createdAt: "2025-02-01T10:00:00Z",
              isSubscribed: false,
              unsubscribeReason: "Too busy right now",
              unsubscribedAt: "2025-02-05T12:00:00Z",
            },
            doc_bad: {
              name: "Broken Row",
              email: "not-an-email",
            },
          },
        },
      });

      const parsed = parseLegacyExportContent(
        firestoreExport,
        "auto",
        "firestore-users.json"
      );

      expect(parsed.detectedFormat).toBe("firestore_json");
      expect(parsed.totalRows).toBe(3);
      expect(parsed.validRecords).toHaveLength(2);
      expect(parsed.issues).toHaveLength(1);
      expect(parsed.issues[0]).toMatchObject({
        legacySourceId: "doc_bad",
        action: "failed",
      });
      expect(parsed.unmappedFields).toContain("legacyCampaignTag");

      const ali = parsed.validRecords.find((r) => r.legacySourceId === "doc_001");
      expect(ali).toBeDefined();
      expect(ali?.email).toBe("Ali.Khan@Example.com");
      expect(ali?.emailNormalized).toBe("ali.khan@example.com");
      expect(ali?.phone).toBe("+92 300 1234567");
      expect(ali?.phoneNormalized).toBe("+923001234567");
      expect(ali?.legacyCreatedAt).toBe("2025-01-01T00:00:00.000Z");
      expect(ali?.legacyRawPayload).toMatchObject({
        legacyCampaignTag: "nstp_launch",
      });

      const sara = parsed.validRecords.find((r) => r.legacySourceId === "doc_002");
      expect(sara?.isSubscribed).toBe(false);
      expect(sara?.unsubscribeReason).toBe("Too busy right now");
      expect(sara?.unsubscribedAt).toBe("2025-02-05T12:00:00.000Z");
    });

    it("parses CSV exports with quoted commas and deduplicates normalized emails while honoring opt-out", () => {
      const csv = [
        'id,name,email,phone,role,isSubscribed,createdAt',
        'csv1,"Khan, Nadia",NADIA@example.com,"+1 (415) 555-0111",Employee,true,2025-01-10T00:00:00Z',
        'csv2,"Nadia Khan",nadia@example.com,"+1 (415) 555-0111",Employee,false,2025-01-12T00:00:00Z',
      ].join("\n");

      const parsed = parseLegacyExportContent(csv, "csv", "waitlist.csv");
      expect(parsed.detectedFormat).toBe("csv");
      expect(parsed.validRecords).toHaveLength(1);
      expect(parsed.validRecords[0]?.isSubscribed).toBe(false);
      expect(parsed.validRecords[0]?.legacySourceId).toBe("csv2");
      expect(parsed.issues.filter((i) => i.action === "skipped")).toHaveLength(1);
    });

    it("never overwrites newer web_marketing records and enforces idempotent skips + opt-out propagation", () => {
      const incoming = parseLegacyExportContent(
        JSON.stringify([
          {
            id: "old_1",
            name: "Existing Live User",
            email: "live@example.com",
            phone: "+1 415 555 0101",
            isSubscribed: true,
            createdAt: "2025-01-01T00:00:00Z",
          },
          {
            id: "old_2",
            name: "Opted Out Legacy",
            email: "optout@example.com",
            phone: "+1 415 555 0102",
            isSubscribed: false,
            unsubscribedAt: "2025-02-01T00:00:00Z",
          },
          {
            id: "old_3",
            name: "Brand New Legacy Lead",
            email: "newlegacy@example.com",
            phone: "+1 415 555 0103",
            isSubscribed: true,
          },
        ]),
        "json",
        "export.json"
      );

      const plan = planLegacyImportOperations(incoming.validRecords, [
        {
          id: "db-live-1",
          email_normalized: "live@example.com",
          phone_normalized: "+14155550101",
          source_system: "web_marketing",
          legacy_source_id: null,
          is_subscribed: true,
          legacy_created_at: null,
          updated_at: "2026-12-20T00:00:00Z",
          created_at: "2026-12-20T00:00:00Z",
        },
        {
          id: "db-live-2",
          email_normalized: "optout@example.com",
          phone_normalized: "+14155550102",
          source_system: "web_marketing",
          legacy_source_id: null,
          is_subscribed: true,
          legacy_created_at: null,
          updated_at: "2026-12-20T00:00:00Z",
          created_at: "2026-12-20T00:00:00Z",
        },
      ]);

      expect(plan.skips).toHaveLength(1);
      expect(plan.skips[0]?.record.emailNormalized).toBe("live@example.com");

      expect(plan.updates).toHaveLength(1);
      expect(plan.updates[0]?.existingId).toBe("db-live-2");
      expect(plan.updates[0]?.record.isSubscribed).toBe(false);

      expect(plan.creates).toHaveLength(1);
      expect(plan.creates[0]?.record.emailNormalized).toBe(
        "newlegacy@example.com"
      );
    });
  });

  describe("Additive Migration #18 SQL Security Guardrails", () => {
    it("enables RLS, revokes public/anon/authenticated access, and never touches auth.users", () => {
      const sqlPath = path.join(
        process.cwd(),
        "supabase",
        "migrations",
        "20261221190000_marketing_waitlist_and_legacy_import.sql"
      );
      const sql = fs.readFileSync(sqlPath, "utf8");

      expect(sql).toContain(
        "create table if not exists public.marketing_waitlist_leads"
      );
      expect(sql).toContain(
        "create table if not exists public.legacy_import_runs"
      );
      expect(sql).toContain(
        "alter table public.marketing_waitlist_leads enable row level security;"
      );
      expect(sql).toContain(
        "alter table public.legacy_import_runs enable row level security;"
      );
      expect(sql).toContain(
        "revoke all on table public.marketing_waitlist_leads from public, anon, authenticated;"
      );
      expect(sql).toContain(
        "revoke all on table public.legacy_import_runs from public, anon, authenticated;"
      );
      expect(sql).toContain(
        "grant select, insert, update, delete on table public.marketing_waitlist_leads to service_role;"
      );
      // Must never insert or alter auth.users
      expect(sql.toLowerCase()).not.toMatch(/insert\s+into\s+auth\.users/);
      expect(sql.toLowerCase()).not.toMatch(/drop\s+table/);
    });
  });
});
