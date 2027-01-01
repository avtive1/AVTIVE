import zlib from "node:zlib";
import { createCanvas } from "@napi-rs/canvas";

type EmbeddedImage = {
  rgb: Buffer;
  width: number;
  height: number;
  x: number;
  y: number;
  drawW: number;
  drawH: number;
};

function assemblePdf(objects: Buffer[]): Buffer {
  const header = Buffer.from("%PDF-1.4\n", "latin1");
  const chunks: Buffer[] = [header];
  const offsets: number[] = [0];
  let offset = header.length;

  for (const obj of objects) {
    offsets.push(offset);
    chunks.push(obj);
    offset += obj.length;
  }

  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref + trailer, "latin1"));
  return Buffer.concat(chunks);
}

function rgbaToRgb(rgba: Uint8ClampedArray | Buffer, width: number, height: number): Buffer {
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0, j = 0; i < width * height * 4; i += 4, j += 3) {
    rgb[j] = rgba[i];
    rgb[j + 1] = rgba[i + 1];
    rgb[j + 2] = rgba[i + 2];
  }
  return rgb;
}

export function renderLinesToRgb(
  lines: string[],
  options?: {
    width?: number;
    height?: number;
    fontSize?: number;
    lineHeight?: number;
    padding?: number;
    rotateDeg?: 0 | 90 | 180 | 270;
    darkText?: string;
    bg?: string;
  }
): { rgb: Buffer; width: number; height: number } {
  const fontSize = options?.fontSize ?? 30;
  const lineHeight = options?.lineHeight ?? Math.round(fontSize * 1.55);
  const padding = options?.padding ?? 48;
  const width = options?.width ?? 1100;
  const height =
    options?.height ?? Math.max(260, padding * 2 + lines.length * lineHeight);

  const src = createCanvas(width, height);
  const ctx = src.getContext("2d");
  ctx.fillStyle = options?.bg ?? "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = options?.darkText ?? "#111111";
  ctx.font = `bold ${fontSize}px sans-serif`;
  ctx.textBaseline = "top";

  lines.forEach((line, idx) => {
    ctx.fillText(line, padding, padding + idx * lineHeight);
  });

  const deg = options?.rotateDeg ?? 0;
  if (deg === 0) {
    const imgData = ctx.getImageData(0, 0, width, height);
    return { rgb: rgbaToRgb(imgData.data, width, height), width, height };
  }

  const outW = deg === 90 || deg === 270 ? height : width;
  const outH = deg === 90 || deg === 270 ? width : height;
  const dst = createCanvas(outW, outH);
  const dctx = dst.getContext("2d");
  dctx.fillStyle = options?.bg ?? "#FFFFFF";
  dctx.fillRect(0, 0, outW, outH);
  dctx.translate(outW / 2, outH / 2);
  dctx.rotate((deg * Math.PI) / 180);
  dctx.drawImage(src, -width / 2, -height / 2);
  const outData = dctx.getImageData(0, 0, outW, outH);
  return { rgb: rgbaToRgb(outData.data, outW, outH), width: outW, height: outH };
}

