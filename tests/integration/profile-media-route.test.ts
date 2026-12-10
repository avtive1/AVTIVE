import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockUpload = vi.fn();
const mockGetPublicUrl = vi.fn();
const mockRemove = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    storage: {
      from: vi.fn(() => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
        remove: mockRemove,
      })),
    },
  })),
}));

import { DELETE, POST } from "@/app/api/profile/media/route";

describe("/api/profile/media", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockGetUser.mockReset();
    mockUpload.mockReset();
    mockGetPublicUrl.mockReset();
    mockRemove.mockReset();
  });

  it("rejects unauthenticated image uploads with 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const formData = new FormData();
    formData.append("kind", "avatar");
    formData.append("file", new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }));
    const res = await POST(
      new NextRequest("http://localhost:3000/api/profile/media", {
        method: "POST",
        body: formData,
      })
    );
    expect(res.status).toBe(401);
  });

  it("rejects spoofed SVG payloads and stores valid PNGs strictly under auth.uid() folder", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-uuid-a" } },
      error: null,
    });

    const badForm = new FormData();
    badForm.append("kind", "avatar");
    badForm.append(
      "file",
      new File(["<svg><script>alert(1)</script></svg>"], "evil.png", {
        type: "image/png",
      })
    );
    const badRes = await POST(
      new NextRequest("http://localhost:3000/api/profile/media", {
        method: "POST",
        body: badForm,
      })
    );
    expect(badRes.status).toBe(400);

    mockUpload.mockResolvedValue({ error: null });
    mockGetPublicUrl.mockReturnValue({
      data: {
        publicUrl:
          "https://example.supabase.co/storage/v1/object/public/profile-media/user-uuid-a/avatar/123-pic.png",
      },
    });

    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const okForm = new FormData();
    okForm.append("kind", "avatar");
    okForm.append("file", new File([pngBytes], "My Pic!.png", { type: "image/png" }));

    const okRes = await POST(
      new NextRequest("http://localhost:3000/api/profile/media", {
        method: "POST",
        body: okForm,
      })
    );
    expect(okRes.status).toBe(200);
    const uploadedPath = mockUpload.mock.calls[0]?.[0] as string;
    expect(uploadedPath).toMatch(/^user-uuid-a\/avatar\/\d+-my-pic\.png$/);
  });

  it("blocks cross-user storage deletion with 403", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-uuid-a" } },
      error: null,
    });

    const res = await DELETE(
      new NextRequest("http://localhost:3000/api/profile/media", {
        method: "DELETE",
        body: JSON.stringify({ path: "user-uuid-b/avatar/victim.png" }),
        headers: { "Content-Type": "application/json" },
      })
    );
    expect(res.status).toBe(403);
    expect(mockRemove).not.toHaveBeenCalled();
  });
});
