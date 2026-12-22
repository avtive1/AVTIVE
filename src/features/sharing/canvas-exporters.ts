import type { CardPreviewData } from "@/features/cards/cards.types";
import {
  normalizeHttpUrl,
  normalizeSocialUrl,
} from "@/features/profile/profile.schemas";
import { renderQrToCanvas, triggerPngDownload } from "./qr-renderer";
import type { SharingConfig } from "./sharing.types";

function loadImage(src: string): Promise<HTMLImageElement | null> {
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

function roundRectPath(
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
 * Exports a high-resolution Event Badge PNG (`badge`, `name_tag`, or `square`) matching Pages 27, 29, 43.
 */
export async function exportEventBadgePng(
  card: CardPreviewData,
  config: SharingConfig,
  qrUrl: string
): Promise<string> {
  const canvas = document.createElement("canvas");
  const isVertical = config.badgeType === "badge";
  const isSquare = config.badgeType === "square";

  const width = isVertical ? 720 : isSquare ? 900 : 1080;
  const height = isVertical ? 1040 : isSquare ? 900 : 620;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const qrCanvas = document.createElement("canvas");
  if (config.badgeFields.qrCode) {
    await renderQrToCanvas(qrCanvas, {
      value: qrUrl,
      size: 380,
      color: config.qrColor,
      style: config.qrStyle,
      logoUrl: config.badgeFields.qrCodeLogo ? config.qrLogoUrl : null,
      showDefaultLogo: config.badgeFields.qrCodeLogo,
    });
  }

  const avatarImg =
    config.badgeFields.profilePhoto && card.avatarUrl
      ? await loadImage(card.avatarUrl)
      : null;

  if (isVertical) {
    // Top gradient QR banner (Page 27)
    const grad = ctx.createLinearGradient(0, 0, width, 620);
    grad.addColorStop(0, "#5B21B6");
    grad.addColorStop(0.55, "#86198F");
    grad.addColorStop(1, "#1E1B4B");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, 630);

    if (config.badgeFields.qrCode) {
      ctx.fillStyle = "#FFFFFF";
      roundRectPath(ctx, 160, 75, 400, 400, 28);
      ctx.fill();
      ctx.drawImage(qrCanvas, 170, 85, 380, 380);
    }

    if (config.badgeFields.callToAction && config.badgeCta.trim()) {
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 30px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(config.badgeCta.trim(), width / 2, 545);
    }

    // Bottom contact strip
    ctx.textAlign = "left";
    let textY = 720;
    if (config.badgeFields.name) {
      ctx.fillStyle = "#111827";
      ctx.font = "700 40px sans-serif";
      ctx.fillText(card.name || "Your Name", 56, textY);
      textY += 46;
    }
    const roleParts: string[] = [];
    if (config.badgeFields.jobTitle && card.title) roleParts.push(card.title);
    if (config.badgeFields.company && card.organization) {
      roleParts.push(card.organization);
    }
    if (roleParts.length > 0) {
      ctx.fillStyle = "#4B5563";
      ctx.font = "500 26px sans-serif";
      ctx.fillText(roleParts.join(" · "), 56, textY);
      textY += 54;
    }

    ctx.strokeStyle = "#E5E7EB";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(56, textY - 12);
    ctx.lineTo(width - 56, textY - 12);
    ctx.stroke();

    ctx.fillStyle = "#374151";
    ctx.font = "400 22px sans-serif";
    if (card.contact.email) {
      textY += 32;
      ctx.fillText(card.contact.email, 56, textY);
    }
    if (card.contact.phone) {
      textY += 34;
      ctx.fillText(`${card.contact.countryCode} ${card.contact.phone}`, 56, textY);
    }
    if (config.badgeFields.location && card.location) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#6B7280";
      ctx.font = "400 20px sans-serif";
      ctx.fillText(card.location, width - 56, 865);
      ctx.textAlign = "left";
    }
    if (config.badgeFields.socialMedia && card.socialLinks.length > 0) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#335CFF";
      ctx.font = "600 20px sans-serif";
      const socialLabel = card.socialLinks
        .slice(0, 4)
        .map((s) => s.platform.toUpperCase())
        .join(" · ");
      ctx.fillText(socialLabel, width - 56, 902);
      ctx.textAlign = "left";
    }

    if (config.badgeFields.profilePhoto) {
      const r = 56;
      const cx = width - 112;
      const cy = 725;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      if (avatarImg) {
        ctx.drawImage(avatarImg, cx - r, cy - r, r * 2, r * 2);
      } else {
        ctx.fillStyle = "#EEF2FF";
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.fillStyle = "#335CFF";
        ctx.font = "700 40px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText((card.name.charAt(0) || "A").toUpperCase(), cx, cy + 14);
      }
      ctx.restore();
    }
  } else {
    // Horizontal Name Tag (Page 29) & Square (Page 43)
    ctx.strokeStyle = "#E5E7EB";
    ctx.lineWidth = 3;
    roundRectPath(ctx, 16, 16, width - 32, height - 32, 32);
    ctx.stroke();

    let y = 96;
    if (config.badgeFields.profilePhoto) {
      const r = 64;
      const cx = 136;
      const cy = 140;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      if (avatarImg) {
        ctx.drawImage(avatarImg, cx - r, cy - r, r * 2, r * 2);
      } else {
        ctx.fillStyle = "#EEF2FF";
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.fillStyle = "#335CFF";
        ctx.font = "700 46px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText((card.name.charAt(0) || "A").toUpperCase(), cx, cy + 16);
      }
      ctx.restore();
      y = 260;
    }

    ctx.textAlign = "left";
    if (config.badgeFields.name) {
      ctx.fillStyle = "#111827";
      ctx.font = "700 44px sans-serif";
      ctx.fillText(card.name || "Your Name", 72, y);
      y += 46;
    }
    const roleParts: string[] = [];
    if (config.badgeFields.jobTitle && card.title) roleParts.push(card.title);
    if (config.badgeFields.company && card.organization) {
      roleParts.push(card.organization);
    }
    if (roleParts.length > 0) {
      ctx.fillStyle = "#4B5563";
      ctx.font = "500 26px sans-serif";
      ctx.fillText(roleParts.join(" · "), 72, y);
      y += 58;
    }

    ctx.fillStyle = "#374151";
    ctx.font = "400 24px sans-serif";
    if (card.contact.email) {
      ctx.fillText(card.contact.email, 72, y);
      y += 38;
    }
    if (card.contact.phone) {
      ctx.fillText(`${card.contact.countryCode} ${card.contact.phone}`, 72, y);
      y += 38;
    }
    if (config.badgeFields.location && card.location) {
      ctx.fillStyle = "#6B7280";
      ctx.font = "400 22px sans-serif";
      ctx.fillText(card.location, 72, height - 102);
    }
    if (config.badgeFields.socialMedia && card.socialLinks.length > 0) {
      ctx.fillStyle = "#335CFF";
      ctx.font = "600 20px sans-serif";
      const socialLabel = card.socialLinks
        .slice(0, 4)
        .map((s) => s.platform.toUpperCase())
        .join(" · ");
      ctx.fillText(socialLabel, 72, height - 62);
    }

    if (config.badgeFields.qrCode) {
      const qrSize = isSquare ? 310 : 320;
      const qrX = width - qrSize - 72;
      const qrY = 88;
      ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
      if (config.badgeFields.callToAction && config.badgeCta.trim()) {
        ctx.fillStyle = "#111827";
        ctx.font = "600 24px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(config.badgeCta.trim(), qrX + qrSize / 2, qrY + qrSize + 40);
      }
    }
  }

  const dataUrl = canvas.toDataURL("image/png");
  triggerPngDownload(
    dataUrl,
    `${card.usernameSlug || "avtive"}-${config.badgeType}.png`
  );
  return dataUrl;
}

