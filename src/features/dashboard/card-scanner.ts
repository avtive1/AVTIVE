import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import { resolveLocalOcrAssets } from "@/features/onboarding/resume-ocr";
import {
  preprocessImageForOcr,
  rotateOcrBuffer,
} from "@/lib/ocr/preprocess-image";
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

const CARD_OCR_TIMEOUT_MS = 32_000;
const LOW_CONFIDENCE_RETRY_THRESHOLD = 72;
const ROTATION_RETRY_CONFIDENCE_THRESHOLD = 48;
const LOW_CONFIDENCE_WARNING_THRESHOLD = 65;

function scoreCandidate(text: string, confidence: number): number {
  const cleanLen = text.replace(/\s+/g, "").length;
  if (cleanLen < 3) return -1;
  const parsed = parseBusinessCardText(text);
  let fieldBonus = 0;
  if (parsed.email) fieldBonus += 18;
  if (parsed.phone) fieldBonus += 16;
  if (parsed.name) fieldBonus += 12;
  if (parsed.title) fieldBonus += 8;
  if (parsed.company) fieldBonus += 8;
  if (parsed.website) fieldBonus += 8;
  if (parsed.address) fieldBonus += 6;
  return confidence + fieldBonus + Math.min(cleanLen / 20, 8);
}

/**
 * Runs local self-hosted tesseract.js OCR on an uploaded business card image buffer
 * (PNG, JPEG, or WebP) with EXIF rotation, dark-card auto-inversion, quiet-zone padding,
 * grayscale contrast normalization, sharpening, multi-PSM (`AUTO` + `SPARSE_TEXT`) passes,
 * threshold/rotation fallback retries, and structured-field candidate scoring.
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
        "Local OCR engine is unavailable. Please enter contact details manually.",
    };
  }

  const timeoutMs = options?.timeoutMs ?? CARD_OCR_TIMEOUT_MS;
  const startedAt = Date.now();
  let worker: Worker | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;

  const hasBudget = () => !timedOut && Date.now() - startedAt < timeoutMs - 2500;

  const runOcr = async (): Promise<{
    text: string;
    confidence: number;
    card: ExtractedBusinessCard;
  }> => {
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
    let bestScore = scoreCandidate(bestText, bestConfidence);

    const consider = (text: string, confidence: number) => {
      const score = scoreCandidate(text, confidence);
      if (score > bestScore + 2) {
        bestText = text;
        bestConfidence = confidence;
        bestScore = score;
      }
    };

    // Pass 2: SPARSE_TEXT excels on modern corner-aligned / multi-column business cards
    if (hasBudget() && bestConfidence < LOW_CONFIDENCE_RETRY_THRESHOLD) {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const sparse = await worker.recognize(prepared.primary);
      consider(
        (sparse?.data?.text ?? "").trim(),
        typeof sparse?.data?.confidence === "number" ? sparse.data.confidence : 0
      );
      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    }

    // Pass 3: High-contrast thresholded copy for low-contrast / textured cards
    if (
      hasBudget() &&
      prepared.thresholded &&
      (bestConfidence < LOW_CONFIDENCE_RETRY_THRESHOLD ||
        bestText.replace(/\s+/g, "").length < 20)
    ) {
      const second = await worker.recognize(prepared.thresholded);
      consider(
        (second?.data?.text ?? "").trim(),
        typeof second?.data?.confidence === "number" ? second.data.confidence : 0
      );
    }

    // Pass 4: Alternate polarity for dark/mixed-tone cards
    if (
      hasBudget() &&
      prepared.inverted &&
      bestConfidence < LOW_CONFIDENCE_RETRY_THRESHOLD
    ) {
      const inv = await worker.recognize(prepared.inverted);
      consider(
        (inv?.data?.text ?? "").trim(),
        typeof inv?.data?.confidence === "number" ? inv.data.confidence : 0
      );
    }

    // Pass 5: Sideways card fallback when EXIF orientation was stripped
    if (
      hasBudget() &&
      prepared.preprocessed &&
      (bestConfidence < ROTATION_RETRY_CONFIDENCE_THRESHOLD ||
        bestText.replace(/\s+/g, "").length < 12)
    ) {
      for (const angle of [90, 270] as const) {
        if (!hasBudget()) break;
        const rotated = await rotateOcrBuffer(prepared.primary, angle);
        if (!rotated) continue;
        const res = await worker.recognize(rotated);
        consider(
          (res?.data?.text ?? "").trim(),
          typeof res?.data?.confidence === "number" ? res.data.confidence : 0
        );
        if (bestConfidence >= 65 && bestText.replace(/\s+/g, "").length >= 25) {
          break;
        }
      }
    }

    const roundedConfidence = Math.round(bestConfidence);
    const parsedCard = parseBusinessCardText(bestText);

    return {
      text: bestText,
      confidence: roundedConfidence,
      card: parsedCard,
    };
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

    const { text: rawText, confidence, card } = await Promise.race([
      ocrPromise,
      timeoutPromise,
    ]);
    if (!rawText || rawText.replace(/\s+/g, "").length < 3) {
      return {
        ok: false,
        reason: "OCR_EMPTY",
        errorMessage:
          "No readable text detected. Try a clearer photo or enter details manually.",
      };
    }

    const lowConfidenceWarning =
      confidence > 0 && confidence < LOW_CONFIDENCE_WARNING_THRESHOLD
        ? `Low scan confidence (${confidence}%). Please review highlighted fields before saving.`
        : null;

    return {
      ok: true,
      card,
      confidence,
      lowConfidenceWarning,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "OCR_TIMEOUT") {
      return {
        ok: false,
        reason: "OCR_TIMEOUT",
        errorMessage:
          "Card scanning timed out. Try a clearer image or enter details manually.",
      };
    }

    return {
      ok: false,
      reason: "OCR_ERROR",
      errorMessage:
        "Could not read this image. Try JPG, PNG, or WebP, or enter details manually.",
    };
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    if (worker) {
      await (worker as Worker).terminate().catch(() => {});
    }
  }
}
