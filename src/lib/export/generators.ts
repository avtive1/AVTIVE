/**
 * First-party, zero-dependency Data Export generators (CSV, PDF 1.4, and PKZIP)
 * for AVTIVE V1 (EXP.01–EXP.03).
 *
 * Security notes:
 * - CSV cells starting with formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) are
 *   neutralized with a leading single quote to prevent spreadsheet formula injection.
 * - Raw audio recordings are intentionally excluded from default exports.
 */

export function escapeCsvCell(raw: unknown): string {
  const str = raw == null ? "" : String(raw);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateCsv(
  headers: string[],
  rows: Array<Record<string, unknown>>
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");
  const dataLines = rows.map((row) =>
    headers.map((key) => escapeCsvCell(row[key])).join(",")
  );
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}\r\n`;
}

function sanitizePdfAscii(text: string): string {
  return text
    .replace(/[\r\t]+/g, " ")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word.slice(0, maxChars);
      } else if (current.length + 1 + word.length <= maxChars) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word.slice(0, maxChars);
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export type PdfSection = {
  heading: string;
  lines: string[];
};

/**
 * Builds a valid multi-page PDF 1.4 document with standard Helvetica typography.
 */
export function generatePdfBuffer(input: {
  title: string;
  subtitle: string;
  sections: PdfSection[];
}): Buffer {
  const allLines: { text: string; bold?: boolean }[] = [
    { text: input.title, bold: true },
    { text: input.subtitle },
    { text: "" },
  ];

  for (const section of input.sections) {
    allLines.push({ text: section.heading, bold: true });
    if (section.lines.length === 0) {
      allLines.push({ text: "  (No records in selected scope)" });
    } else {
      for (const line of section.lines) {
        for (const wrapped of wrapTextLines(line, 86)) {
          allLines.push({ text: `  ${wrapped}` });
        }
      }
    }
    allLines.push({ text: "" });
  }

  const linesPerPage = 48;
  const pages: Array<typeof allLines> = [];
  for (let i = 0; i < allLines.length; i += linesPerPage) {
    pages.push(allLines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) {
    pages.push([{ text: input.title, bold: true }]);
  }

  // Object numbering:
  // 1: Catalog, 2: Pages, 3: Font Regular, 4: Font Bold
  // Then for each page i: contentObj = 5 + i*2, pageObj = 6 + i*2
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    pageObjIds.push(6 + i * 2);
  }

  objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${pageObjIds.length} >>\nendobj\n`;
  objects[3] =
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";
  objects[4] =
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n";

  pages.forEach((pageLines, idx) => {
    const contentId = 5 + idx * 2;
    const pageId = 6 + idx * 2;

    const commands: string[] = ["BT", "50 750 Td", "14 TL"];
    for (const entry of pageLines) {
      const font = entry.bold ? "/F2 11 Tf" : "/F1 9.5 Tf";
      commands.push(`${font} (${sanitizePdfAscii(entry.text)}) Tj T*`);
    }
    commands.push("ET");
    const stream = commands.join("\n");
    const byteLen = Buffer.byteLength(stream, "utf8");

    objects[contentId] = `${contentId} 0 obj\n<< /Length ${byteLen} >>\nstream\n${stream}\nendstream\nendobj\n`;
    objects[pageId] = `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`;
  });

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n", "utf8")];
  const offsets: number[] = [0];
  let cursor = chunks[0].length;

  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = cursor;
    const buf = Buffer.from(objects[id], "utf8");
    chunks.push(buf);
    cursor += buf.length;
  }

  const xrefOffset = cursor;
  const xrefLines = [
    "xref",
    `0 ${objects.length}`,
    "0000000000 65535 f ",
  ];
  for (let id = 1; id < objects.length; id += 1) {
    xrefLines.push(`${String(offsets[id]).padStart(10, "0")} 00000 n `);
  }
  const trailer = [
    ...xrefLines,
    "trailer",
    `<< /Size ${objects.length} /Root 1 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
    "",
  ].join("\n");

  chunks.push(Buffer.from(trailer, "utf8"));
  return Buffer.concat(chunks);
}

// Precomputed IEEE 802.3 CRC-32 table for valid PKZIP archives
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipEntryInput = {
  name: string;
  content: Buffer | string;
};

/**
 * Generates a standard store-mode PKZIP archive containing the provided files.
 */
export function generateZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/^\/+/, ""), "utf8");
    const dataBuf = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, "utf8");
    const checksum = crc32(dataBuf);
    const size = dataBuf.length;

    // Local file header (30 bytes)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(0, 8); // compression method: store
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, dataBuf);

    // Central directory header (46 bytes)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8); // flags
    centralHeader.writeUInt16LE(0, 10); // compression: store
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0, 14); // mod date
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of Central Directory signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}