/**
 * Exports a 1920x1080 16:9 Virtual Background PNG for Zoom/Meet/Teams (Pages 37 & 46).
 */
export async function exportVirtualBackgroundPng(
  card: CardPreviewData,
  config: SharingConfig,
  qrUrl: string
): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = 1920;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const bgImg = await loadImage(config.vbImageUrl);
  if (bgImg) {
    // Cover-crop 1920x1080
    const scale = Math.max(1920 / bgImg.width, 1080 / bgImg.height);
    const drawW = bgImg.width * scale;
    const drawH = bgImg.height * scale;
    ctx.drawImage(bgImg, (1920 - drawW) / 2, (1080 - drawH) / 2, drawW, drawH);
  } else {
    ctx.fillStyle = config.vbColor || "#1E293B";
    ctx.fillRect(0, 0, 1920, 1080);
  }

  // Subtle top accent bar
  ctx.fillStyle = config.vbColor || "#335CFF";
  ctx.fillRect(0, 0, 1920, 14);

  // Left identity overlay card
  const showText =
    config.vbFields.name ||
    config.vbFields.jobTitle ||
    config.vbFields.company ||
    config.vbFields.location;

  if (showText) {
    const pad = config.vbFields.condensedView ? 32 : 44;
    const cardW = config.vbFields.condensedView ? 560 : 660;
    const cardH = config.vbFields.condensedView ? 210 : 250;
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    roundRectPath(ctx, 72, 72, cardW, cardH, 24);
    ctx.fill();

    let ty = 72 + pad + 38;
    ctx.textAlign = "left";
    if (config.vbFields.name) {
      ctx.fillStyle = "#111827";
      ctx.font = "700 44px sans-serif";
      ctx.fillText(card.name || "Your Name", 72 + pad, ty);
      ty += 48;
    }
    if (config.vbFields.jobTitle && card.title) {
      ctx.fillStyle = "#374151";
      ctx.font = "600 28px sans-serif";
      ctx.fillText(card.title, 72 + pad, ty);
      ty += 40;
    }
    const metaLine: string[] = [];
    if (config.vbFields.company && card.organization) metaLine.push(card.organization);
    if (config.vbFields.location && card.location) metaLine.push(card.location);
    if (metaLine.length > 0) {
      ctx.fillStyle = "#6B7280";
      ctx.font = "500 24px sans-serif";
      ctx.fillText(metaLine.join(" · "), 72 + pad, ty);
    }
  }

  // Right scannable QR overlay
  if (config.vbFields.qrCode) {
    const qrCanvas = document.createElement("canvas");
    await renderQrToCanvas(qrCanvas, {
      value: qrUrl,
      size: 320,
      color: config.qrColor,
      style: config.qrStyle,
      logoUrl: config.vbFields.qrCodeLogo ? config.qrLogoUrl : null,
      showDefaultLogo: config.vbFields.qrCodeLogo,
    });

    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    roundRectPath(ctx, 1920 - 410, 72, 338, 392, 24);
    ctx.fill();
    ctx.drawImage(qrCanvas, 1920 - 392, 90, 302, 302);

    ctx.fillStyle = config.vbColor || "#335CFF";
    ctx.font = "600 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Connect with me", 1920 - 241, 434);
  }

  const dataUrl = canvas.toDataURL("image/png");
  triggerPngDownload(
    dataUrl,
    `${card.usernameSlug || "avtive"}-virtual-background.png`
  );
  return dataUrl;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeEmailHref(raw: string, fallback: string): string {
  const normalized = normalizeHttpUrl(raw);
  if (normalized) return normalized;
  const fallbackNorm = normalizeHttpUrl(fallback);
  return fallbackNorm || "https://www.avtive.app";
}

