import { afterEach, describe, expect, it, vi } from "vitest";
import {
  generateVCardString,
  isTierAllowed,
  isVCardThemeAllowed,
} from "@/features/cards/cards.types";
import {
  normalizeSocialUrl,
  verifyImageMagicBytes,
} from "@/features/profile/profile.schemas";

const mockGetUser = vi.fn();
const mockUpdateUser = vi.fn();
const mockMaybeSingle = vi.fn();
const mockUpsert = vi.fn();
const mockDeleteIn = vi.fn();
const mockSelectEq = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
    },
    from: vi.fn((table: string) => ({
      select: vi.fn(() => ({
        eq: vi.fn(() =>
          table === "social_links"
            ? mockSelectEq()
            : { maybeSingle: mockMaybeSingle }
        ),
      })),
      upsert: mockUpsert,
      delete: vi.fn(() => ({
        eq: vi.fn(() => ({
          in: mockDeleteIn,
        })),
      })),
    })),
  })),
}));

import { saveGeneralSettingsAction } from "@/features/cards/cards.actions";
import {
  saveContactInfoAction,
  saveSocialLinksAction,
  saveUserInfoAction,
} from "@/features/profile/profile.actions";

describe("Stage 2 Cards, Subscription Locks, Profile Persistence & vCard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockGetUser.mockReset();
    mockUpdateUser.mockReset();
    mockMaybeSingle.mockReset();
    mockUpsert.mockReset();
    mockDeleteIn.mockReset();
    mockSelectEq.mockReset();
  });

  it("enforces Basic vs locked Standard/Premium/Platinum entitlements in pure helpers", () => {
    expect(isTierAllowed("basic", "basic")).toBe(true);
    expect(isTierAllowed("standard", "basic")).toBe(false);
    expect(isTierAllowed("premium", "basic")).toBe(false);
    expect(isTierAllowed("platinum", "basic")).toBe(false);

    expect(isVCardThemeAllowed("basic-classic", "basic")).toBe(true);
    expect(isVCardThemeAllowed("basic-teal", "basic")).toBe(true);
    expect(isVCardThemeAllowed("standard-skyline", "basic")).toBe(false);
    expect(isVCardThemeAllowed("premium-gold", "basic")).toBe(false);
    expect(isVCardThemeAllowed("standard-skyline", "standard")).toBe(true);
  });

  it("blocks server-side bypass attempts for locked subscription themes and card templates", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-basic-1" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: { tier: "basic" }, error: null });

    const lockedTierRes = await saveGeneralSettingsAction({
      language: "en-US",
      subscriptionTheme: "platinum",
      vcardTheme: "basic-classic",
    });
    expect(lockedTierRes.ok).toBe(false);
    expect(mockUpsert).not.toHaveBeenCalled();

    const lockedCardRes = await saveGeneralSettingsAction({
      language: "en-US",
      subscriptionTheme: "basic",
      vcardTheme: "standard-skyline",
    });
    expect(lockedCardRes.ok).toBe(false);
    expect(mockUpsert).not.toHaveBeenCalled();

    // Unlocked Basic theme succeeds
    mockUpsert.mockResolvedValue({ error: null });
    const okRes = await saveGeneralSettingsAction({
      language: "ur-PK",
      subscriptionTheme: "basic",
      vcardTheme: "basic-teal",
    });
    expect(okRes.ok).toBe(true);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });

  it("validates and persists User Info, Contact Info, and synced Social Links (including deletions)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockUpsert.mockResolvedValue({ error: null });
    mockUpdateUser.mockResolvedValue({ error: null });

    const userRes = await saveUserInfoAction({
      name: "Amina Tariq",
      title: "Product Designer",
      organization: "Crescent Studio",
      location: "Lahore, Pakistan",
      about: "Designing clear digital identity cards.",
      usernameSlug: "amina-tariq",
      isPublic: true,
      avatarUrl: "https://example.supabase.co/storage/v1/object/public/profile-media/user-1/avatar/a.png",
      coverUrl: null,
    });
    expect(userRes.ok).toBe(true);

    const contactRes = await saveContactInfoAction({
      email: "amina@crescent.io",
      countryCode: "+92",
      phone: "300 1234567",
      address: "Lahore, PK",
      website: "crescent.io",
      additionalEmails: [{ id: "e1", label: "Alt", value: "hello@crescent.io" }],
      additionalPhones: [],
    });
    expect(contactRes.ok).toBe(true);

    // Existing DB has facebook + linkedin; saving only linkedin must delete facebook
    mockSelectEq.mockResolvedValue({
      data: [{ platform: "facebook" }, { platform: "linkedin" }],
      error: null,
    });
    mockDeleteIn.mockResolvedValue({ error: null });

    const socialRes = await saveSocialLinksAction({
      links: [{ platform: "linkedin", username: "amina-tariq" }],
    });
    expect(socialRes.ok).toBe(true);
    expect(mockDeleteIn).toHaveBeenCalledWith("platform", ["facebook"]);
  });

  it("normalizes social handles safely and enforces strict image magic bytes", () => {
    expect(normalizeSocialUrl("linkedin", "amina-tariq")).toEqual({
      ok: true,
      url: "https://www.linkedin.com/in/amina-tariq",
    });
    expect(normalizeSocialUrl("twitter", "javascript:alert(1)").ok).toBe(false);

    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    expect(verifyImageMagicBytes(pngHeader)).toMatchObject({
      valid: true,
      mime: "image/png",
    });

    const svgSpoof = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
    expect(verifyImageMagicBytes(svgSpoof).valid).toBe(false);
  });

  it("generates standards-compliant vCard 3.0 output for Save Contact downloads", () => {
    const vcf = generateVCardString(
      {
        usernameSlug: "amina-tariq",
        isPublic: true,
        name: "Amina Tariq",
        title: "Product Designer",
        organization: "Crescent Studio",
        location: "Lahore",
        about: "Digital card creator",
        avatarUrl: null,
        coverUrl: null,
        vcardTheme: "basic-classic",
        contact: {
          email: "amina@crescent.io",
          countryCode: "+92",
          phone: "300 1234567",
          address: "Lahore, PK",
          website: "https://crescent.io",
          additionalEmails: [],
          additionalPhones: [],
        },
        socialLinks: [],
        expertise: { services: [], skills: [], portfolioLinks: [], coverLetter: "" },
      },
      "https://avtive.app/p/amina-tariq"
    );

    expect(vcf).toContain("BEGIN:VCARD");
    expect(vcf).toContain("FN:Amina Tariq");
    expect(vcf).toContain("TITLE:Product Designer");
    expect(vcf).toContain("ORG:Crescent Studio");
    expect(vcf).toContain("EMAIL;TYPE=INTERNET,WORK:amina@crescent.io");
    expect(vcf).toContain("TEL;TYPE=CELL,VOICE:+92 300 1234567");
    expect(vcf).toContain("END:VCARD");
  });
});