export function renderLogoBlockRgb(size = 180): { rgb: Buffer; width: number; height: number } {
  const c = createCanvas(size, size);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#335CFF";
  ctx.fillRect(18, 18, size - 36, size - 36);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `bold ${Math.round(size * 0.45)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("A", size / 2, size / 2);
  const data = ctx.getImageData(0, 0, size, size);
  return { rgb: rgbaToRgb(data.data, size, size), width: size, height: size };
}

function buildPageWithImagesAndText(
  pageSpecs: {
    pageWidth: number;
    pageHeight: number;
    vectorLines?: { text: string; x: number; y: number; size?: number }[];
    images?: EmbeddedImage[];
  }[]
): Buffer {
  const objs: Buffer[] = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Font
  objs.push(Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "latin1"));
  objs.push(Buffer.alloc(0)); // placeholder for Pages
  objs.push(
    Buffer.from(
      "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
      "latin1"
    )
  );

  const pageRefs: string[] = [];

  for (const spec of pageSpecs) {
    const xObjectEntries: string[] = [];
    const contentParts: string[] = [];

    if (spec.images) {
      spec.images.forEach((img, idx) => {
        const imgObjNum = objs.length + 1;
        const name = `Im${idx + 1}`;
        const compressed = zlib.deflateSync(img.rgb);
        objs.push(
          Buffer.concat([
            Buffer.from(
              `${imgObjNum} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`,
              "latin1"
            ),
            compressed,
            Buffer.from("\nendstream\nendobj\n", "latin1"),
          ])
        );
        xObjectEntries.push(`/${name} ${imgObjNum} 0 R`);
        contentParts.push(
          `q\n${img.drawW} 0 0 ${img.drawH} ${img.x} ${img.y} cm\n/${name} Do\nQ`
        );
      });
    }

    if (spec.vectorLines) {
      for (const vl of spec.vectorLines) {
        const escaped = vl.text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
        contentParts.push(
          `BT\n/F1 ${vl.size ?? 14} Tf\n${vl.x} ${vl.y} Td\n(${escaped}) Tj\nET`
        );
      }
    }

    const contentStream = contentParts.join("\n");
    const contentObjNum = objs.length + 1;
    objs.push(
      Buffer.from(
        `${contentObjNum} 0 obj\n<< /Length ${Buffer.byteLength(contentStream)} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
        "latin1"
      )
    );

    const xObjDict =
      xObjectEntries.length > 0 ? `/XObject << ${xObjectEntries.join(" ")} >>` : "";
    const pageObjNum = objs.length + 1;
    objs.push(
      Buffer.from(
        `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${spec.pageWidth} ${spec.pageHeight}] /Contents ${contentObjNum} 0 R /Resources << /Font << /F1 3 0 R >> ${xObjDict} >> >>\nendobj\n`,
        "latin1"
      )
    );
    pageRefs.push(`${pageObjNum} 0 R`);
  }

  objs[1] = Buffer.from(
    `2 0 obj\n<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pageRefs.length} >>\nendobj\n`,
    "latin1"
  );

  return assemblePdf(objs);
}

export const SARAH_RESUME_LINES = [
  "Sarah Ahmed",
  "Senior UI/UX Designer",
  "ABC Technologies",
  "sarah.ahmed@gmail.com",
  "Islamabad, Pakistan",
  "Skills: Figma, Wireframing, Prototyping",
];

/** A. Fully scanned single-image PDF */
export function buildScannedSingleImagePdf(): Buffer {
  const rendered = renderLinesToRgb(SARAH_RESUME_LINES, {
    width: 1100,
    height: 620,
    fontSize: 34,
    lineHeight: 68,
    padding: 64,
  });
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      images: [
        {
          ...rendered,
          x: 24,
          y: 380,
          drawW: 564,
          drawH: 318,
        },
      ],
    },
  ]);
}

/** B. Hybrid PDF: vector header text + small embedded logo + scanned body image */
export function buildHybridPdf(): Buffer {
  const logo = renderLogoBlockRgb(180);
  const bodyImg = renderLinesToRgb(
    [
      "Designation: Senior UI/UX Designer",
      "Company: ABC Technologies",
      "Email: sarah.ahmed@gmail.com",
      "Location: Islamabad, Pakistan",
      "Skills: Figma, Wireframing, Prototyping",
    ],
    {
      width: 1100,
      height: 520,
      fontSize: 32,
      lineHeight: 72,
      padding: 48,
    }
  );
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      vectorLines: [
        { text: "Sarah Ahmed", x: 110, y: 710, size: 22 },
        { text: "Experience", x: 110, y: 682, size: 13 },
      ],
      images: [
        { ...logo, x: 36, y: 672, drawW: 60, drawH: 60 },
        { ...bodyImg, x: 30, y: 340, drawW: 552, drawH: 260 },
      ],
    },
  ]);
}

/** C. Multi-embedded-image PDF: logo + decorative photo block + scanned text */
export function buildMultiImageScannedPdf(): Buffer {
  const logo = renderLogoBlockRgb(160);
  const badge = renderLogoBlockRgb(200);
  const scan = renderLinesToRgb(SARAH_RESUME_LINES, {
    width: 1100,
    height: 600,
    fontSize: 32,
    lineHeight: 68,
    padding: 48,
  });
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      images: [
        { ...logo, x: 30, y: 690, drawW: 64, drawH: 64 },
        { ...badge, x: 500, y: 680, drawW: 72, drawH: 72 },
        { ...scan, x: 24, y: 310, drawW: 564, drawH: 308 },
      ],
    },
  ]);
}

