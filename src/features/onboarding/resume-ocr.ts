import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import {
  extractImages,
  getDocumentProxy,
  renderPageAsImage,
} from "unpdf";
import { preprocessImageForOcr, rotateOcrBuffer } from "@/lib/ocr/preprocess-image";

export const MAX_OCR_PAGES = 3;
export const MAX_EMBEDDED_IMAGES_PER_PAGE = 2;
export const OCR_MIN_IMAGE_WIDTH = 140;
export const OCR_MIN_IMAGE_HEIGHT = 60;
export const OCR_RENDER_SCALE = 2;
export const OCR_TIMEOUT_MS = 45_000;

export type PdfOcrDiagnostics = {
  stage: string;
  pageCount: number;
  embeddedImageCount: number;
  renderedPagesCount: number;
  renderedDimensions: string[];
  averageConfidence: number;
  ocrCharCount: number;
  durationMs: number;
  errorName?: string;
};

export type PdfOcrResult =
  | {
      ok: true;
      text: string;
      pagesProcessed: number;
      imagesProcessed: number;
      renderedPagesCount: number;
      embeddedImageCount: number;
      averageConfidence: number;
      diagnostics: PdfOcrDiagnostics;
    }
  | {
      ok: false;
      reason:
        | "NO_RASTER_IMAGES"
        | "OCR_ASSETS_MISSING"
        | "OCR_WORKER_INIT_FAILED"
        | "OCR_TIMEOUT"
        | "OCR_ERROR";
      pagesProcessed: number;
      errorMessage: string;
      diagnostics: PdfOcrDiagnostics;
    };

export type ResolvedOcrAssets = {
  langPath: string;
  workerPath: string;
  corePath: string;
};

export type OcrSelfCheckResult = {
  ok: boolean;
  assetsResolved: boolean;
  hasLangData: boolean;
  hasWorkerScript: boolean;
  hasCoreWasm: boolean;
  workerInitialized: boolean;
  errorStage?: string;
  errorName?: string;
};

function findExistingDir(candidates: string[], requiredFile: string): string | null {
  for (const dir of candidates) {
    if (dir && fs.existsSync(path.join(dir, requiredFile))) {
      return dir;
    }
  }
  return null;
}

