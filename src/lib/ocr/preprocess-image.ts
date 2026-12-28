export type PreprocessedOcrImages = {
  primary: Buffer;
  thresholded: Buffer | null;
  preprocessed: boolean;
};

const TARGET_MIN_WIDTH = 1200;
const TARGET_MAX_WIDTH = 2400;

/**
 * Prepares uploaded business-card photos or scanned PDF raster images for local
 * Tesseract.js OCR:
 * - Applies EXIF orientation correction (`.rotate()`) for sideways mobile photos.
 * - Normalizes resolution into Tesseract's sweet spot (1200–2400px wide) without distortion.
 * - Converts to grayscale, stretches contrast (`.normalize()`), and sharpens text edges.
 * - Generates an optional high-contrast thresholded copy for low-confidence fallback retries.
 *
 * Loads `sharp` dynamically and fails open to the original buffer if unavailable.
 */
export async function preprocessImageForOcr(
  inputBuffer: Buffer
): Promise<PreprocessedOcrImages> {
  try {
    const sharpModule = await import("sharp");
    const sharp = sharpModule.default;
    const rotated = sharp(inputBuffer, { failOn: "none" }).rotate();
    const meta = await rotated.metadata();
    const sourceWidth = meta.width ?? 0;

    let base = rotated.clone();
    if (sourceWidth > 0 && sourceWidth < TARGET_MIN_WIDTH) {
      base = base.resize({
        width: TARGET_MIN_WIDTH,
        withoutEnlargement: false,
        fit: "inside",
      });
    } else if (sourceWidth > TARGET_MAX_WIDTH) {
      base = base.resize({
        width: TARGET_MAX_WIDTH,
        withoutEnlargement: true,
        fit: "inside",
      });
    }

    const gray = base.grayscale().normalize();

    const [primary, thresholded] = await Promise.all([
      gray.clone().sharpen().png({ compressionLevel: 6 }).toBuffer(),
      gray.clone().median(3).threshold(155).png({ compressionLevel: 6 }).toBuffer(),
    ]);

    return {
      primary,
      thresholded,
      preprocessed: true,
    };
  } catch {
    return {
      primary: inputBuffer,
      thresholded: null,
      preprocessed: false,
    };
  }
}
