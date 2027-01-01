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
import {
  buildHybridPdf,
  buildScannedSingleImagePdf,
} from "../helpers/pdf-fixtures";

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
        location?: string;
      };
      missingFields?: string[];
    };

    expect(data.ok).toBe(true);
    expect(data.storage.uploaded).toBe(true);
    expect(data.storage.bucket).toBe("resumes");
    expect("publicUrl" in data.storage).toBe(false);
    expect(data.parsed.fullName).toBe("Alice Mercer");
    expect(data.parsed.jobTitle).toBe("Product Director");
    expect(data.parsed.organization).toBe("Horizon Tech");
    expect(data.parsed.email).toBe("alice@horizontech.io");
    expect(data.missingFields).toContain("Location");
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
          A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
          D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
          E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
          G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
          I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
          K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
          L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
          M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
          N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
          O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
          R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
          S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
          T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
          U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
          Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
          ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
          ",": ["00000", "00000", "00000", "00000", "00000", "00100", "01000"],
          " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
        };
        const lines = [
          "NAME: SARA ALI",
          "ROLE: SENIOR DESIGNER",
          "SKILLS: DESIGN, STUDIO, STRATEGY",
        ];
        const scale = 5;
        const maxLen = Math.max(...lines.map((l) => l.length));
        const width = maxLen * 7 * scale + 80;
        const height = lines.length * 11 * scale + 80;
        const rgb = Buffer.alloc(width * height * 3, 255);
        if (!blank) {
          lines.forEach((line, lineIdx) => {
            const baseY = 40 + lineIdx * 11 * scale;
            for (let i = 0; i < line.length; i += 1) {
              const g = glyphs[line[i]] ?? glyphs[" "];
              const bx = 40 + i * 7 * scale;
              for (let gy = 0; gy < 7; gy += 1) {
                for (let gx = 0; gx < 5; gx += 1) {
                  if (g[gy][gx] === "1") {
                    for (let sy = 0; sy < scale; sy += 1) {
                      for (let sx = 0; sx < scale; sx += 1) {
                        const idx = ((baseY + gy * scale + sy) * width + bx + gx * scale + sx) * 3;
                        rgb[idx] = 0;
                        rgb[idx + 1] = 0;
                        rgb[idx + 2] = 0;
                      }
                    }
                  }
                }
              }
            }
          });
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

      const scanFile = new File(
        [new Uint8Array(buildScannedSingleImagePdf())],
        "scan.pdf",
        {
          type: "application/pdf",
        }
      );
      const okRes = await POST(uploadRequestWithFile(scanFile));
      expect(okRes.status).toBe(200);
      const okJson = (await okRes.json()) as {
        ok: boolean;
        extractionMethod?: string;
        parsed: {
          fullName: string;
          email: string;
          location?: string;
          jobTitle: string;
          organization: string;
        };
        missingFields: string[];
        warnings: string[];
      };
      expect(okJson.ok).toBe(true);
      expect(okJson.extractionMethod).toBe("ocr");
      expect(okJson.warnings.some((w) => w.includes("OCR"))).toBe(true);
      expect(okJson.parsed.fullName).toBe("Sarah Ahmed");
      expect(okJson.parsed.email).toBe("sarah.ahmed@gmail.com");
      expect(okJson.parsed.location).toBe("Islamabad, Pakistan");
      expect(okJson.parsed.jobTitle).toBe("Senior UI/UX Designer");
      expect(okJson.parsed.organization).toBe("ABC Technologies");
      expect(okJson.missingFields).toContain("Phone");

      const hybridFile = new File(
        [new Uint8Array(buildHybridPdf())],
        "hybrid-resume.pdf",
        {
          type: "application/pdf",
        }
      );
      const hybridRes = await POST(uploadRequestWithFile(hybridFile));
      expect(hybridRes.status).toBe(200);
      const hybridJson = (await hybridRes.json()) as {
        ok: boolean;
        extractionMethod?: string;
        parsed: {
          fullName: string;
          email: string;
          location?: string;
          jobTitle: string;
          organization: string;
        };
      };
      expect(hybridJson.ok).toBe(true);
      expect(hybridJson.extractionMethod).toBe("ocr");
      expect(hybridJson.parsed.fullName).toBe("Sarah Ahmed");
      expect(hybridJson.parsed.email).toBe("sarah.ahmed@gmail.com");
      expect(hybridJson.parsed.location).toBe("Islamabad, Pakistan");
      expect(hybridJson.parsed.jobTitle).toBe("Senior UI/UX Designer");
      expect(hybridJson.parsed.organization).toBe("ABC Technologies");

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

  it("rejects non-resume documents (invoices, reports, assignments, random TXT, corrupted/empty files) with 422 and never uploads them to storage", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_123");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } },
      error: null,
    });

    const buildTextPdf = (lines: string[]): Uint8Array<ArrayBuffer> => {
      const textOps = lines
        .map(
          (l, idx) =>
            `BT /F1 12 Tf 72 ${720 - idx * 18} Td (${l.replace(/[()\\]/g, " ")}) Tj ET`
        )
        .join("\n");
      const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        `4 0 obj\n<< /Length ${Buffer.byteLength(textOps)} >>\nstream\n${textOps}\nendstream\nendobj\n`,
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
      ];
      let body = "%PDF-1.4\n";
      const offs = [0];
      for (const obj of objects) {
        offs.push(Buffer.byteLength(body));
        body += obj;
      }
      const xrefOffset = Buffer.byteLength(body);
      let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
      for (let i = 1; i <= objects.length; i += 1) {
        xref += `${String(offs[i]).padStart(10, "0")} 00000 n \n`;
      }
      return Uint8Array.from(
        Buffer.from(
          `${body}${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
          "latin1"
        )
      );
    };

    const invoicePdf = new File(
      [
        buildTextPdf([
          "INVOICE #INV-9021",
          "Bill To: Northwind Trading",
          "Subtotal: 500.00 USD",
          "Total Due: 550.00 USD",
          "Payment Terms: Net 15",
          "billing@northwind.example",
        ]),
      ],
      "my_cv_resume.pdf",
      { type: "application/pdf" }
    );
    const invoiceRes = await POST(uploadRequestWithFile(invoicePdf));
    expect(invoiceRes.status).toBe(422);
    const invoiceJson = (await invoiceRes.json()) as { code?: string; error?: string };
    expect(invoiceJson.code).toBe("NOT_A_RESUME");
    expect(invoiceJson.error).toBe(
      "This document doesn't appear to be a resume or CV. Please upload your professional resume."
    );

    const reportPdf = new File(
      [
        buildTextPdf([
          "Q4 2026 Financial Report",
          "Table of Contents",
          "Executive Summary",
          "Quarterly report analyzing revenue growth and fiscal year targets.",
        ]),
      ],
      "report.pdf",
      { type: "application/pdf" }
    );
    const reportRes = await POST(uploadRequestWithFile(reportPdf));
    expect(reportRes.status).toBe(422);
    expect(((await reportRes.json()) as { code?: string }).code).toBe("NOT_A_RESUME");

    const assignmentPdf = new File(
      [
        buildTextPdf([
          "Assignment 2: Operating Systems",
          "Course Code: CS-302",
          "Student ID: 992011",
          "Instructor: Prof. Alan Grant",
          "Due Date: Dec 10",
          "Question 1: Explain deadlock avoidance.",
        ]),
      ],
      "assignment.pdf",
      { type: "application/pdf" }
    );
    const assignmentRes = await POST(uploadRequestWithFile(assignmentPdf));
    expect(assignmentRes.status).toBe(422);
    expect(((await assignmentRes.json()) as { code?: string }).code).toBe("NOT_A_RESUME");

    const randomTxt = new File(
      ["Weekend shopping notes: pick up coffee, oat milk, and paper towels from the store."],
      "notes.txt",
      { type: "text/plain" }
    );
    const randomRes = await POST(uploadRequestWithFile(randomTxt));
    expect(randomRes.status).toBe(422);
    expect(((await randomRes.json()) as { code?: string }).code).toBe("NOT_A_RESUME");

    const corruptedPdf = new File(
      [Buffer.from("%PDF-1.4\n%%%CORRUPT_BINARY_PAYLOAD%%%", "latin1")],
      "corrupted.pdf",
      { type: "application/pdf" }
    );
    const corruptRes = await POST(uploadRequestWithFile(corruptedPdf));
    expect(corruptRes.status).toBe(422);
    expect(((await corruptRes.json()) as { code?: string }).code).toBe("UNREADABLE_FILE");

    const emptyFile = new File([], "empty.pdf", { type: "application/pdf" });
    const emptyRes = await POST(uploadRequestWithFile(emptyFile));
    expect(emptyRes.status).toBe(400);

    // Multi-file upload rejected atomically with HTTP 400
    const multiForm = new FormData();
    multiForm.append(
      "file",
      new File(["Jane Doe\nEngineer"], "one.txt", { type: "text/plain" })
    );
    multiForm.append(
      "file",
      new File(["John Doe\nDesigner"], "two.txt", { type: "text/plain" })
    );
    const multiRes = await POST(
      new NextRequest("http://localhost:3000/api/onboarding/resume", {
        method: "POST",
        body: multiForm,
      })
    );
    expect(multiRes.status).toBe(400);

    // Disguised PPTX/ZIP renamed as .docx rejected (lacks word/document.xml)
    const fakeDocxZip = new File(
      [Buffer.from("PK\x03\x04ppt/presentation.xml", "latin1")],
      "slides.docx",
      {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }
    );
    const fakeDocxRes = await POST(uploadRequestWithFile(fakeDocxZip));
    expect(fakeDocxRes.status).toBe(400);

    // Spoofed executable binary renamed as .txt rejected
    const fakeTxtExe = new File(
      [Buffer.from("MZ\x90\x00\x03\x00\x00\x00PE\x00\x00", "latin1")],
      "malware.txt",
      { type: "text/plain" }
    );
    const fakeTxtRes = await POST(uploadRequestWithFile(fakeTxtExe));
    expect(fakeTxtRes.status).toBe(400);

    // Oversized (>10MB) upload rejected
    const hugeFile = new File(
      [new Uint8Array(10 * 1024 * 1024 + 64)],
      "huge.txt",
      { type: "text/plain" }
    );
    const hugeRes = await POST(uploadRequestWithFile(hugeFile));
    expect(hugeRes.status).toBe(400);

    expect(mockStorageUpload).not.toHaveBeenCalled();
  });
});
