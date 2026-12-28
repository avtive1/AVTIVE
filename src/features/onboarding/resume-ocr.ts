import fs from "node:fs";
import path from "node:path";
import { createWorker, OEM, type Worker } from "tesseract.js";
import { extractImages } from "unpdf";
import { preprocessImageForOcr } from "@/lib/ocr/preprocess-image";

export const MAX_OCR_PAGES = 3;
export const MAX_IMAGES_PER_PAGE = 4;
export const OCR_MIN_IMAGE_WIDTH = 120;
export const OCR_MIN_IMAGE_HEIGHT = 40;
export const OCR_TIMEOUT_MS = 25_000;

export type PdfOcrResult =
  | {
      ok: true;
      text: string;
      pagesProcessed: number;
      imagesProcessed: number;
    }
  | {
      ok: false;
      reason: "NO_RASTER_IMAGES" | "OCR_ASSETS_MISSING" | "OCR_TIMEOUT" | "OCR_ERROR";
      pagesProcessed: number;
      errorMessage: string;
    };

type ResolvedOcrAssets = {
  langPath: string;
  workerPath: string;
};

function findExistingDir(candidates: string[], requiredFile: string): string | null {
  for (const dir of candidates) {
    if (dir && fs.existsSync(path.join(dir, requiredFile))) {
      return dir;
    }
  }
  return null;
}

function findExistingFile(candidates: string[]): string | null {
  for (const file of candidates) {
    if (file && fs.existsSync(file)) {
      return file;
    }
  }
  return null;
}

/**
 * Resolves packaged local Tesseract worker and English traineddata paths so
 * scanned PDF OCR runs strictly in-house without fetching from external CDNs.
 */
