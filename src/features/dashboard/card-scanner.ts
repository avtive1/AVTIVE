import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import { resolveLocalOcrAssets } from "@/features/onboarding/resume-ocr";
import { preprocessImageForOcr } from "@/lib/ocr/preprocess-image";
import {
  buildCardScanDedupeKey,
  extractAvtiveSlug,
  extractAvtiveSlugFromUrl,
  normalizeEmail,
  normalizeHandle,
  normalizePhone,
  normalizeWebsiteUrl,
  parseBusinessCardText,
  type CardMatchApiResponse,
  type ExternalContactSummary,
  type ExtractedBusinessCard,
  type PlatformMatchedProfile,
} from "./card-scanner.helpers";

export {
  buildCardScanDedupeKey,
  extractAvtiveSlug,
  extractAvtiveSlugFromUrl,
  normalizeEmail,
  normalizeHandle,
  normalizePhone,
  normalizeWebsiteUrl,
  parseBusinessCardText,
  type CardMatchApiResponse,
  type ExternalContactSummary,
  type ExtractedBusinessCard,
  type PlatformMatchedProfile,
};

export type CardOcrScanResult =
  | {
      ok: true;
      card: ExtractedBusinessCard;
      confidence: number;
      lowConfidenceWarning: string | null;
    }
  | {
      ok: false;
      reason: "OCR_ASSETS_MISSING" | "OCR_TIMEOUT" | "OCR_EMPTY" | "OCR_ERROR";
      errorMessage: string;
    };

const CARD_OCR_TIMEOUT_MS = 25_000;
const LOW_CONFIDENCE_RETRY_THRESHOLD = 60;
const LOW_CONFIDENCE_WARNING_THRESHOLD = 65;

/**
 * Runs local self-hosted tesseract.js OCR on an uploaded business card image buffer
 * (PNG, JPEG, or WebP) with EXIF rotation, grayscale contrast normalization,
 * sharpening, confidence scoring, and a high-contrast retry pass for difficult cards.
 */
export async function scanBusinessCardImageBuffer(
  imageBuffer: Buffer,
  options?: { timeoutMs?: number }
): Promise<CardOcrScanResult> {
  const assets = resolveLocalOcrAssets();
  if (!assets) {
    return {
      ok: false,
      reason: "OCR_ASSETS_MISSING",
      errorMessage:
        "Local OCR engine assets are unavailable in this runtime. You can still enter the contact details manually below.",
    };
  }

  const timeoutMs = options?.timeoutMs ?? CARD_OCR_TIMEOUT_MS;
  let worker: Worker | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;

  const runOcr = async (): Promise<{ text: string; confidence: number }> => {
    const prepared = await preprocessImageForOcr(imageBuffer);
    if (timedOut) {
      throw new Error("OCR_TIMEOUT");
    }

    const createdWorker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: assets.langPath,
      workerPath: assets.workerPath,
      gzip: true,
      cacheMethod: "none",
      logger: () => {},
    });
    if (timedOut) {
      await createdWorker.terminate().catch(() => {});
      throw new Error("OCR_TIMEOUT");
    }
    worker = createdWorker;

    await worker.setParameters({
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
      tessedit_pageseg_mode: PSM.AUTO,
    });

    const first = await worker.recognize(prepared.primary);
    let bestText = (first?.data?.text ?? "").trim();
    let bestConfidence =
      typeof first?.data?.confidence === "number" ? first.data.confidence : 0;

    // Retry with high-contrast thresholded copy when initial confidence or text yield is weak
    if (
      !timedOut &&
      prepared.thresholded &&
      (bestConfidence < LOW_CONFIDENCE_RETRY_THRESHOLD ||
        bestText.replace(/\s+/g, "").length < 15)
    ) {
      const second = await worker.recognize(prepared.thresholded);
      const secondText = (second?.data?.text ?? "").trim();
      const secondConfidence =
        typeof second?.data?.confidence === "number" ? second.data.confidence : 0;

      if (
        secondText.replace(/\s+/g, "").length >= 3 &&
        (bestText.replace(/\s+/g, "").length < 3 ||
          secondConfidence > bestConfidence + 5)
      ) {
        bestText = secondText;
        bestConfidence = secondConfidence;
      }
    }

    return { text: bestText, confidence: Math.round(bestConfidence) };
  };

  try {
    const ocrPromise = runOcr();
    ocrPromise.catch(() => {});

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        reject(new Error("OCR_TIMEOUT"));
      }, timeoutMs);
    });

    const { text: rawText, confidence } = await Promise.race([
      ocrPromise,
      timeoutPromise,
    ]);
    if (!rawText || rawText.replace(/\s+/g, "").length < 3) {
      return {
        ok: false,
        reason: "OCR_EMPTY",
        errorMessage:
          "No readable text was detected on this image. Try a clearer, well-lit photo or enter the contact manually.",
      };
    }

    const lowConfidenceWarning =
      confidence > 0 && confidence < LOW_CONFIDENCE_WARNING_THRESHOLD
        ? `Scan confidence is low (${confidence}%). Please review and correct the extracted fields carefully before saving.`
        : null;

    return {
      ok: true,
      card: parseBusinessCardText(rawText),
      confidence,
      lowConfidenceWarning,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "OCR_TIMEOUT") {
      return {
        ok: false,
        reason: "OCR_TIMEOUT",
        errorMessage:
          "Card scanning timed out. Please retry with a smaller or clearer image, or enter the contact manually.",
      };
    }

    return {
      ok: false,
      reason: "OCR_ERROR",
      errorMessage:
        "Could not read text from this image. Try another photo (JPG/PNG/WebP) or enter details manually.",
    };
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    if (worker) {
      await (worker as Worker).terminate().catch(() => {});
    }
  }
}