/**
 * Generates clean, table-based Gmail/Outlook-compatible HTML email signature markup (Page 50).
 */
export function buildEmailSignatureHtml(
  card: CardPreviewData,
  config: SharingConfig,
  profileUrl: string,
  qrDataUrl?: string
): string {
  const linkHref = sanitizeEmailHref(config.sigLinkUrl.trim() || profileUrl, profileUrl);
  const avatar = config.sigAvatarUrl || card.avatarUrl;
  const hasQr = Boolean(config.sigFields.includeQrCode && qrDataUrl);
  const totalCols = 2 + (avatar ? 1 : 0) + (hasQr ? 1 : 0);
  const rows: string[] = [];

  if (config.sigFields.phoneNumber && card.contact.phone) {
    rows.push(
      `<tr><td style="font-size:12px;color:#4B5563;padding-bottom:4px;">Tel: ${escapeHtml(`${card.contact.countryCode} ${card.contact.phone}`)}</td></tr>`
    );
  }
  if (card.contact.email) {
    rows.push(
      `<tr><td style="font-size:12px;color:#4B5563;padding-bottom:4px;">Email: <a href="mailto:${escapeHtml(card.contact.email)}" style="color:#335CFF;text-decoration:none;">${escapeHtml(card.contact.email)}</a></td></tr>`
    );
  }
  if (config.sigFields.website && (card.contact.website || linkHref)) {
    const safeWebsiteUrl = sanitizeEmailHref(card.contact.website || linkHref, linkHref);
    rows.push(
      `<tr><td style="font-size:12px;color:#4B5563;padding-bottom:4px;"><a href="${escapeHtml(safeWebsiteUrl)}" style="color:#335CFF;text-decoration:none;">${escapeHtml(safeWebsiteUrl)}</a></td></tr>`
    );
  }
  if (config.sigFields.location && (card.location || card.contact.address)) {
    rows.push(
      `<tr><td style="font-size:12px;color:#6B7280;">${escapeHtml(card.location || card.contact.address)}</td></tr>`
    );
  }

  const safeSocialAnchors = config.sigFields.socialMedia
    ? card.socialLinks
        .slice(0, 5)
        .map((s) => {
          const check = normalizeSocialUrl(s.platform, s.username);
          const href = check.ok ? check.url : normalizeHttpUrl(s.username);
          if (!href) return "";
          return `<a href="${escapeHtml(href)}" style="display:inline-block;margin-right:8px;font-size:11px;font-weight:600;color:#335CFF;text-decoration:none;text-transform:uppercase;">${escapeHtml(s.platform)}</a>`;
        })
        .filter(Boolean)
    : [];

  const socialHtml =
    safeSocialAnchors.length > 0
      ? `<div style="margin-top:8px;">${safeSocialAnchors.join("")}</div>`
      : "";

  const bannerHtml = config.sigBannerUrl
    ? `<tr><td colspan="${totalCols}" style="padding-top:10px;"><a href="${escapeHtml(linkHref)}"><img src="${escapeHtml(config.sigBannerUrl)}" alt="Signature banner" style="max-width:480px;height:auto;border-radius:8px;display:block;" /></a></td></tr>`
    : "";

  const disclaimerHtml = config.sigDisclaimer.trim()
    ? `<tr><td colspan="${totalCols}" style="padding-top:10px;font-size:10px;line-height:1.4;color:#9CA3AF;border-top:1px solid #E5E7EB;">${escapeHtml(config.sigDisclaimer.trim())}</td></tr>`
    : "";

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#111827;max-width:520px;border:1px solid #E5E7EB;border-radius:12px;padding:14px;background:#FFFFFF;">
  <tr>
    <td style="vertical-align:top;padding-right:16px;border-right:1px solid #E5E7EB;">
      ${config.sigFields.name ? `<div style="font-size:15px;font-weight:700;color:#111827;"><a href="${escapeHtml(linkHref)}" style="color:#111827;text-decoration:none;">${escapeHtml(card.name || "Your Name")}</a></div>` : ""}
      ${config.sigFields.jobTitle && card.title ? `<div style="font-size:12px;color:#4B5563;margin-top:2px;">${escapeHtml(card.title)}</div>` : ""}
      ${config.sigFields.company && card.organization ? `<div style="font-size:12px;font-weight:600;color:#335CFF;margin-top:4px;">${escapeHtml(card.organization)}</div>` : ""}
      ${socialHtml}
    </td>
    <td style="vertical-align:top;padding-left:16px;padding-right:12px;">
      <table cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>
    </td>
    ${
      avatar
        ? `<td style="vertical-align:middle;"><img src="${escapeHtml(avatar)}" alt="${escapeHtml(card.name)}" width="56" height="56" style="border-radius:9999px;object-fit:cover;display:block;" /></td>`
        : ""
    }
    ${
      config.sigFields.includeQrCode && qrDataUrl
        ? `<td style="vertical-align:middle;padding-left:10px;"><img src="${qrDataUrl}" alt="QR Code" width="64" height="64" style="display:block;" /></td>`
        : ""
    }
  </tr>
  ${bannerHtml}
  ${disclaimerHtml}
</table>`;
}