export function resolveLocalOcrAssets(): ResolvedOcrAssets | null {
  const cwd = process.cwd();
  const langPath = findExistingDir(
    [
      path.join(cwd, "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
      path.join(cwd, "..", "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
    ],
    "eng.traineddata.gz"
  );

  const workerPath = findExistingFile([
    path.join(cwd, "node_modules", "tesseract.js", "src", "worker-script", "node", "index.js"),
    path.join(
      cwd,
      "..",
      "node_modules",
      "tesseract.js",
      "src",
      "worker-script",
      "node",
      "index.js"
    ),
  ]);

  if (!langPath || !workerPath) {
    return null;
  }

  return { langPath, workerPath };
}

type CollectedPageImage = {
  pageNumber: number;
  pngBuffer: Buffer;
};

async function collectScanImagesFromPdf(
  pdfBuffer: Buffer,
  pagesToScan: number
): Promise<CollectedPageImage[]> {
  const collected: CollectedPageImage[] = [];

  for (let pageNumber = 1; pageNumber <= pagesToScan; pageNumber += 1) {
    const rawImages = await extractImages(
      new Uint8Array(pdfBuffer),
      pageNumber,
      { format: "png" }
    );

    const eligible = rawImages
      .filter(
        (img) =>
          img.width >= OCR_MIN_IMAGE_WIDTH &&
          img.height >= OCR_MIN_IMAGE_HEIGHT &&
          img.data.byteLength > 0
      )
      .sort((a, b) => b.width * b.height - a.width * a.height)
      .slice(0, MAX_IMAGES_PER_PAGE);

    for (const img of eligible) {
      collected.push({
        pageNumber,
        pngBuffer: Buffer.from(img.data),
      });
    }
  }

  return collected;
}

/**
 * Extracts text locally from scanned/image-based PDFs via unpdf raster PNG extraction
 * and self-hosted tesseract.js English OCR within strict page and timeout bounds.
 */
export async function extractOcrTextFromPdfImages(
  pdfBuffer: Buffer,
  totalPages: number,
  options?: {
    maxPages?: number;
    timeoutMs?: number;
  }
): Promise<PdfOcrResult> {
  const pagesToScan = Math.max(
    0,
    Math.min(totalPages, options?.maxPages ?? MAX_OCR_PAGES)
  );
  const timeoutMs = options?.timeoutMs ?? OCR_TIMEOUT_MS;

  if (pagesToScan === 0) {
    return {
      ok: false,
      reason: "NO_RASTER_IMAGES",
      pagesProcessed: 0,
      errorMessage: "No pages were found to scan in this PDF.",
    };
  }

  const assets = resolveLocalOcrAssets();
  if (!assets) {
    return {
      ok: false,
      reason: "OCR_ASSETS_MISSING",
      pagesProcessed: 0,
      errorMessage:
        "Local OCR language assets are unavailable in this runtime. Please upload a text-based PDF/DOCX or enter your details manually.",
    };
  }

  let scanImages: CollectedPageImage[];
  try {
    scanImages = await collectScanImagesFromPdf(pdfBuffer, pagesToScan);
  } catch (error) {
    return {
      ok: false,
      reason: "OCR_ERROR",
      pagesProcessed: pagesToScan,
      errorMessage:
        error instanceof Error
          ? `Could not extract images from scanned PDF: ${error.message}`
          : "Could not extract images from scanned PDF.",
    };
  }

  if (scanImages.length === 0) {
    return {
      ok: false,
      reason: "NO_RASTER_IMAGES",
      pagesProcessed: pagesToScan,
      errorMessage:
        "This PDF does not contain extractable text or scanned page images. Please export a text-based PDF/DOCX or enter your details manually.",
    };
  }

  let worker: Worker | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;

  const runWorkerRecognition = async (): Promise<string[]> => {
    const createdWorker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: assets.langPath,
      workerPath: assets.workerPath,
      gzip: true,
      cacheMethod: "none",
      logger: () => {},
    });

    if (timedOut) {
      await createdWorker.terminate().catch(() => {});
      return [];
    }
    worker = createdWorker;

    await worker.setParameters({
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });

    const pageTexts: string[] = [];
    for (const item of scanImages) {
      if (timedOut) break;
      const prepared = await preprocessImageForOcr(item.pngBuffer);
      const result = await worker.recognize(prepared.primary);
      let recognized = (result?.data?.text ?? "").trim();
      const confidence =
        typeof result?.data?.confidence === "number" ? result.data.confidence : 0;
      if (
        !timedOut &&
        prepared.thresholded &&
        (confidence < 55 || recognized.replace(/\s+/g, "").length < 25)
      ) {
        const retry = await worker.recognize(prepared.thresholded);
        const retryText = (retry?.data?.text ?? "").trim();
        const retryConfidence =
          typeof retry?.data?.confidence === "number" ? retry.data.confidence : 0;
        if (
          retryText.replace(/\s+/g, "").length > 0 &&
          (recognized.length === 0 || retryConfidence > confidence + 5)
        ) {
          recognized = retryText;
        }
      }
      if (recognized) {
        pageTexts.push(recognized);
      }
    }

    return pageTexts;
  };

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        reject(new Error("OCR_TIMEOUT"));
      }, timeoutMs);
    });

    const recognitionPromise = runWorkerRecognition();
    // Prevent unhandled rejection if worker terminates while recognize() is still in flight
    recognitionPromise.catch(() => {});

    const recognizedSegments = await Promise.race([
      recognitionPromise,
      timeoutPromise,
    ]);

    return {
      ok: true,
      text: recognizedSegments.join("\n").trim(),
      pagesProcessed: pagesToScan,
      imagesProcessed: scanImages.length,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "OCR_TIMEOUT") {
      return {
        ok: false,
        reason: "OCR_TIMEOUT",
        pagesProcessed: pagesToScan,
        errorMessage:
          "OCR took too long while reading this scanned PDF. Please upload a clearer 1–3 page scan, a text-based PDF/DOCX, or enter your details manually.",
      };
    }

    return {
      ok: false,
      reason: "OCR_ERROR",
      pagesProcessed: pagesToScan,
      errorMessage:
        "Local OCR could not read text from this scanned PDF. Please try a clearer PDF/DOCX or enter your details manually.",
    };
  } finally {
    if (timeoutHandle !== null) {
      clearTimeout(timeoutHandle);
    }
    if (worker) {
      await (worker as Worker).terminate().catch(() => {});
    }
  }
}
