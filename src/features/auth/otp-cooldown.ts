"use client";

export const OTP_RESEND_COOLDOWN_SECONDS = 60;
const COOLDOWN_KEY_PREFIX = "avtive_otp_resend_until:";

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function cooldownStorageKey(email: string): string {
  return `${COOLDOWN_KEY_PREFIX}${email.trim().toLowerCase()}`;
}

function getAvailableStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    window.localStorage.setItem("__avtive_probe", "1");
    window.localStorage.removeItem("__avtive_probe");
    return window.localStorage;
  } catch {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  }
}

export function readOtpCooldownUntil(email: string): number {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 0;
  const storage = getAvailableStorage();
  if (!storage) return 0;
  try {
    const raw = storage.getItem(cooldownStorageKey(normalized));
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getRemainingOtpCooldownSeconds(
  email: string,
  nowMs = Date.now()
): number {
  const until = readOtpCooldownUntil(email);
  if (!until || until <= nowMs) return 0;
  return Math.max(0, Math.ceil((until - nowMs) / 1000));
}

export function startOtpResendCooldown(
  email: string,
  seconds = OTP_RESEND_COOLDOWN_SECONDS,
  nowMs = Date.now()
): number {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 0;
  const until = nowMs + seconds * 1000;
  const storage = getAvailableStorage();
  if (storage) {
    try {
      storage.setItem(cooldownStorageKey(normalized), String(until));
    } catch {
      // Ignore storage quota / privacy restrictions
    }
  }
  notifyListeners();
  return until;
}

export function clearOtpResendCooldown(email: string): void {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  const storage = getAvailableStorage();
  if (storage) {
    try {
      storage.removeItem(cooldownStorageKey(normalized));
    } catch {
      // Ignore storage errors
    }
  }
  notifyListeners();
}

/**
 * External store subscriber for React `useSyncExternalStore` that ticks once
 * per second in the browser and immediately reacts to cooldown updates or
 * cross-tab storage changes.
 */
export function subscribeOtpCooldown(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  const timer =
    typeof window !== "undefined"
      ? window.setInterval(onStoreChange, 1000)
      : null;
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(COOLDOWN_KEY_PREFIX)) {
      onStoreChange();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }

  return () => {
    listeners.delete(onStoreChange);
    if (timer !== null) {
      window.clearInterval(timer);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}
