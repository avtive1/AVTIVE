import QRCode from "qrcode";
import type { QrStyle } from "./sharing.types";

export type QrRenderOptions = {
  value: string;
  size: number;
  color: string;
  style: QrStyle;
  logoUrl?: string | null;
  showDefaultLogo?: boolean;
  isCancelled?: () => boolean;
};

function isFinderPatternModule(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Generates an authentic high-error-correction (Level H) QR code on canvas supporting
 * square, rounded, and circle dot styles plus an optional center logo badge.
 */
export async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  options: QrRenderOptions
): Promise<void> {
  const {
    value,
    size,
    color,
    style,
    logoUrl,
    showDefaultLogo = true,
    isCancelled,
  } = options;
  if (isCancelled?.()) return;
  const qr = QRCode.create(value || "https://www.avtive.app", {
    errorCorrectionLevel: "H",
  });
  const modules = qr.modules;
  const count = modules.size;
  const margin = 3;
  const totalCells = count + margin * 2;
  const cellSize = size / totalCells;

  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, size, size);

  const effectiveLogo =
    logoUrl || (showDefaultLogo ? "/images/brand/diamond.svg" : null);
  const logoFraction = effectiveLogo ? 0.22 : 0;
  const centerStart = count / 2 - (count * logoFraction) / 2 - 0.6;
  const centerEnd = count / 2 + (count * logoFraction) / 2 + 0.6;

  ctx.fillStyle = color || "#111827";

  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!modules.get(row, col)) continue;

      // Clear center quiet zone behind optional logo
      if (
        effectiveLogo &&
        row >= centerStart &&
        row <= centerEnd &&
        col >= centerStart &&
        col <= centerEnd
      ) {
        continue;
      }

      const x = (col + margin) * cellSize;
      const y = (row + margin) * cellSize;
      const isFinder = isFinderPatternModule(row, col, count);

      if (style === "circle" && !isFinder) {
        ctx.beginPath();
        ctx.arc(
          x + cellSize / 2,
          y + cellSize / 2,
          cellSize * 0.43,
          0,
          Math.PI * 2
        );
        ctx.fill();
      } else if (style === "rounded" && !isFinder) {
        drawRoundedRect(
          ctx,
          x + cellSize * 0.06,
          y + cellSize * 0.06,
          cellSize * 0.88,
          cellSize * 0.88,
          cellSize * 0.34
        );
        ctx.fill();
      } else {
        ctx.fillRect(x, y, Math.ceil(cellSize), Math.ceil(cellSize));
      }
    }
  }

  if (effectiveLogo) {
    const img = await loadImageSafe(effectiveLogo);
    if (isCancelled?.()) return;
    const badgeSize = Math.round(size * 0.2);
    const badgeX = Math.round((size - badgeSize) / 2);
    const badgeY = Math.round((size - badgeSize) / 2);

    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, badgeSize * 0.22);
    ctx.fill();

    if (img) {
      const pad = Math.round(badgeSize * 0.14);
      const inner = badgeSize - pad * 2;
      ctx.save();
      drawRoundedRect(ctx, badgeX + pad, badgeY + pad, inner, inner, inner * 0.16);
      ctx.clip();
      ctx.drawImage(img, badgeX + pad, badgeY + pad, inner, inner);
      ctx.restore();
    }
  }
}

export async function renderQrToDataUrl(
  options: QrRenderOptions
): Promise<string> {
  const canvas = document.createElement("canvas");
  await renderQrToCanvas(canvas, options);
  return canvas.toDataURL("image/png");
}

export function triggerPngDownload(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
