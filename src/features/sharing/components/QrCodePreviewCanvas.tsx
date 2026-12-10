"use client";

import { useEffect, useRef } from "react";
import { renderQrToCanvas } from "../qr-renderer";
import type { QrStyle } from "../sharing.types";

type QrCodePreviewCanvasProps = {
  value: string;
  size?: number;
  color: string;
  style: QrStyle;
  logoUrl?: string | null;
  showDefaultLogo?: boolean;
  className?: string;
};

/**
 * Renders a live scannable Level-H QR code on canvas matching the user's URL, color, style, and logo.
 */
export function QrCodePreviewCanvas({
  value,
  size = 240,
  color,
  style,
  logoUrl,
  showDefaultLogo = true,
  className = "",
}: QrCodePreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    void renderQrToCanvas(canvas, {
      value,
      size: size * 2,
      color,
      style,
      logoUrl,
      showDefaultLogo,
    }).then(() => {
      if (!active) return;
    });
    return () => {
      active = false;
    };
  }, [value, size, color, style, logoUrl, showDefaultLogo]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={`QR code for ${value}`}
      style={{ width: size, height: size }}
      className={`block rounded-xl bg-white ${className}`}
    />
  );
}
