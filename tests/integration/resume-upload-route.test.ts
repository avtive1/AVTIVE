import zlib from "node:zlib";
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

  it(
    "falls back to OCR for scanned image PDFs and returns 422 on illegible/blank image scans",
    { timeout: 25_000 },
    async () => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
      mockGetUser.mockResolvedValue({
        data: { user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } },
        error: null,
      });
      mockStorageUpload.mockResolvedValue({
        data: { path: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/123-scan.pdf" },
        error: null,
      });

      const buildScanPdf = (blank: boolean): Buffer => {
        const glyphs: Record<string, string[]> = {
          D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
          E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
          G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
          I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
          K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
          L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
          N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
          O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
          R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
          S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
          T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
          U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
          ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
          ",": ["00000", "00000", "00000", "00000", "00000", "00100", "01000"],
          " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
        };
        const lines = ["SKILLS: DESIGN, STUDIO, STRATEGY, DESIGN"];
        const scale = 5;
        const width = lines[0].length * 7 * scale + 80;
        const height = 140;
        const rgb = Buffer.alloc(width * height * 3, 255);
        if (!blank) {
          for (let i = 0; i < lines[0].length; i += 1) {
            const g = glyphs[lines[0][i]] ?? glyphs[" "];
            const bx = 40 + i * 7 * scale;
            for (let gy = 0; gy < 7; gy += 1) {
              for (let gx = 0; gx < 5; gx += 1) {
                if (g[gy][gx] === "1") {
                  for (let sy = 0; sy < scale; sy += 1) {
                    for (let sx = 0; sx < scale; sx += 1) {
                      const idx = ((40 + gy * scale + sy) * width + bx + gx * scale + sx) * 3;
                      rgb[idx] = 0;
                      rgb[idx + 1] = 0;
                      rgb[idx + 2] = 0;
                    }
                  }
                }
              }
            }
          }
        }
        const zipRgb = zlib.deflateSync(rgb);
        const cs = `q\n${width} 0 0 ${height} 20 100 cm\n/Im1 Do\nQ`;
        const h = Buffer.from("%PDF-1.4\n", "latin1");
        const objs = [
          Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "latin1"),
          Buffer.from("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n", "latin1"),
          Buffer.from(
            `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width + 40} 300] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>\nendobj\n`,
            "latin1"
          ),
          Buffer.from(`4 0 obj\n<< /Length ${Buffer.byteLength(cs)} >>\nstream\n${cs}\nendstream\nendobj\n`, "latin1"),
          Buffer.concat([
            Buffer.from(
              `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${zipRgb.length} >>\nstream\n`,
              "latin1"
            ),
            zipRgb,
            Buffer.from("\nendstream\nendobj\n", "latin1"),
          ]),
        ];
        const parts = [h];
        const offs = [0];
        let pos = h.length;
        for (const o of objs) {
          offs.push(pos);
          parts.push(o);
          pos += o.length;
        }
        let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
        for (let i = 1; i <= objs.length; i += 1) {
          xref += `${String(offs[i]).padStart(10, "0")} 00000 n \n`;
        }
        parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`, "latin1"));
        return Buffer.concat(parts);
      };

      const scanFile = new File([new Uint8Array(buildScanPdf(false))], "scan.pdf", {
        type: "application/pdf",
      });
      const okRes = await POST(uploadRequestWithFile(scanFile));
      expect(okRes.status).toBe(200);
      const okJson = (await okRes.json()) as {
        ok: boolean;
        extractionMethod?: string;
        warnings: string[];
      };
      expect(okJson.ok).toBe(true);
      expect(okJson.extractionMethod).toBe("ocr");
      expect(okJson.warnings.some((w) => w.includes("OCR"))).toBe(true);

      const blankScanFile = new File([new Uint8Array(buildScanPdf(true))], "blank-scan.pdf", {
        type: "application/pdf",
      });
      const failRes = await POST(uploadRequestWithFile(blankScanFile));
      expect(failRes.status).toBe(422);
      const failJson = (await failRes.json()) as { ok: boolean; code?: string };
      expect(failJson.ok).toBe(false);
      expect(failJson.code).toBe("OCR_FAILED");
    }
  );
});
