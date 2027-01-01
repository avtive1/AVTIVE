import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearPendingResumeDraft,
  loadPendingResumeDraft,
  savePendingResumeDraft,
} from "@/features/onboarding/resume-draft";
import type { PendingResumeDraft } from "@/features/onboarding/onboarding.types";

const mockGetUser = vi.fn();
const mockUpdateUser = vi.fn();
type MockUpsertFn = (
  values: unknown,
  options?: unknown
) => Promise<{ error: { message?: string } | null }>;
type MockFromFn = (table: string) => { upsert: typeof mockUpsert };
const mockUpsert = vi.fn<MockUpsertFn>(() => Promise.resolve({ error: null }));
const mockFrom = vi.fn<MockFromFn>(() => ({
  upsert: mockUpsert,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
    },
    from: mockFrom,
  })),
}));

import { saveReviewedOnboardingDetails } from "@/features/onboarding/onboarding.actions";

describe("Onboarding reviewed details save & draft isolation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockGetUser.mockReset();
    mockUpdateUser.mockReset();
    mockUpsert.mockReset();
    mockFrom.mockClear();
  });

  it("persists reviewed fields to verified tables with exact upsert conflict keys", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");

    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "user-a-uuid",
          email: "alice@example.com",
          user_metadata: { full_name: "Alice Old" },
        },
      },
      error: null,
    });
    mockUpsert.mockResolvedValue({ error: null });
    mockUpdateUser.mockResolvedValue({ error: null });

    const result = await saveReviewedOnboardingDetails({
      title: "Staff Designer",
      organization: "Avtive Studio",
      fullName: "Alice Edited",
      email: "alice@avtive.app",
      countryCode: "+1",
      phone: "415 555 0199",
      location: "Islamabad, Pakistan",
      about: "Designing intuitive digital identity tools.",
      websiteUrl: "https://avtive.app",
      skills: [{ id: "s1", name: "Design Systems", featured: true }],
      services: ["Brand Architecture"],
      socialLinks: [{ platform: "linkedin", username: "https://linkedin.com/in/alice" }],
      portfolioLinks: [{ id: "p1", platform: "dribbble.com", username: "https://dribbble.com/alice" }],
    });

    expect(result).toEqual({
      ok: true,
      redirectTo: "/dashboard",
    });

    const tablesCalled = Array.from(
      new Set(mockFrom.mock.calls.map((call) => call[0]))
    );
    expect(tablesCalled).toContain("profiles");
    expect(tablesCalled).toContain("company_profiles");
    expect(tablesCalled).toContain("contact_information");
    expect(tablesCalled).toContain("profile_expertise_skills");
    expect(tablesCalled).toContain("social_links");

    expect(mockUpsert.mock.calls[0]?.[0]).toMatchObject({
      name: "Alice Edited",
      title: "Staff Designer",
      organization: "Avtive Studio",
      city: "Islamabad",
      country: "Pakistan",
      location: "Islamabad, Pakistan",
    });
    expect(mockUpsert.mock.calls[0]?.[1]).toEqual({ onConflict: "id" });
    expect(mockUpsert.mock.calls[1]?.[1]).toEqual({ onConflict: "user_id" });
    expect(mockUpsert.mock.calls[2]?.[1]).toEqual({ onConflict: "user_id" });
    expect(mockUpsert.mock.calls[3]?.[1]).toEqual({ onConflict: "user_id" });
    expect(mockUpsert.mock.calls[4]?.[1]).toEqual({ onConflict: "user_id,platform" });
    expect(mockUpdateUser).toHaveBeenCalledWith({
      data: {
        full_name: "Alice Edited",
        title: "Staff Designer",
        organization: "Avtive Studio",
        onboarding_completed: true,
      },
    });
  });

  it("returns a sanitized error without faking persistence when database tables are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-a-uuid", email: "alice@example.com", user_metadata: {} } },
      error: null,
    });
    mockUpsert.mockResolvedValue({
      error: { message: "Could not find the table 'public.profiles' in the schema cache (PGRST205)" },
    });

    const result = await saveReviewedOnboardingDetails({
      title: "Product Manager",
      organization: "Avtive",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toMatch(/couldn't save your profile/i);
      expect(result.formError).not.toMatch(/PGRST205|schema cache|\.sql/i);
    }
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it("scopes pending resume drafts strictly per userId in browser sessionStorage", () => {
    const store = new Map<string, string>();
    const fakeWindow = {
      sessionStorage: {
        get length() {
          return store.size;
        },
        key: (index: number) => Array.from(store.keys())[index] ?? null,
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("Event", class {});

    try {
      const draft: PendingResumeDraft = {
        userId: "user-a",
        fileName: "resume.pdf",
        fileType: "PDF",
        extractionMethod: "ocr",
        storagePath: "user-a/resume.pdf",
        warnings: [],
        parsed: {
          fullName: "User A",
          email: "a@example.com",
          countryCode: "",
          phone: "",
          jobTitle: "Designer",
          organization: "Studio A",
          about: "",
          websiteUrl: "",
          skills: [],
          services: [],
          socialLinks: [],
          portfolioLinks: [],
        },
        createdAt: "2026-12-10T00:00:00.000Z",
      };

      savePendingResumeDraft(draft);
      expect(loadPendingResumeDraft("user-a")?.parsed.organization).toBe("Studio A");
      expect(loadPendingResumeDraft("user-b")).toBeNull();

      clearPendingResumeDraft();
      expect(loadPendingResumeDraft("user-a")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