function findExistingDirMatching(candidates: string[], matcher: RegExp): string | null {
  for (const dir of candidates) {
    if (!dir || !fs.existsSync(dir)) continue;
    try {
      const files = fs.readdirSync(dir);
      if (files.some((f) => matcher.test(f))) {
        return dir;
      }
    } catch {
      // Try next candidate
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
 * Resolves packaged local Tesseract worker, English traineddata, and core WASM paths so
 * scanned PDF OCR runs strictly in-house without fetching from external CDNs
 * across local dev, tests, and serverless production builds.
 */
export function resolveLocalOcrAssets(): ResolvedOcrAssets | null {
  const cwd = process.cwd();
  let resolvedLangPkg: string | null = null;
  let resolvedWorkerFile: string | null = null;
  let resolvedTesseractPkg: string | null = null;
  let resolvedCorePkg: string | null = null;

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
    try {
      resolvedCorePkg = req.resolve("tesseract.js-core/package.json");
    } catch {
      resolvedCorePkg = null;
    }
  } catch {
    // Ignore createRequire fallback failures
  }

  const langPath = findExistingDir(
    [
      path.join(cwd, "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
      path.join(cwd, "..", "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
      path.join(cwd, ".next", "server", "node_modules", "@tesseract.js-data", "eng", "4.0.0"),
      ...(resolvedLangPkg ? [path.join(path.dirname(resolvedLangPkg), "4.0.0")] : []),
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
    ...(resolvedWorkerFile ? [resolvedWorkerFile] : []),
    ...(resolvedTesseractPkg
      ? [path.join(path.dirname(resolvedTesseractPkg), "src", "worker-script", "node", "index.js")]
      : []),
  ]);

  const corePath = findExistingDirMatching(
    [
      path.join(cwd, "node_modules", "tesseract.js-core"),
      path.join(cwd, "..", "node_modules", "tesseract.js-core"),
      path.join(cwd, ".next", "server", "node_modules", "tesseract.js-core"),
      ...(resolvedCorePkg ? [path.dirname(resolvedCorePkg)] : []),
    ],
    /^tesseract-core.*\.wasm$/
  );

  if (!langPath || !workerPath || !corePath) {
    return null;
  }

  return { langPath, workerPath, corePath };
}

/**
 * Safe non-PII OCR self-check verifying local traineddata, worker script, core WASM,
 * and (optionally) live Tesseract worker initialization without any CDN dependency.
 */
export async function runOcrAssetSelfCheck(options?: {
  initWorker?: boolean;
}): Promise<OcrSelfCheckResult> {
  const assets = resolveLocalOcrAssets();
  if (!assets) {
    return {
      ok: false,
      assetsResolved: false,
      hasLangData: false,
      hasWorkerScript: false,
      hasCoreWasm: false,
      workerInitialized: false,
      errorStage: "asset_resolution",
      errorName: "MissingOcrAssets",
    };
  }

  const hasLangData = fs.existsSync(path.join(assets.langPath, "eng.traineddata.gz"));
  const hasWorkerScript = fs.existsSync(assets.workerPath);
  const hasCoreWasm = fs
    .readdirSync(assets.corePath)
    .some((f) => /^tesseract-core.*\.wasm$/.test(f));

  if (!options?.initWorker) {
    return {
      ok: hasLangData && hasWorkerScript && hasCoreWasm,
      assetsResolved: true,
      hasLangData,
      hasWorkerScript,
      hasCoreWasm,
      workerInitialized: false,
    };
  }

  let worker: Worker | null = null;
  try {
    worker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: assets.langPath,
      workerPath: assets.workerPath,
      corePath: assets.corePath,
      gzip: true,
      cacheMethod: "none",
      logger: () => {},
    });
    return {
      ok: true,
      assetsResolved: true,
      hasLangData,
      hasWorkerScript,
      hasCoreWasm,
      workerInitialized: true,
    };
  } catch (err) {
    return {
      ok: false,
      assetsResolved: true,
      hasLangData,
      hasWorkerScript,
      hasCoreWasm,
      workerInitialized: false,
      errorStage: "worker_init",
      errorName: err instanceof Error ? err.name : "UnknownError",
    };
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}

type CollectedPageCandidates = {
  pageNumber: number;
  fullPagePng: Buffer | null;
  fullPageDimensions: string | null;
  embeddedPngs: { buffer: Buffer; width: number; height: number }[];
  renderErrorName?: string;
  embeddedErrorName?: string;
};

async function collectPageCandidatesFromPdf(
  pdfBuffer: Buffer,
  pagesToScan: number,
  existingProxy?: Awaited<ReturnType<typeof getDocumentProxy>> | null
): Promise<{
  pages: CollectedPageCandidates[];
  renderedPagesCount: number;
  embeddedImageCount: number;
  renderedDimensions: string[];
}> {
  const pages: CollectedPageCandidates[] = [];
  let ownedProxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  let proxy = existingProxy ?? null;

  if (!proxy) {
    try {
      proxy = await getDocumentProxy(new Uint8Array(pdfBuffer));
      ownedProxy = proxy;
    } catch (primaryErr) {
      console.warn("[resume-ocr] retrying PDF proxy open with serverless fallback", {
        errorName: primaryErr instanceof Error ? primaryErr.name : "UnknownError",
      });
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
      } catch (fallbackErr) {
        console.error("[resume-ocr] failed to open PDF proxy for rendering", {
          errorName: fallbackErr instanceof Error ? fallbackErr.name : "UnknownError",
        });
        proxy = null;
      }
    }
  }

  let renderedPagesCount = 0;
  let embeddedImageCount = 0;
  const renderedDimensions: string[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pagesToScan; pageNumber += 1) {
      let fullPagePng: Buffer | null = null;
      let fullPageDimensions: string | null = null;
      let renderErrorName: string | undefined;
      let embeddedErrorName: string | undefined;
      const embeddedPngs: { buffer: Buffer; width: number; height: number }[] = [];

      // 1. ALWAYS render the entire PDF page to a high-resolution PNG using @napi-rs/canvas.
      // Never skip full-page rendering just because an embedded image (e.g., a logo or photo) exists.
      try {
        let pageScale = OCR_RENDER_SCALE;
        if (proxy && typeof proxy.getPage === "function") {
          try {
            const pdfPage = await proxy.getPage(pageNumber);
            const baseViewport = pdfPage.getViewport({ scale: 1 });
            if (baseViewport.width > 0 && baseViewport.height > 0) {
              // Target ~1650px on the horizontal axis while capping max dimension at 2800px
              // so standard 612pt PDFs render crisply and giant scanned PDFs never OOM serverless RAM.
              const widthTargetScale = 1650 / baseViewport.width;
              const maxDimScale =
                2800 / Math.max(baseViewport.width, baseViewport.height);
              pageScale = Math.max(
                0.75,
                Math.min(2.6, Math.min(widthTargetScale, maxDimScale))
              );
            }
          } catch {
            // Fall back to default OCR_RENDER_SCALE
          }
        }
        const rendered = await renderPageAsImage(
          proxy ?? new Uint8Array(pdfBuffer),
          pageNumber,
          {
            canvasImport: () => import("@napi-rs/canvas"),
            scale: pageScale,
            format: "png",
          }
        );
        if (rendered && rendered.byteLength > 0) {
          fullPagePng = Buffer.from(rendered);
          renderedPagesCount += 1;
          try {
            const sharpMod = await import("sharp");
            const meta = await sharpMod.default(fullPagePng).metadata();
            if (meta.width && meta.height) {
              fullPageDimensions = `${meta.width}x${meta.height}`;
              renderedDimensions.push(`p${pageNumber}:${fullPageDimensions}`);
            }
          } catch {
            // Dimension inspection is diagnostic only
          }
        }
      } catch (err) {
        renderErrorName = err instanceof Error ? err.name : "UnknownError";
        console.error("[resume-ocr] full-page PDF render failed", {
          stage: "page_render",
          pageNumber,
          errorName: renderErrorName,
        });
      }

      // 2. Also collect eligible embedded images as secondary recovery candidates for hybrid/low-res PDFs.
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
          .sort((a, b) => b.width * b.height - a.width * a.height);

        embeddedImageCount += eligible.length;

        for (const img of eligible.slice(0, MAX_EMBEDDED_IMAGES_PER_PAGE)) {
          embeddedPngs.push({
            buffer: Buffer.from(img.data),
            width: img.width,
            height: img.height,
          });
        }
      } catch (err) {
        embeddedErrorName = err instanceof Error ? err.name : "UnknownError";
        console.warn("[resume-ocr] embedded image extraction failed", {
          stage: "embedded_extract",
          pageNumber,
          errorName: embeddedErrorName,
        });
      }

      pages.push({
        pageNumber,
        fullPagePng,
        fullPageDimensions,
        embeddedPngs,
        renderErrorName,
        embeddedErrorName,
      });
    }
  } finally {
    if (ownedProxy) {
      await ownedProxy.loadingTask.destroy().catch(() => {});
    }
  }

  return { pages, renderedPagesCount, embeddedImageCount, renderedDimensions };
}

