import type { UserProfileBundle } from "@/features/profile/profile.types";

export type SharingSection =
  | "qr-code"
  | "badge"
  | "virtual-background"
  | "email-signature";

export type QrStyle = "square" | "rounded" | "circle";

export type BadgeType = "badge" | "name_tag" | "square";

export type BadgeFieldToggles = {
  profilePhoto: boolean;
  name: boolean;
  jobTitle: boolean;
  company: boolean;
  location: boolean;
  qrCodeLogo: boolean;
  qrCode: boolean;
  socialMedia: boolean;
  callToAction: boolean;
};

export type VirtualBackgroundFieldToggles = {
  condensedView: boolean;
  qrCode: boolean;
  name: boolean;
  jobTitle: boolean;
  location: boolean;
  company: boolean;
  qrCodeLogo: boolean;
};

export type EmailSignatureFieldToggles = {
  name: boolean;
  jobTitle: boolean;
  company: boolean;
  phoneNumber: boolean;
  location: boolean;
  includeQrCode: boolean;
  website: boolean;
  socialMedia: boolean;
};

export type SharingConfig = {
  qrColor: string;
  qrStyle: QrStyle;
  qrLogoUrl: string | null;
  badgeType: BadgeType;
  badgeFields: BadgeFieldToggles;
  badgeCta: string;
  vbColor: string;
  vbFields: VirtualBackgroundFieldToggles;
  vbSource: "library" | "upload";
  vbImageUrl: string;
  sigAvatarUrl: string | null;
  sigBannerUrl: string | null;
  sigLinkUrl: string;
  sigFields: EmailSignatureFieldToggles;
  sigDisclaimer: string;
};

export const QR_COLOR_SWATCHES = [
  "#111827",
  "#335CFF",
  "#E11D48",
  "#7C3AED",
  "#0EA5E9",
  "#4B5563",
  "#F97316",
  "#10B981",
] as const;

export const VIRTUAL_BG_LIBRARY = [
  {
    id: "bg-1",
    label: "Modern Lounge",
    url: "/images/virtual-backgrounds/bg-1.png",
  },
  {
    id: "bg-2",
    label: "Bright Studio",
    url: "/images/virtual-backgrounds/bg-2.png",
  },
  {
    id: "bg-3",
    label: "Executive Lobby",
    url: "/images/virtual-backgrounds/bg-3.png",
  },
  {
    id: "bg-4",
    label: "Warm Daylight",
    url: "/images/virtual-backgrounds/bg-4.png",
  },
] as const;

export const DEFAULT_SHARING_CONFIG: SharingConfig = {
  qrColor: "#111827",
  qrStyle: "square",
  qrLogoUrl: null,
  badgeType: "badge",
  badgeFields: {
    profilePhoto: true,
    name: true,
    jobTitle: true,
    company: true,
    location: true,
    qrCodeLogo: true,
    qrCode: true,
    socialMedia: false,
    callToAction: true,
  },
  badgeCta: "Scan to connect",
  vbColor: "#335CFF",
  vbFields: {
    condensedView: true,
    qrCode: true,
    name: true,
    jobTitle: true,
    location: true,
    company: true,
    qrCodeLogo: true,
  },
  vbSource: "library",
  vbImageUrl: VIRTUAL_BG_LIBRARY[0].url,
  sigAvatarUrl: null,
  sigBannerUrl: null,
  sigLinkUrl: "",
  sigFields: {
    name: true,
    jobTitle: true,
    company: true,
    phoneNumber: true,
    location: false,
    includeQrCode: false,
    website: false,
    socialMedia: false,
  },
  sigDisclaimer: "",
};

export type ShareBlockedReason =
  | "none"
  | "incomplete"
  | "private"
  | "missing_slug"
  | "unavailable";

export type SharingWorkspaceBundle = {
  profile: UserProfileBundle;
  config: SharingConfig;
  publicProfileUrl: string;
  qrProfileUrl: string;
  sharingTableReady: boolean;
  canShare: boolean;
  shareBlockedReason: ShareBlockedReason;
};

export type SharingActionResult =
  | { ok: true; message: string }
  | { ok: false; formError: string };
