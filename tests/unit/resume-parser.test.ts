import zlib from "node:zlib";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  assessResumeDocument,
  extractResumeContentFromBuffer,
  extractTextFromResumeBuffer,
  NOT_A_RESUME_ERROR_MESSAGE,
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

function buildMultiPageTextPdf(pageCount: number): Buffer {
  const kidsRefs = Array.from({ length: pageCount }, (_, idx) => `${idx + 4} 0 R`).join(" ");
  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    `2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj\n`,
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  const firstContentObj = 4 + pageCount;
  for (let i = 0; i < pageCount; i += 1) {
    objects.push(
      `${4 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${firstContentObj + i} 0 R /Resources << /Font << /F1 3 0 R >> >> >>\nendobj\n`
    );
  }
  for (let i = 0; i < pageCount; i += 1) {
    const line = `Page ${i + 1} - Amina Tariq - Senior Product Designer`;
    const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${line}) Tj\nET`;
    objects.push(
      `${firstContentObj + i} 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body));
    body += obj;
  }
  const xrefOffset = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, "latin1");
}

function buildPdfWithAnnotationLinks(textLine: string, linkUrl: string): Buffer {
  const safeText = textLine.replace(/[()\\]/g, " ");
  const contentStream = `BT\n/F1 12 Tf\n72 720 Td\n(${safeText}) Tj\nET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Annots [6 0 R] /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream)} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `6 0 obj\n<< /Type /Annot /Subtype /Link /Rect [72 710 200 735] /A << /S /URI /URI (${linkUrl}) >> >>\nendobj\n`,
  ];

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body));
    body += obj;
  }
  const xrefOffset = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, "latin1");
}

function buildEncryptedPdfStub(): Buffer {
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n",
    "3 0 obj\n<< /Filter /Standard /V 1 /R 2 /O (0123456789abcdef0123456789abcdef) /U (0123456789abcdef0123456789abcdef) /P -4 >>\nendobj\n",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body));
    body += obj;
  }
  const xrefOffset = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Encrypt 3 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, "latin1");
}

const BITMAP_FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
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

function buildScannedImagePdf(lines: string[], blankOnly = false): Buffer {
  const scale = 5;
  const maxCols = Math.max(12, ...lines.map((l) => l.length));
  const width = maxCols * 7 * scale + 80;
  const height = Math.max(2, lines.length) * 11 * scale + 80;
  const rgb = Buffer.alloc(width * height * 3, 255);

  if (!blankOnly) {
    lines.forEach((line, lineIdx) => {
      const baseY = 40 + lineIdx * 11 * scale;
      const upper = line.toUpperCase();
      for (let i = 0; i < upper.length; i += 1) {
        const glyph = BITMAP_FONT[upper[i]] ?? BITMAP_FONT[" "];
        const baseX = 40 + i * 7 * scale;
        for (let gy = 0; gy < 7; gy += 1) {
          for (let gx = 0; gx < 5; gx += 1) {
            if (glyph[gy][gx] === "1") {
              for (let sy = 0; sy < scale; sy += 1) {
                for (let sx = 0; sx < scale; sx += 1) {
                  const x = baseX + gx * scale + sx;
                  const y = baseY + gy * scale + sy;
                  const idx = (y * width + x) * 3;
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

  const compressedRgb = zlib.deflateSync(rgb);
  const contentStream = `q\n${width} 0 0 ${height} 20 100 cm\n/Im1 Do\nQ`;
  const header = Buffer.from("%PDF-1.4\n", "latin1");
  const objs = [
    Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "latin1"),
    Buffer.from("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n", "latin1"),
    Buffer.from(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width + 40} ${height + 150}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>\nendobj\n`,
      "latin1"
    ),
    Buffer.from(
      `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream)} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
      "latin1"
    ),
    Buffer.concat([
      Buffer.from(
        `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${compressedRgb.length} >>\nstream\n`,
        "latin1"
      ),
      compressedRgb,
      Buffer.from("\nendstream\nendobj\n", "latin1"),
    ]),
  ];

  const chunks = [header];
  const offsets: number[] = [0];
  let offset = header.length;
  for (const obj of objs) {
    offsets.push(offset);
    chunks.push(obj);
    offset += obj.length;
  }
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref + trailer, "latin1"));
  return Buffer.concat(chunks);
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

  it(
    "falls back to local tesseract OCR on image-based scanned PDFs and rejects blank raster scans cleanly",
    { timeout: 25_000 },
    async () => {
      const scannedWithImages = buildScannedImagePdf([
        "SUMMARY",
        "SKILLS: DESIGN, STUDIO, STRATEGY",
      ]);
      const ocrExtraction = await extractResumeContentFromBuffer(
        scannedWithImages,
        "PDF"
      );
      expect(ocrExtraction.method).toBe("ocr");
      expect(ocrExtraction.pagesProcessed).toBe(1);
      expect(ocrExtraction.warnings.some((w) => w.includes("OCR"))).toBe(true);
      expect(ocrExtraction.text.toUpperCase()).toContain("DESIGN");

      const blankRasterPdf = buildScannedImagePdf(["EMPTY"], true);
      await expect(
        extractResumeContentFromBuffer(blankRasterPdf, "PDF")
      ).rejects.toMatchObject({
        name: "ResumeParseError",
        code: "OCR_FAILED",
      });
    }
  );

  it("caps multi-page PDFs cleanly, extracts PDF annotation links, and rejects encrypted PDFs", async () => {
    const multiPagePdf = buildMultiPageTextPdf(17);
    const multiResult = await extractResumeContentFromBuffer(multiPagePdf, "PDF");
    expect(multiResult.totalPages).toBe(17);
    expect(multiResult.pagesProcessed).toBe(15);
    expect(multiResult.warnings[0]).toContain("first 15 pages");

    const annotatedPdf = buildPdfWithAnnotationLinks(
      "Sara Ali - Staff Designer at Orbit Labs",
      "https://www.linkedin.com/in/sara-ali-annotated"
    );
    const linkResult = await extractResumeContentFromBuffer(annotatedPdf, "PDF");
    expect(linkResult.links).toContain(
      "https://www.linkedin.com/in/sara-ali-annotated"
    );
    const parsedAnnotated = parseResumeText(linkResult.text, {
      annotationLinks: linkResult.links,
    });
    expect(parsedAnnotated.parsed.socialLinks).toContainEqual({
      platform: "linkedin",
      username: "https://www.linkedin.com/in/sara-ali-annotated",
    });

    const encryptedPdf = buildEncryptedPdfStub();
    await expect(
      extractResumeContentFromBuffer(encryptedPdf, "PDF")
    ).rejects.toMatchObject({
      name: "ResumeParseError",
      code: "ENCRYPTED_PDF",
    });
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

  it("extracts inline labeled Skills and Services sections without bleeding into About", () => {
    const { parsed } = parseResumeText(
      [
        "Nadia Karim",
        "Summary: Product architect focused on identity workflows.",
        "Skills: TypeScript, Figma, PostgreSQL",
        "Services: Architecture Review, UI Systems",
      ].join("\n")
    );
    expect(parsed.about).toBe("Product architect focused on identity workflows.");
    expect(parsed.skills.map((s) => s.name)).toEqual([
      "TypeScript",
      "Figma",
      "PostgreSQL",
    ]);
    expect(parsed.services).toEqual(["Architecture Review", "UI Systems"]);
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

  it("accepts genuine resumes while rejecting invoices, reports, academic assignments, and random text", () => {
    const validResume = [
      "Daniel Brooks",
      "Senior Software Engineer at Northstar Cloud",
      "daniel.brooks@northstar.io | +1 415 555 0144",
      "Experience",
      "Senior Software Engineer — Northstar Cloud (2021 - Present)",
      "Architected and developed distributed APIs and mentored 6 engineers.",
      "Education",
      "B.S. Computer Science, University of Washington",
      "Skills",
      "TypeScript, React, PostgreSQL, AWS",
    ].join("\n");
    const validAssessment = assessResumeDocument(
      validResume,
      parseResumeText(validResume).parsed
    );
    expect(validAssessment.isResume).toBe(true);
    expect(validAssessment.status).toBe("valid");

    const invoiceText = [
      "INVOICE #INV-2026-8841",
      "Invoice Date: 2026-10-01",
      "Bill To: Acme Logistics Corp",
      "Ship To: 440 Market St, San Francisco",
      "Description | Qty | Unit Price | Amount",
      "Cloud Hosting Plan | 1 | $1,200.00 | $1,200.00",
      "Subtotal: $1,200.00",
      "Tax Rate: 10%",
      "Total Due: $1,320.00",
      "Payment Terms: Net 30 | billing@vendorcloud.io",
    ].join("\n");
    const invoiceAssessment = assessResumeDocument(
      invoiceText,
      parseResumeText(invoiceText).parsed
    );
    expect(invoiceAssessment.isResume).toBe(false);
    expect(invoiceAssessment.status).toBe("not_resume");
    expect(invoiceAssessment.reason).toBe(NOT_A_RESUME_ERROR_MESSAGE);

    const reportText = [
      "Q3 2026 Market Analysis Report",
      "Table of Contents",
      "Executive Summary",
      "Quarterly report covering revenue growth and operating margin across fiscal year 2026.",
      "Prepared for: Enterprise Stakeholders",
      "Contact: analytics@globalcorp.example",
    ].join("\n");
    const reportAssessment = assessResumeDocument(
      reportText,
      parseResumeText(reportText).parsed
    );
    expect(reportAssessment.isResume).toBe(false);
    expect(reportAssessment.status).toBe("not_resume");

    const assignmentText = [
      "Assignment 3: Graph Algorithms",
      "Course Code: CS-410",
      "Student ID: 2048192",
      "Instructor: Dr. Helen Park",
      "Due Date: November 18, 2026",
      "Submission Guidelines: Upload PDF before midnight.",
      "Question 1: Prove Dijkstra's algorithm fails with negative edge weights.",
    ].join("\n");
    const assignmentAssessment = assessResumeDocument(
      assignmentText,
      parseResumeText(assignmentText).parsed
    );
    expect(assignmentAssessment.isResume).toBe(false);
    expect(assignmentAssessment.status).toBe("not_resume");

    const randomTxt =
      "CV notes for grocery shopping tomorrow: buy apples, oat milk, coffee beans, and detergent before 6pm.";
    const randomAssessment = assessResumeDocument(
      randomTxt,
      parseResumeText(randomTxt).parsed
    );
    expect(randomAssessment.isResume).toBe(false);
    expect(randomAssessment.status).toBe("not_resume");
  });
});
