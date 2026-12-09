import type { PendingResumeDraft } from "./onboarding.types";

const DRAFT_STORAGE_KEY = "avtive_onboarding_resume_draft_v1";
const DRAFT_EVENT = "avtive-onboarding-resume-draft";

let lastRaw: string | null = null;
let lastParsed: PendingResumeDraft | null = null;

/**
 * Stores reviewed/pending extracted resume fields in sessionStorage scoped to userId.
 */
export function savePendingResumeDraft(draft: PendingResumeDraft): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(draft);
    lastRaw = serialized;
    lastParsed = draft;
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(DRAFT_EVENT));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

/**
 * Returns a referentially stable PendingResumeDraft snapshot for React's useSyncExternalStore.
 */
export function loadPendingResumeDraft(
  userId: string
): PendingResumeDraft | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      lastRaw = null;
      lastParsed = null;
      return null;
    }

    if (raw !== lastRaw) {
      lastRaw = raw;
      lastParsed = JSON.parse(raw) as PendingResumeDraft;
    }

    if (!lastParsed || lastParsed.userId !== userId || !lastParsed.parsed) {
      return null;
    }
    return lastParsed;
  } catch {
    return null;
  }
}

export function clearPendingResumeDraft(): void {
  if (typeof window === "undefined") return;
  try {
    lastRaw = null;
    lastParsed = null;
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    window.dispatchEvent(new Event(DRAFT_EVENT));
  } catch {
    // Ignore storage removal errors cleanly.
  }
}

export function subscribePendingResumeDraft(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener(DRAFT_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(DRAFT_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}
