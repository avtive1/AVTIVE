import type { PendingResumeDraft } from "./onboarding.types";

const LEGACY_DRAFT_STORAGE_KEY = "avtive_onboarding_resume_draft_v1";
const DRAFT_STORAGE_PREFIX = "avtive_onboarding_resume_draft_v2:";
const DRAFT_EVENT = "avtive-onboarding-resume-draft";

const cacheByKey = new Map<
  string,
  { raw: string; parsed: PendingResumeDraft | null }
>();

function keyForUser(userId: string): string {
  return `${DRAFT_STORAGE_PREFIX}${userId}`;
}

/**
 * Stores reviewed/pending extracted resume fields in browser sessionStorage strictly
 * namespaced per authenticated userId (mirrored with DB-backed onboarding_resume_drafts).
 */
export function savePendingResumeDraft(draft: PendingResumeDraft): void {
  if (typeof window === "undefined" || !draft.userId) return;
  try {
    const key = keyForUser(draft.userId);
    const serialized = JSON.stringify({
      ...draft,
      updatedAt: draft.updatedAt ?? new Date().toISOString(),
    });
    cacheByKey.set(key, { raw: serialized, parsed: draft });
    window.sessionStorage.setItem(key, serialized);
    // Clean up any legacy non-namespaced v1 key so no stale cross-account data persists
    window.sessionStorage.removeItem(LEGACY_DRAFT_STORAGE_KEY);
    window.dispatchEvent(new Event(DRAFT_EVENT));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

/**
 * Returns a referentially stable PendingResumeDraft snapshot for React's useSyncExternalStore.
 * Strictly isolated per userId and resilient to corrupt JSON (never returns stale cache).
 */
export function loadPendingResumeDraft(
  userId: string
): PendingResumeDraft | null {
  if (typeof window === "undefined" || !userId) return null;
  const key = keyForUser(userId);
  try {
    const raw =
      window.sessionStorage.getItem(key) ??
      window.sessionStorage.getItem(LEGACY_DRAFT_STORAGE_KEY);

    if (!raw) {
      cacheByKey.delete(key);
      return null;
    }

    const cached = cacheByKey.get(key);
    if (cached && cached.raw === raw) {
      return cached.parsed && cached.parsed.userId === userId
        ? cached.parsed
        : null;
    }

    const parsed = JSON.parse(raw) as PendingResumeDraft;
    if (!parsed || parsed.userId !== userId || !parsed.parsed) {
      cacheByKey.set(key, { raw, parsed: null });
      return null;
    }

    cacheByKey.set(key, { raw, parsed });
    return parsed;
  } catch {
    cacheByKey.delete(key);
    return null;
  }
}

/**
 * Clears pending onboarding drafts from sessionStorage (scoped to userId or all users on sign-out).
 */
export function clearPendingResumeDraft(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      const key = keyForUser(userId);
      cacheByKey.delete(key);
      window.sessionStorage.removeItem(key);
    } else {
      cacheByKey.clear();
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const k = window.sessionStorage.key(i);
        if (
          k &&
          (k.startsWith(DRAFT_STORAGE_PREFIX) || k === LEGACY_DRAFT_STORAGE_KEY)
        ) {
          toRemove.push(k);
        }
      }
      for (const k of toRemove) {
        window.sessionStorage.removeItem(k);
      }
    }
    window.sessionStorage.removeItem(LEGACY_DRAFT_STORAGE_KEY);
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
