export type PreprocessedOcrImages = {
  primary: Buffer;
  thresholded: Buffer | null;
  inverted: Buffer | null;
  isDarkBackground: boolean;
  preprocessed: boolean;
};

const TARGET_MIN_WIDTH = 1200;
const TARGET_MAX_WIDTH = 2400;
const QUIET_ZONE_PX = 36;
const DARK_CARD_MEAN_THRESHOLD = 115;

/**
 * Prepares uploaded business-card photos or scanned PDF raster images for local
 * Tesseract.js OCR:
 * - Applies EXIF orientation correction (`.rotate()`) for sideways mobile photos.
 * - Normalizes resolution into Tesseract's sweet spot (1200–2400px wide) without distortion.
 * - Adds a white quiet-zone border so text near card edges is never clipped.
 * - Detects dark-background cards (light text on black/navy) and generates an inverted copy.
 * - Converts to grayscale, stretches contrast (`.normalize()`), and sharpens text edges.
 * - Generates a high-contrast thresholded copy for low-confidence fallback retries.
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

    const grayBase = base.grayscale();
    const stats = await grayBase.clone().stats().catch(() => null);
    const meanLuminance = stats?.channels?.[0]?.mean ?? 200;
    const isDarkBackground = meanLuminance < DARK_CARD_MEAN_THRESHOLD;

    const normalized = grayBase
      .normalize()
      .extend({
        top: QUIET_ZONE_PX,
        bottom: QUIET_ZONE_PX,
        left: QUIET_ZONE_PX,
        right: QUIET_ZONE_PX,
        background: isDarkBackground
          ? { r: 16, g: 16, b: 16 }
          : { r: 255, g: 255, b: 255 },
      });

    const invertedSource = normalized.clone().negate({ alpha: false });

    const [primary, thresholded, inverted] = await Promise.all([
      (isDarkBackground ? invertedSource : normalized)
        .clone()
        .sharpen()
        .png({ compressionLevel: 6 })
        .toBuffer(),
      (isDarkBackground ? invertedSource : normalized)
        .clone()
        .median(3)
        .threshold(150)
        .png({ compressionLevel: 6 })
        .toBuffer(),
      isDarkBackground
        ? normalized.clone().sharpen().png({ compressionLevel: 6 }).toBuffer()
        : Promise.resolve(null),
    ]);

    return {
      primary,
      thresholded,
      inverted,
      isDarkBackground,
      preprocessed: true,
    };
  } catch {
    return {
      primary: inputBuffer,
      thresholded: null,
      inverted: null,
      isDarkBackground: false,
      preprocessed: false,
    };
  }
}

/**
 * Rotates an already-preprocessed OCR buffer by 90°, 180°, or 270° for cards
 * whose EXIF orientation metadata was stripped (e.g. screenshots or messaging apps).
 */
export async function rotateOcrBuffer(
  buffer: Buffer,
  angle: 90 | 180 | 270
): Promise<Buffer | null> {
  try {
    const sharpModule = await import("sharp");
    const sharp = sharpModule.default;
    return await sharp(buffer, { failOn: "none" })
      .rotate(angle)
      .png({ compressionLevel: 6 })
      .toBuffer();
  } catch {
    return null;
  }
}
