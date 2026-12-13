import { createWorker, OEM, type Worker } from "tesseract.js";
import { resolveLocalOcrAssets } from "@/features/onboarding/resume-ocr";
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
    }
  | {
      ok: false;
      reason: "OCR_ASSETS_MISSING" | "OCR_TIMEOUT" | "OCR_EMPTY" | "OCR_ERROR";
      errorMessage: string;
    };

const CARD_OCR_TIMEOUT_MS = 20_000;

/**
 * Runs local self-hosted tesseract.js OCR on an uploaded business card image buffer
 * (PNG, JPEG, or WebP) without sending contact card photos to external APIs.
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

  const runOcr = async (): Promise<string> => {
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
    const result = await worker.recognize(imageBuffer);
    return (result?.data?.text ?? "").trim();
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

    const rawText = await Promise.race([ocrPromise, timeoutPromise]);
    if (!rawText || rawText.replace(/\s+/g, "").length < 3) {
      return {
        ok: false,
        reason: "OCR_EMPTY",
        errorMessage:
          "No readable text was detected on this image. Try a clearer, well-lit photo or enter the contact manually.",
      };
    }

    return {
      ok: true,
      card: parseBusinessCardText(rawText),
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
