import QRCode from "qrcode";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEmailSignatureHtml } from "@/features/sharing/canvas-exporters";
import { sharingConfigPatchSchema } from "@/features/sharing/sharing.schemas";
import { DEFAULT_SHARING_CONFIG } from "@/features/sharing/sharing.types";

const mockGetUser = vi.fn();
const mockMaybeSingle = vi.fn();
const mockInsert = vi.fn();
const mockUpdateEq = vi.fn();
const mockResolveWs = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/features/workspaces/workspaces.queries", () => ({
  resolveActiveWorkspaceContext: (...args: unknown[]) => mockResolveWs(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          is: vi.fn(() => ({ maybeSingle: mockMaybeSingle })),
          maybeSingle: mockMaybeSingle,
        })),
      })),
      insert: mockInsert,
      update: vi.fn(() => ({ eq: mockUpdateEq })),
    })),
  })),
}));

import { saveSharingConfigAction } from "@/features/sharing/sharing.actions";

describe("Stage 3 Sharing — QR, Event Badge, Virtual Background & Email Signature", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockGetUser.mockReset();
    mockMaybeSingle.mockReset();
    mockInsert.mockReset();
    mockUpdateEq.mockReset();
    mockResolveWs.mockReset();
  });

  it("validates hex colors, styles, and blocks unsafe URL schemes in sharing schemas", () => {
    expect(
      sharingConfigPatchSchema.safeParse({
        qrColor: "#335CFF",
        qrStyle: "rounded",
        badgeType: "name_tag",
        badgeCta: "Scan to connect",
      }).success
    ).toBe(true);

    expect(
      sharingConfigPatchSchema.safeParse({
        qrColor: "not-a-hex",
      }).success
    ).toBe(false);

    expect(
      sharingConfigPatchSchema.safeParse({
        sigLinkUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);
  });

  it("encodes valid Level-H QR matrix resolving to real /p/[slug]?src=qr URL", () => {
    const url = "https://avtive.app/p/zoya-hassan?src=qr";
    const qr = QRCode.create(url, { errorCorrectionLevel: "H" });
    expect(qr.modules.size).toBeGreaterThanOrEqual(29);
    expect(qr.segments.length).toBeGreaterThan(0);
  });

  it("persists workspace-scoped sharing_configs cleanly, blocks Viewers, and sanitizes missing-table errors", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-share-1" } },
      error: null,
    });
    mockResolveWs.mockResolvedValue({
      workspaceId: null,
      isPersonal: true,
      role: "owner",
      modulePermissions: {},
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    mockInsert.mockResolvedValue({ error: null });

    const okRes = await saveSharingConfigAction({
      qrColor: "#335CFF",
      qrStyle: "circle",
    });
    expect(okRes.ok).toBe(true);
    expect(mockInsert).toHaveBeenCalledTimes(1);

    mockMaybeSingle.mockResolvedValue({
      data: null,
      error: {
        code: "PGRST205",
        message: "Could not find table public.sharing_configs (PGRST205)",
      },
    });
    const missingRes = await saveSharingConfigAction({
      badgeType: "square",
      badgeCta: "Meet me",
    });
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.formError).not.toMatch(/PGRST205/i);
    }

    // Team Viewer is rejected before touching DB
    mockResolveWs.mockResolvedValue({
      workspaceId: "11111111-1111-4111-8111-111111111111",
      isPersonal: false,
      role: "viewer",
      modulePermissions: {},
    });
    const viewerRes = await saveSharingConfigAction({
      qrColor: "#111827",
    });
    expect(viewerRes.ok).toBe(false);
  });

  it("escapes user inputs cleanly in generated Gmail/Outlook HTML email signature", () => {
    const html = buildEmailSignatureHtml(
      {
        usernameSlug: "zoya-hassan",
        isPublic: true,
        name: 'Zoya <script>alert("xss")</script>',
        title: "Principal Designer",
        organization: "Avtive Studio",
        location: "Dubai, UAE",
        about: "",
        avatarUrl: null,
        coverUrl: null,
        vcardTheme: "basic-classic",
        contact: {
          email: "zoya@avtive.app",
          countryCode: "+971",
          phone: "50 123 4567",
          address: "",
          website: "https://avtive.app",
          additionalEmails: [],
          additionalPhones: [],
        },
        socialLinks: [{ platform: "linkedin", username: "https://linkedin.com/in/zoya" }],
        expertise: { services: [], skills: [], portfolioLinks: [], coverLetter: "" },
      },
      {
        ...DEFAULT_SHARING_CONFIG,
        sigFields: {
          ...DEFAULT_SHARING_CONFIG.sigFields,
          website: true,
          socialMedia: true,
        },
        sigDisclaimer: "Confidential & private.",
      },
      "https://avtive.app/p/zoya-hassan"
    );

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("https://avtive.app/p/zoya-hassan");
    expect(html).toContain("Confidential &amp; private.");
  });
});
