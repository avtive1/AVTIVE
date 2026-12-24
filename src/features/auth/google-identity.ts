export const GOOGLE_GSI_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

export type GoogleNoncePair = {
  rawNonce: string;
  hashedNonce: string;
};

export type GoogleCredentialResponse = {
  credential?: string;
  select_by?: string;
  clientId?: string;
};

export type GooglePromptMomentNotification = {
  isDisplayMoment?: () => boolean;
  isDisplayed?: () => boolean;
  isNotDisplayed?: () => boolean;
  isSkippedMoment?: () => boolean;
  isDismissedMoment?: () => boolean;
  getNotDisplayedReason?: () => string;
  getSkippedReason?: () => string;
  getDismissedReason?: () => string;
};

export type GoogleIdConfiguration = {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  nonce?: string;
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
  use_fedcm_for_prompt?: boolean;
  ux_mode?: "popup" | "redirect";
  context?: "signin" | "signup" | "use";
};

export type GsiButtonConfiguration = {
  type?: "standard" | "icon";
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  text?: "signin_with" | "signup_with" | "continue_with" | "signin";
  shape?: "rectangular" | "pill" | "circle" | "square";
  logo_alignment?: "left" | "center";
  width?: number;
  locale?: string;
};

export type GoogleAccountsId = {
  initialize: (config: GoogleIdConfiguration) => void;
  renderButton: (parent: HTMLElement, options: GsiButtonConfiguration) => void;
  prompt?: (
    momentListener?: (notification: GooglePromptMomentNotification) => void
  ) => void;
  cancel?: () => void;
  disableAutoSelect?: () => void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

/**
 * Converts a byte array into a standard base64 string.
 */
function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Generates a cryptographically random raw nonce and its lowercase SHA-256
 * hex digest.
 * - Pass `hashedNonce` to Google Identity Services `initialize({ nonce })`.
 * - Pass `rawNonce` to Supabase `auth.signInWithIdToken({ nonce })`.
 */
export async function generateGoogleNoncePair(): Promise<GoogleNoncePair> {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues || !cryptoApi?.subtle) {
    throw new Error(
      "Secure Web Crypto API is unavailable in this browser context. Please use HTTPS."
    );
  }

  const randomBytes = new Uint8Array(32);
  cryptoApi.getRandomValues(randomBytes);
  const rawNonce = bytesToBase64(randomBytes);

  const encoded = new TextEncoder().encode(rawNonce);
  const hashBuffer = await cryptoApi.subtle.digest("SHA-256", encoded);
  const hashBytes = new Uint8Array(hashBuffer);
  let hashedNonce = "";
  for (let i = 0; i < hashBytes.length; i += 1) {
    hashedNonce += hashBytes[i].toString(16).padStart(2, "0");
  }

  return { rawNonce, hashedNonce };
}

/**
 * Clamps Google's rendered button width to the supported `[200, 400]` pixel range.
 */
export function getGoogleButtonWidth(containerWidth: number): number {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
    return 320;
  }
  return Math.max(200, Math.min(400, Math.floor(containerWidth)));
}
