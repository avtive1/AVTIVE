import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";

const mockRpc = vi.fn();

vi.mock("@/lib/env", () => ({
  isPublicSupabaseConfigured: () => true,
  isServerSupabaseAdminConfigured: () => false,
  getSiteUrl: () => "https://avtive.app",
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: mockRpc,
  }),
}));

import { lookupPublicCardBySlug } from "@/features/cards/cards.queries";
import { resolveRequestSiteUrl } from "@/lib/site-url";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("QR Code Sharing & Public Card 404 Root-Cause Fixes", () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it("normalizes bare apex avtive.app to canonical https://www.avtive.app", async () => {
    const origin = await resolveRequestSiteUrl();
    expect(origin).toBe("https://www.avtive.app");
  });

  it("distinguishes RPC errors from genuinely missing slugs in lookupPublicCardBySlug", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "connection timeout", code: "57014" },
    });
    const errResult = await lookupPublicCardBySlug("valid-slug-123");
    expect(errResult.status).toBe("error");

    mockRpc.mockResolvedValueOnce({
      data: null,
      error: null,
    });
    const missingResult = await lookupPublicCardBySlug("unknown-slug-123");
    expect(missingResult.status).toBe("not_found");

    const badSlugResult = await lookupPublicCardBySlug("BAD!SLUG");
    expect(badSlugResult.status).toBe("not_found");

    mockRpc.mockResolvedValueOnce({
      data: {
        username_slug: "valid-slug-123",
        name: "Amina Tariq",
        title: "Product Designer",
        organization: "Avtive",
        about: "Builder",
        avatar_url: "https://example.com/a.png",
        social_links: [{ platform: "linkedin", username: "https://linkedin.com/in/amina" }],
        contact: { email: "amina@avtive.app", phone: "3001234567", country_code: "+92" },
        expertise: { skills: [{ id: "1", name: "Figma", featured: true }], services: [] },
      },
      error: null,
    });
    const foundResult = await lookupPublicCardBySlug("valid-slug-123");
    expect(foundResult.status).toBe("found");
    if (foundResult.status === "found") {
      expect(foundResult.card.usernameSlug).toBe("valid-slug-123");
      expect(foundResult.card.organization).toBe("Avtive");
    }
  });

  it("fixes empty-string p.organization fallback in the forward-only SQL migration and keeps /p/[slug] & QR gating strict", () => {
    const migrationSql = readSrc(
      "supabase/migrations/20261223161500_fix_get_public_card_empty_org_fallback.sql"
    );
    expect(migrationSql).toContain(
      "coalesce(nullif(trim(p.organization), ''), nullif(trim(cp.company_name), '')) is not null"
    );
    expect(migrationSql).not.toContain(
      "nullif(trim(coalesce(p.organization, cp.company_name, '')), '') is not null"
    );
    expect(migrationSql).toContain("jsonb_typeof(pe.skills) = 'array'");
    expect(migrationSql).toContain("jsonb_typeof(wc.social_links) = 'array'");

    const eligibilitySrc = readSrc("src/features/cards/share-eligibility.ts");
    expect(eligibilitySrc).toContain('"company_profiles"');
    expect(eligibilitySrc).toContain("companyRes.data?.company_name?.trim()");
    expect(eligibilitySrc).toContain('"private"');
    expect(eligibilitySrc).toContain('"incomplete"');

    const pageSrc = readSrc("src/app/(public)/p/[slug]/page.tsx");
    expect(pageSrc).toContain("lookupPublicCardBySlug(slug)");
    expect(pageSrc).toContain('lookup.status === "error"');
    expect(pageSrc).toContain("This Card Is Private");
    expect(pageSrc).toContain("Profile Not Yet Shared");

    const qrSrc = readSrc("src/features/sharing/components/QrCodeSection.tsx");
    expect(qrSrc).toContain("qr-locked-preview");
    expect(qrSrc).toContain("canShare && bundle.qrProfileUrl");

    const sharingQueriesSrc = readSrc("src/features/sharing/sharing.queries.ts");
    expect(sharingQueriesSrc).toContain("hasPersistedSlug");
    expect(sharingQueriesSrc).toContain("!profile.card.isPublic");
    expect(sharingQueriesSrc).toContain("lookupPublicCardBySlug(rawSlug)");
  });
});