/** D. Two-column scanned resume PDF */
export function buildTwoColumnScannedPdf(): Buffer {
  const width = 1400;
  const height = 760;
  const c = createCanvas(width, height);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#111111";
  ctx.textBaseline = "top";

  ctx.font = "bold 34px sans-serif";
  const left = [
    "Sarah Ahmed",
    "Senior UI/UX Designer",
    "Islamabad, Pakistan",
    "sarah.ahmed@gmail.com",
    "Skills",
    "Figma, Wireframing",
  ];
  left.forEach((line, idx) => ctx.fillText(line, 48, 64 + idx * 74));

  const right = [
    "Experience",
    "Senior UI/UX Designer",
    "ABC Technologies",
    "2022 - Present",
    "Education",
    "B.S. Design, NUST",
  ];
  right.forEach((line, idx) => ctx.fillText(line, 760, 64 + idx * 74));

  const data = ctx.getImageData(0, 0, width, height);
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      images: [
        {
          rgb: rgbaToRgb(data.data, width, height),
          width,
          height,
          x: 20,
          y: 380,
          drawW: 572,
          drawH: 310,
        },
      ],
    },
  ]);
}

/** E. Low-resolution scanned resume PDF */
export function buildLowResScannedPdf(): Buffer {
  const rendered = renderLinesToRgb(SARAH_RESUME_LINES, {
    width: 640,
    height: 360,
    fontSize: 22,
    lineHeight: 44,
    padding: 30,
  });
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      images: [
        {
          ...rendered,
          x: 24,
          y: 400,
          drawW: 564,
          drawH: 318,
        },
      ],
    },
  ]);
}

/** F. Rotated 90° scanned PDF */
export function buildRotatedScannedPdf(): Buffer {
  const rendered = renderLinesToRgb(SARAH_RESUME_LINES, {
    width: 1000,
    height: 540,
    fontSize: 32,
    lineHeight: 68,
    padding: 48,
    rotateDeg: 90,
  });
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      images: [
        {
          ...rendered,
          x: 100,
          y: 120,
          drawW: 412,
          drawH: 600,
        },
      ],
    },
  ]);
}

/** G. Partial/corrupted native text layer PDF + full scanned resume image */
export function buildCorruptedLayerScannedPdf(): Buffer {
  const rendered = renderLinesToRgb(SARAH_RESUME_LINES, {
    width: 1100,
    height: 620,
    fontSize: 34,
    lineHeight: 68,
    padding: 64,
  });
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      vectorLines: [
        { text: "Sarah Ahmed", x: 36, y: 740, size: 12 },
        { text: "Experience (cid:12) (cid:45) (cid:89) (cid:22)", x: 36, y: 720, size: 10 },
      ],
      images: [
        {
          ...rendered,
          x: 24,
          y: 200,
          drawW: 564,
          drawH: 318,
        },
      ],
    },
  ]);
}

/** H. Normal text-based PDF (must use method: "text", zero OCR) */
export function buildNormalTextPdf(): Buffer {
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      vectorLines: [
        { text: "Name: Sarah Ahmed", x: 50, y: 740, size: 14 },
        { text: "Email: sarah.ahmed@gmail.com", x: 50, y: 716, size: 12 },
        { text: "Location: Islamabad, Pakistan", x: 50, y: 696, size: 12 },
        { text: "Designation: Senior UI/UX Designer", x: 50, y: 676, size: 12 },
        { text: "Company: ABC Technologies", x: 50, y: 656, size: 12 },
        { text: "Skills: Figma, Wireframing, Prototyping", x: 50, y: 632, size: 12 },
        { text: "Experience", x: 50, y: 604, size: 13 },
        { text: "Led product design for enterprise SaaS tools.", x: 50, y: 584, size: 11 },
      ],
    },
  ]);
}

/** I. Multi-page scanned resume PDF */
export function buildMultiPageScannedPdf(): Buffer {
  const page1 = renderLinesToRgb(
    [
      "Sarah Ahmed",
      "Senior UI/UX Designer",
      "ABC Technologies",
      "sarah.ahmed@gmail.com",
      "Islamabad, Pakistan",
    ],
    {
      width: 1100,
      height: 540,
      fontSize: 34,
      lineHeight: 74,
      padding: 60,
    }
  );
  const page2 = renderLinesToRgb(
    [
      "Experience",
      "Designed enterprise web and mobile products",
      "Skills: Figma, Wireframing, Prototyping",
      "Education: B.S. Design, NUST",
    ],
    {
      width: 1100,
      height: 500,
      fontSize: 32,
      lineHeight: 76,
      padding: 60,
    }
  );
  return buildPageWithImagesAndText([
    {
      pageWidth: 612,
      pageHeight: 792,
      images: [{ ...page1, x: 24, y: 380, drawW: 564, drawH: 278 }],
    },
    {
      pageWidth: 612,
      pageHeight: 792,
      images: [{ ...page2, x: 24, y: 400, drawW: 564, drawH: 256 }],
    },
  ]);
}
