import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockStorageUpload = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    storage: {
      from: vi.fn(() => ({
        upload: mockStorageUpload,
      })),
    },
  })),
}));

import { POST } from "@/app/api/onboarding/resume/route";

function uploadRequestWithFile(file: File | null) {
  const formData = new FormData();
  if (file) {
    formData.append("file", file);
  }
  return new NextRequest("http://localhost:3000/api/onboarding/resume", {
    method: "POST",
    body: formData,
  });
}

describe("POST /api/onboarding/resume", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockGetUser.mockReset();
    mockStorageUpload.mockReset();
  });

  it("returns 401 when user session is missing or expired", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const file = new File(["Jane Doe\nEngineer"], "resume.txt", {
      type: "text/plain",
    });
    const res = await POST(uploadRequestWithFile(file));
    expect(res.status).toBe(401);
  });

  it("rejects MP4 media uploads cleanly with 400", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-uuid-1" } },
      error: null,
    });

    const mp4 = new File([new Uint8Array([0, 0, 0, 24])], "intro.mp4", {
      type: "video/mp4",
    });
    const res = await POST(uploadRequestWithFile(mp4));
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error?: string };
    expect(json.error).toContain("MP4");
  });

  it("rejects spoofed PDF files failing magic byte verification", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-uuid-1" } },
      error: null,
    });

    const fakePdf = new File(["not a real pdf binary"], "evil.pdf", {
      type: "application/pdf",
    });
    const res = await POST(uploadRequestWithFile(fakePdf));
    expect(res.status).toBe(400);
  });

  it("stores valid resumes privately under auth user UUID and returns conservative parsed fields", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } },
      error: null,
    });
    mockStorageUpload.mockResolvedValue({
      data: {
        path: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/123-alice-resume.txt",
      },
      error: null,
    });

    const txtResume = new File(
      [
        "Alice Mercer\nProduct Director at Horizon Tech\nalice@horizontech.io\n+1 415 555 0199\nSkills\nProduct Strategy, Design Systems\nhttps://www.linkedin.com/in/alicemercer",
      ],
      "../../Alice Resume!.txt",
      { type: "text/plain" }
    );

    const res = await POST(uploadRequestWithFile(txtResume));
    expect(res.status).toBe(200);

    expect(mockStorageUpload).toHaveBeenCalledTimes(1);
    const uploadedPath = mockStorageUpload.mock.calls[0]?.[0] as string;
    expect(uploadedPath).toMatch(
      /^aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\/\d+-alice-resume\.txt$/
    );

    const data = (await res.json()) as {
      ok: boolean;
      storage: { uploaded: boolean; bucket: string; path: string };
      parsed: {
        fullName: string;
        jobTitle: string;
        organization: string;
        email: string;
      };
    };

    expect(data.ok).toBe(true);
    expect(data.storage.uploaded).toBe(true);
    expect(data.storage.bucket).toBe("resumes");
    expect("publicUrl" in data.storage).toBe(false);
    expect(data.parsed.fullName).toBe("Alice Mercer");
    expect(data.parsed.jobTitle).toBe("Product Director");
    expect(data.parsed.organization).toBe("Horizon Tech");
    expect(data.parsed.email).toBe("alice@horizontech.io");
  });
});
