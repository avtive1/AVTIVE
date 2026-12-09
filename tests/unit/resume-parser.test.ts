import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  extractTextFromResumeBuffer,
  parseResumeText,
  ResumeParseError,
} from "@/features/onboarding/resume-parser";

function buildMinimalTextPdf(textLine: string): Buffer {
  const safeText = textLine.replace(/[()\\]/g, " ");
  const contentStream = `BT\n/F1 12 Tf\n72 720 Td\n(${safeText}) Tj\nET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream)} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, "latin1");
}

async function buildMinimalDocxBuffer(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  const bodyXml = paragraphs
    .map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`)
    .join("");
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

describe("Local resume parser & binary extractors", () => {
  it("extracts text from a real generated PDF buffer via unpdf", async () => {
    const pdfBuf = buildMinimalTextPdf(
      "Amina Tariq - Senior Product Designer at Crescent Studio - amina@crescent.io"
    );
    const extracted = await extractTextFromResumeBuffer(pdfBuf, "PDF");
    expect(extracted).toContain("Amina Tariq");
    const parsed = parseResumeText(extracted);
    expect(parsed.parsed.email).toBe("amina@crescent.io");
  });

  it("extracts and parses real DOCX buffers via mammoth", async () => {
    const docxBuf = await buildMinimalDocxBuffer([
      "Omar Farooq",
      "Principal Software Engineer at Avtive Labs",
      "omar.farooq@avtive.app | +92 300 1234567",
      "https://www.linkedin.com/in/omar-farooq",
      "https://github.com/omarfarooq",
      "Website: https://omarfarooq.dev",
      "Summary",
      "Building reliable distributed web applications and developer tools.",
      "Skills",
      "TypeScript, Next.js, PostgreSQL, Supabase RLS",
      "Services",
      "Architecture Review, Full-Stack Delivery",
    ]);

    const rawText = await extractTextFromResumeBuffer(docxBuf, "DOCX");
    const { parsed, extractedFieldCount } = parseResumeText(rawText);

    expect(extractedFieldCount).toBeGreaterThanOrEqual(7);
    expect(parsed.fullName).toBe("Omar Farooq");
    expect(parsed.jobTitle).toBe("Principal Software Engineer");
    expect(parsed.organization).toBe("Avtive Labs");
    expect(parsed.email).toBe("omar.farooq@avtive.app");
    expect(parsed.countryCode).toBe("+92");
    expect(parsed.phone).toBe("300 1234567");
    expect(parsed.websiteUrl).toBe("https://omarfarooq.dev");
    expect(parsed.about).toContain("Building reliable distributed web applications");
    expect(parsed.skills.map((s) => s.name)).toEqual([
      "TypeScript",
      "Next.js",
      "PostgreSQL",
      "Supabase RLS",
    ]);
    expect(parsed.services).toEqual([
      "Architecture Review",
      "Full-Stack Delivery",
    ]);
    expect(parsed.socialLinks).toEqual([
      { platform: "linkedin", username: "https://www.linkedin.com/in/omar-farooq" },
      { platform: "github", username: "https://github.com/omarfarooq" },
    ]);
  });

  it("rejects empty, scanned, and unreadable PDF buffers clearly", async () => {
    const scannedPdf = buildMinimalTextPdf("   ");
    await expect(
      extractTextFromResumeBuffer(scannedPdf, "PDF")
    ).rejects.toMatchObject({
      name: "ResumeParseError",
      code: "SCANNED_PDF",
    });

    await expect(
      extractTextFromResumeBuffer(Buffer.from(""), "TXT")
    ).rejects.toBeInstanceOf(ResumeParseError);
  });

  it("never hallucinates missing fields from sparse resume text", () => {
    const { parsed, warnings } = parseResumeText("Unstructured brief memo without profile data.");
    expect(parsed.fullName).toBe("");
    expect(parsed.email).toBe("");
    expect(parsed.phone).toBe("");
    expect(parsed.jobTitle).toBe("");
    expect(parsed.organization).toBe("");
    expect(parsed.skills).toEqual([]);
    expect(warnings.length).toBeGreaterThan(0);
  });
});
