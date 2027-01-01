import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createWorker, OEM, type Worker } from "tesseract.js";
import {
  extractImages,
  getDocumentProxy,
  renderPageAsImage,
} from "unpdf";
import { preprocessImageForOcr, rotateOcrBuffer } from "@/lib/ocr/preprocess-image";

export const MAX_OCR_PAGES = 4;
export const MAX_IMAGES_PER_PAGE = 4;
export const OCR_MIN_IMAGE_WIDTH = 120;
export const OCR_MIN_IMAGE_HEIGHT = 40;
export const OCR_TIMEOUT_MS = 35_000;

export type PdfOcrResult =
  | {
      ok: true;
      text: string;
      pagesProcessed: number;
      imagesProcessed: number;
      averageConfidence: number;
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
 * scanned PDF OCR runs strictly in-house without fetching from external CDNs
 * across local dev, tests, and serverless production builds.
 */
export function resolveLocalOcrAssets(): ResolvedOcrAssets | null {
  const cwd = process.cwd();
  let resolvedLangPkg: string | null = null;
  let resolvedWorkerFile: string | null = null;
  let resolvedTesseractPkg: string | null = null;

  try {
    const req = createRequire(import.meta.url);
    try {
      resolvedLangPkg = req.resolve("@tesseract.js-data/eng/package.json");
    } catch {
      resolvedLangPkg = null;
    }
    try {
      resolvedWorkerFile = req.resolve("tesseract.js/src/worker-script/node/index.js");
    } catch {
      resolvedWorkerFile = null;
    }
    try {
      resolvedTesseractPkg = req.resolve("tesseract.js/package.json");
    } catch {
      resolvedTesseractPkg = null;
    }
  } catch {
    // Ignore createRequire fallback failures
  }

  const langCandidates = [
    path.join(cwd, "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
    path.join(cwd, "..", "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
    path.join(cwd, ".next", "server", "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
    ...(resolvedLangPkg ? [path.join(path.dirname(resolvedLangPkg), "4.0.0")] : []),
  ];

  const workerCandidates = [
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
    ...(resolvedWorkerFile ? [resolvedWorkerFile] : []),
    ...(resolvedTesseractPkg
      ? [path.join(path.dirname(resolvedTesseractPkg), "src", "worker-script", "node", "index.js")]
      : []),
  ];

  const langPath = findExistingDir(langCandidates, "eng.traineddata.gz");
  const workerPath = findExistingFile(workerCandidates);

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
  pagesToScan: number,
  existingProxy?: Awaited<ReturnType<typeof getDocumentProxy>> | null
): Promise<CollectedPageImage[]> {
  const collected: CollectedPageImage[] = [];
  let ownedProxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  let proxy = existingProxy ?? null;

  if (!proxy) {
    try {
      proxy = await getDocumentProxy(new Uint8Array(pdfBuffer));
      ownedProxy = proxy;
    } catch {
      try {
        proxy = await getDocumentProxy(new Uint8Array(pdfBuffer), {
          useSystemFonts: true,
          useWasm: false,
          disableFontFace: true,
          standardFontDataUrl: undefined,
          cMapUrl: undefined,
          wasmUrl: undefined,
        });
        ownedProxy = proxy;
      } catch {
        proxy = null;
      }
    }
  }

  try {
    for (let pageNumber = 1; pageNumber <= pagesToScan; pageNumber += 1) {
      let pageHasImage = false;
      try {
        const rawImages = await extractImages(
          proxy ?? new Uint8Array(pdfBuffer),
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
          pageHasImage = true;
        }
      } catch {
        // Fall through to full-page rendering fallback below when available.
      }

      if (!pageHasImage) {
        try {
          const rendered = await renderPageAsImage(
            proxy ?? new Uint8Array(pdfBuffer),
            pageNumber,
            {
              scale: 2,
              format: "png",
            }
          );
          if (rendered && rendered.byteLength > 0) {
            collected.push({
              pageNumber,
              pngBuffer: Buffer.from(rendered),
            });
          }
        } catch {
          // Canvas rendering unavailable in this runtime; handled cleanly by caller.
        }
      }
    }
  } finally {
    if (ownedProxy) {
      await ownedProxy.loadingTask.destroy().catch(() => {});
    }
  }

  return collected;
}

const OCR_RESUME_KEYWORDS =
  /\b(?:experience|education|skills|summary|profile|objective|projects|email|phone|contact|developer|engineer|designer|manager|analyst|director|consultant|technologies|university|location|designation|company|organization)\b/gi;

/**
 * Scores an OCR candidate using both Tesseract confidence and actual text quality
 * so low-confidence garbage does not beat a cleaner preprocessed/rotated pass.
 */
export function scoreOcrCandidate(text: string, confidence: number): number {
  const cleaned = text.trim();
  if (!cleaned) return -1;

  const nonWs = cleaned.replace(/\s+/g, "");
  if (nonWs.length === 0) return -1;

  const alnum = cleaned.replace(/[^a-zA-Z0-9]/g, "");
  const alnumRatio = alnum.length / nonWs.length;
  const words = cleaned.split(/\s+/).filter((w) => /[a-zA-Z]{2,}/.test(w));
  const keywordHits = new Set(
    (cleaned.match(OCR_RESUME_KEYWORDS) ?? []).map((k) => k.toLowerCase())
  ).size;
  const hasEmail = /[A-Za-z0-9._%+-]+\s*[@(]\s*[A-Za-z0-9.-]+\s*[.,]\s*[A-Za-z]{2,}/.test(
    cleaned
  );

  const lengthBonus = Math.min(20, alnum.length / 20);
  const wordBonus = Math.min(18, words.length * 0.6);
  const keywordBonus = Math.min(20, keywordHits * 4);
  const emailBonus = hasEmail ? 8 : 0;
  const qualityPenalty = alnumRatio < 0.55 ? (0.55 - alnumRatio) * 60 : 0;

  return (
    confidence * 0.8 +
    lengthBonus +
    wordBonus +
    keywordBonus +
    emailBonus -
    qualityPenalty
  );
}

/**
 * Extracts text locally from scanned/image-based PDFs via unpdf raster PNG extraction
 * (with optional page-render fallback) and self-hosted tesseract.js English OCR within
 * strict page and timeout bounds. Compares preprocessed, thresholded, inverted, and
 * rotated variants using confidence + text-quality scoring.
 */
export async function extractOcrTextFromPdfImages(
  pdfBuffer: Buffer,
  totalPages: number,
  options?: {
    maxPages?: number;
    timeoutMs?: number;
    pdfProxy?: Awaited<ReturnType<typeof getDocumentProxy>> | null;
  }
): Promise<PdfOcrResult> {
  const pagesToScan = Math.max(
    0,
    Math.min(totalPages, options?.maxPages ?? MAX_OCR_PAGES)
  );
  const timeoutMs = options?.timeoutMs ?? OCR_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;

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
    scanImages = await collectScanImagesFromPdf(
      pdfBuffer,
      pagesToScan,
      options?.pdfProxy
    );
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

  const recognizeCandidate = async (
    activeWorker: Worker,
    img: Buffer
  ): Promise<{ text: string; confidence: number; score: number }> => {
    const result = await activeWorker.recognize(img);
    const text = (result?.data?.text ?? "").trim();
    const confidence =
      typeof result?.data?.confidence === "number" ? result.data.confidence : 0;
    return {
      text,
      confidence,
      score: scoreOcrCandidate(text, confidence),
    };
  };

  const runWorkerRecognition = async (): Promise<{
    pageTexts: string[];
    confidences: number[];
  }> => {
    const createdWorker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: assets.langPath,
      workerPath: assets.workerPath,
      gzip: true,
      cacheMethod: "none",
      logger: () => {},
    });

    if (timedOut) {
      await createdWorker.terminate().catch(() => {});
      return { pageTexts: [], confidences: [] };
    }
    worker = createdWorker;

    await worker.setParameters({
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });

    const pageTexts: string[] = [];
    const confidences: number[] = [];

    for (const item of scanImages) {
      if (timedOut || Date.now() >= deadline - 1500) break;
      const prepared = await preprocessImageForOcr(item.pngBuffer);
      let best = await recognizeCandidate(worker, prepared.primary);

      const hasBudgetForRetry = () => !timedOut && Date.now() < deadline - 4000;
      const needsRetry =
        best.confidence < 68 ||
        best.text.replace(/[^a-zA-Z0-9]/g, "").length < 30;

      if (needsRetry && prepared.thresholded && hasBudgetForRetry()) {
        const retry = await recognizeCandidate(worker, prepared.thresholded);
        if (retry.score > best.score) {
          best = retry;
        }
      }

      if (
        (best.confidence < 62 ||
          best.text.replace(/[^a-zA-Z0-9]/g, "").length < 25) &&
        prepared.inverted &&
        hasBudgetForRetry()
      ) {
        const invertedRetry = await recognizeCandidate(worker, prepared.inverted);
        if (invertedRetry.score > best.score) {
          best = invertedRetry;
        }
      }

      // Rotation fallback only for severely degraded / sideways scans without EXIF metadata
      const alphaWordCount = best.text
        .split(/\s+/)
        .filter((w) => /[a-zA-Z]{3,}/.test(w)).length;
      if (
        best.confidence < 42 &&
        alphaWordCount < 4 &&
        hasBudgetForRetry()
      ) {
        for (const angle of [90, 270, 180] as const) {
          if (!hasBudgetForRetry()) break;
          const rotatedBuf = await rotateOcrBuffer(prepared.primary, angle);
          if (!rotatedBuf) continue;
          const rotResult = await recognizeCandidate(worker, rotatedBuf);
          if (rotResult.score > best.score + 4) {
            best = rotResult;
            if (best.confidence >= 65) break;
          }
        }
      }

      if (best.text) {
        pageTexts.push(best.text);
        confidences.push(best.confidence);
      }
    }

    return { pageTexts, confidences };
  };

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        reject(new Error("OCR_TIMEOUT"));
      }, timeoutMs);
    });

    const recognitionPromise = runWorkerRecognition();
    recognitionPromise.catch(() => {});

    const { pageTexts, confidences } = await Promise.race([
      recognitionPromise,
      timeoutPromise,
    ]);

    const averageConfidence =
      confidences.length > 0
        ? Math.round(
            confidences.reduce((sum, val) => sum + val, 0) / confidences.length
          )
        : 0;

    return {
      ok: true,
      text: pageTexts.join("\n").trim(),
      pagesProcessed: pagesToScan,
      imagesProcessed: scanImages.length,
      averageConfidence,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "OCR_TIMEOUT") {
      return {
        ok: false,
        reason: "OCR_TIMEOUT",
        pagesProcessed: pagesToScan,
        errorMessage:
          "OCR took too long while reading this scanned PDF. Please upload a clearer 1–4 page scan, a text-based PDF/DOCX, or enter your details manually.",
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