const OCR_RESUME_KEYWORDS =
  /\b(?:experience|education|skills|summary|profile|objective|projects|email|phone|contact|developer|engineer|designer|manager|analyst|director|consultant|technologies|university|location|designation|company|organization|designer|pakistan|islamabad|lahore|dubai|london)\b/gi;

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

  const lengthBonus = Math.min(22, alnum.length / 18);
  const wordBonus = Math.min(20, words.length * 0.65);
  const keywordBonus = Math.min(24, keywordHits * 4);
  const emailBonus = hasEmail ? 10 : 0;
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
 * Merges OCR text segments without exact/near-duplicate lines while preserving reading order.
 */
function mergeOcrSegments(primary: string, secondary: string): string {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const src of [primary, secondary]) {
    for (const rawLine of src.split(/\r?\n/)) {
      const cleaned = rawLine.replace(/\s+/g, " ").trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
    }
  }

  return out.join("\n").trim();
}

/**
 * Extracts text locally from scanned and hybrid PDFs using full-page `@napi-rs/canvas`
 * PDF rendering (preferring complete page renders over lone embedded images), secondary
 * embedded-image recovery, image preprocessing, rotation fallback, and self-hosted
 * Tesseract.js English OCR with confidence + text-quality scoring.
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
  const startedAt = Date.now();
  const pagesToScan = Math.max(
    0,
    Math.min(totalPages, options?.maxPages ?? MAX_OCR_PAGES)
  );
  const timeoutMs = options?.timeoutMs ?? OCR_TIMEOUT_MS;
  const deadline = startedAt + timeoutMs;

  const baseDiagnostics = (
    overrides?: Partial<PdfOcrDiagnostics>
  ): PdfOcrDiagnostics => ({
    stage: "init",
    pageCount: pagesToScan,
    embeddedImageCount: 0,
    renderedPagesCount: 0,
    renderedDimensions: [],
    averageConfidence: 0,
    ocrCharCount: 0,
    durationMs: Date.now() - startedAt,
    ...overrides,
  });

  if (pagesToScan === 0) {
    return {
      ok: false,
      reason: "NO_RASTER_IMAGES",
      pagesProcessed: 0,
      errorMessage: "No pages were found to scan in this PDF.",
      diagnostics: baseDiagnostics({ stage: "validate_pages" }),
    };
  }

  const assets = resolveLocalOcrAssets();
  if (!assets) {
    console.error("[resume-ocr] local OCR assets missing", {
      stage: "asset_resolution",
      pageCount: pagesToScan,
    });
    return {
      ok: false,
      reason: "OCR_ASSETS_MISSING",
      pagesProcessed: 0,
      errorMessage:
        "Local OCR language assets are unavailable in this runtime. Please upload a text-based PDF/DOCX or enter your details manually.",
      diagnostics: baseDiagnostics({ stage: "asset_resolution", errorName: "MissingOcrAssets" }),
    };
  }

  let candidateCollection: Awaited<ReturnType<typeof collectPageCandidatesFromPdf>>;
  try {
    candidateCollection = await collectPageCandidatesFromPdf(
      pdfBuffer,
      pagesToScan,
      options?.pdfProxy
    );
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error("[resume-ocr] page collection failed", {
      stage: "page_collection",
      pageCount: pagesToScan,
      errorName,
    });
    return {
      ok: false,
      reason: "OCR_ERROR",
      pagesProcessed: pagesToScan,
      errorMessage:
        "Could not render or extract images from this PDF for OCR. Please try a clearer PDF/DOCX or enter your details manually.",
      diagnostics: baseDiagnostics({ stage: "page_collection", errorName }),
    };
  }

  const { pages, renderedPagesCount, embeddedImageCount, renderedDimensions } =
    candidateCollection;

  const hasAnyUsableImage = pages.some(
    (p) => p.fullPagePng !== null || p.embeddedPngs.length > 0
  );
  if (!hasAnyUsableImage) {
    return {
      ok: false,
      reason: "NO_RASTER_IMAGES",
      pagesProcessed: pagesToScan,
      errorMessage:
        "This PDF does not contain extractable text or renderable page images. Please export a text-based PDF/DOCX or enter your details manually.",
      diagnostics: baseDiagnostics({
        stage: "no_images",
        renderedPagesCount,
        embeddedImageCount,
        renderedDimensions,
      }),
    };
  }

  // Fast blank-page guard: avoid spinning up Tesseract for 5+ seconds on pure solid-color/white pages.
  try {
    const sharpMod = await import("sharp");
    let anyNonBlank = false;
    for (const page of pages) {
      const probeBuf = page.fullPagePng ?? page.embeddedPngs[0]?.buffer ?? null;
      if (!probeBuf) continue;
      const stats = await sharpMod.default(probeBuf).grayscale().stats();
      const stdev = stats?.channels?.[0]?.stdev ?? 0;
      if (stdev >= 2.0) {
        anyNonBlank = true;
        break;
      }
    }
    if (!anyNonBlank) {
      const isNoEmbedded = embeddedImageCount === 0;
      console.info("[resume-ocr] blank page detected; skipping worker init", {
        stage: "blank_page_fast_exit",
        pageCount: pagesToScan,
        renderedPagesCount,
        embeddedImageCount,
        durationMs: Date.now() - startedAt,
      });
      return {
        ok: false,
        reason: isNoEmbedded ? "NO_RASTER_IMAGES" : "OCR_ERROR",
        pagesProcessed: pagesToScan,
        errorMessage: isNoEmbedded
          ? "This PDF appears blank or does not contain readable text. Please upload a valid PDF/DOCX resume or enter your details manually."
          : "Local OCR could not extract readable text from the scanned PDF images. Please upload a clearer scan, a text-based PDF/DOCX, or enter your details manually.",
        diagnostics: baseDiagnostics({
          stage: "blank_page_fast_exit",
          renderedPagesCount,
          embeddedImageCount,
          renderedDimensions,
        }),
      };
    }
  } catch {
    // Continue into OCR if image stats inspection is unavailable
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

  const recognizeBufferWithRetries = async (
    activeWorker: Worker,
    pngBuffer: Buffer,
    hasBudget: () => boolean
  ): Promise<{ text: string; confidence: number; score: number }> => {
    const prepared = await preprocessImageForOcr(pngBuffer);
    let best = await recognizeCandidate(activeWorker, prepared.primary);

    const needsRetry =
      best.confidence < 72 ||
      best.text.replace(/[^a-zA-Z0-9]/g, "").length < 40;

    if (needsRetry && prepared.thresholded && hasBudget()) {
      const retry = await recognizeCandidate(activeWorker, prepared.thresholded);
      if (retry.score > best.score) {
        best = retry;
      }
    }

    if (
      (best.confidence < 65 ||
        best.text.replace(/[^a-zA-Z0-9]/g, "").length < 30) &&
      prepared.inverted &&
      hasBudget()
    ) {
      const invertedRetry = await recognizeCandidate(activeWorker, prepared.inverted);
      if (invertedRetry.score > best.score) {
        best = invertedRetry;
      }
    }

    // Orientation fallback for sideways/upside-down scans lacking EXIF metadata
    const alphaWords = best.text
      .split(/\s+/)
      .filter((w) => /[a-zA-Z]{3,}/.test(w)).length;
    if (best.confidence < 52 && alphaWords < 6 && hasBudget()) {
      for (const angle of [90, 270, 180] as const) {
        if (!hasBudget()) break;
        const rotatedBuf = await rotateOcrBuffer(prepared.primary, angle);
        if (!rotatedBuf) continue;
        const rotResult = await recognizeCandidate(activeWorker, rotatedBuf);
        if (rotResult.score > best.score + 4) {
          best = rotResult;
          if (best.confidence >= 68) break;
        }
      }
    }

    return best;
  };

  let initFailed = false;
  let workerInitErrorName: string | undefined;

  const runWorkerRecognition = async (): Promise<{
    pageTexts: string[];
    confidences: number[];
    imagesProcessed: number;
  }> => {
    let createdWorker: Worker;
    try {
      createdWorker = await createWorker("eng", OEM.LSTM_ONLY, {
        langPath: assets.langPath,
        workerPath: assets.workerPath,
        corePath: assets.corePath,
        gzip: true,
        cacheMethod: "none",
        logger: () => {},
      });
    } catch (initErr) {
      initFailed = true;
      workerInitErrorName = initErr instanceof Error ? initErr.name : "UnknownError";
      console.error("[resume-ocr] Tesseract worker initialization failed", {
        stage: "worker_init",
        errorName: workerInitErrorName,
      });
      throw initErr;
    }

    if (timedOut) {
      await createdWorker.terminate().catch(() => {});
      return { pageTexts: [], confidences: [], imagesProcessed: 0 };
    }
    worker = createdWorker;

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });

    const pageTexts: string[] = [];
    const confidences: number[] = [];
    let imagesProcessed = 0;
    const hasBudget = () => !timedOut && Date.now() < deadline - 3500;

    for (const page of pages) {
      if (timedOut || Date.now() >= deadline - 1500) break;

      let best: { text: string; confidence: number; score: number } = {
        text: "",
        confidence: 0,
        score: -1,
      };

      // Primary path: OCR the complete rendered PDF page
      if (page.fullPagePng) {
        best = await recognizeBufferWithRetries(worker, page.fullPagePng, hasBudget);
        imagesProcessed += 1;
      }

      // Secondary recovery: if full-page render failed or scored weakly / missed text,
      // also evaluate large embedded image(s) and pick/merge the best readable output.
      const fullPageWeak =
        !page.fullPagePng ||
        best.confidence < 68 ||
        best.text.replace(/[^a-zA-Z0-9]/g, "").length < 60;

      if (fullPageWeak && page.embeddedPngs.length > 0 && hasBudget()) {
        for (const embedded of page.embeddedPngs) {
          if (!hasBudget()) break;
          const embRes = await recognizeBufferWithRetries(
            worker,
            embedded.buffer,
            hasBudget
          );
          imagesProcessed += 1;
          if (embRes.score > best.score + 5) {
            best = {
              text: best.text
                ? mergeOcrSegments(embRes.text, best.text)
                : embRes.text,
              confidence: embRes.confidence,
              score: embRes.score,
            };
          } else if (
            embRes.text &&
            embRes.confidence >= 50 &&
            embRes.text.length > best.text.length * 0.4
          ) {
            best = {
              text: mergeOcrSegments(best.text, embRes.text),
              confidence: Math.max(best.confidence, embRes.confidence),
              score: Math.max(best.score, embRes.score),
            };
          }
        }
      }

      if (best.text) {
        pageTexts.push(best.text);
        confidences.push(best.confidence);
      }
    }

    return { pageTexts, confidences, imagesProcessed };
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

    const { pageTexts, confidences, imagesProcessed } = await Promise.race([
      recognitionPromise,
      timeoutPromise,
    ]);

    const combinedText = pageTexts.join("\n").trim();
    const averageConfidence =
      confidences.length > 0
        ? Math.round(
            confidences.reduce((sum, val) => sum + val, 0) / confidences.length
          )
        : 0;

    const diagnostics = baseDiagnostics({
      stage: "ocr_complete",
      renderedPagesCount,
      embeddedImageCount,
      renderedDimensions,
      averageConfidence,
      ocrCharCount: combinedText.length,
    });
    console.info("[resume-ocr] completed", diagnostics);

    return {
      ok: true,
      text: combinedText,
      pagesProcessed: pagesToScan,
      imagesProcessed,
      renderedPagesCount,
      embeddedImageCount,
      averageConfidence,
      diagnostics,
    };
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    if (error instanceof Error && error.message === "OCR_TIMEOUT") {
      const diagnostics = baseDiagnostics({
        stage: "ocr_timeout",
        renderedPagesCount,
        embeddedImageCount,
        renderedDimensions,
        errorName: "TimeoutError",
      });
      console.error("[resume-ocr] timed out", diagnostics);
      return {
        ok: false,
        reason: "OCR_TIMEOUT",
        pagesProcessed: pagesToScan,
        errorMessage:
          "OCR took too long while reading this scanned PDF. Please upload a clearer 1–3 page scan, a text-based PDF/DOCX, or enter your details manually.",
        diagnostics,
      };
    }

    const diagnostics = baseDiagnostics({
      stage: initFailed ? "worker_init" : "recognition",
      renderedPagesCount,
      embeddedImageCount,
      renderedDimensions,
      errorName: workerInitErrorName ?? errorName,
    });
    console.error("[resume-ocr] failed", diagnostics);
    return {
      ok: false,
      reason: initFailed ? "OCR_WORKER_INIT_FAILED" : "OCR_ERROR",
      pagesProcessed: pagesToScan,
      errorMessage: initFailed
        ? "Local OCR engine could not initialize in this runtime. Please upload a text-based PDF/DOCX or enter your details manually."
        : "Local OCR could not read text from this scanned PDF. Please try a clearer PDF/DOCX or enter your details manually.",
      diagnostics,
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
