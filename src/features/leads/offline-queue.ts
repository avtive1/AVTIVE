import type { PublicLeadSource } from "./leads.types";

const STORAGE_KEY = "avtive.offlineLeadQueue.v1";
const QUEUE_CHANGE_EVENT = "avtive:offline-lead-queue-change";

export function subscribeOfflineLeadQueue(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(QUEUE_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(QUEUE_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export type QueuedLeadSubmission = {
  clientSubmissionId: string;
  slug: string;
  source: PublicLeadSource;
  visitorName: string;
  visitorEmail: string;
  visitorPhone: string;
  location: string;
  customFields: Record<string, string>;
  communicationConsent: boolean;
  submittedOfflineAt: string;
};

export type OfflineFlushResult = {
  syncedIds: string[];
  duplicateIds: string[];
  failedIds: string[];
  remainingCount: number;
};

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function createClientSubmissionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `lead-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function readOfflineLeadQueue(slug?: string): QueuedLeadSubmission[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter(
      (item): item is QueuedLeadSubmission =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Record<string, unknown>).clientSubmissionId === "string" &&
        typeof (item as Record<string, unknown>).slug === "string"
    );
    return slug ? items.filter((item) => item.slug === slug) : items;
  } catch {
    return [];
  }
}

function writeOfflineLeadQueue(items: QueuedLeadSubmission[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    if (typeof window.dispatchEvent === "function" && typeof Event === "function") {
      window.dispatchEvent(new Event(QUEUE_CHANGE_EVENT));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function enqueueOfflineLead(entry: QueuedLeadSubmission): QueuedLeadSubmission[] {
  const existing = readOfflineLeadQueue();
  if (existing.some((item) => item.clientSubmissionId === entry.clientSubmissionId)) {
    return existing;
  }
  const next = [...existing, entry];
  writeOfflineLeadQueue(next);
  return next;
}

export function removeQueuedLead(clientSubmissionId: string): QueuedLeadSubmission[] {
  const next = readOfflineLeadQueue().filter(
    (item) => item.clientSubmissionId !== clientSubmissionId
  );
  writeOfflineLeadQueue(next);
  return next;
}

const inflightFlushes = new Map<string, Promise<OfflineFlushResult>>();

/**
 * Synchronizes queued offline lead submissions once connectivity returns.
 * Deduplicates concurrent flushes per slug and on the server via `clientSubmissionId`;
 * never deletes entries unless the server confirms `created` (201), `duplicate` (200),
 * or permanent client error (400/403/404).
 */
export async function flushOfflineLeadQueue(
  slug?: string,
  fetchImpl: typeof fetch = fetch
): Promise<OfflineFlushResult> {
  const lockKey = slug ?? "__all__";
  const existingFlush = inflightFlushes.get(lockKey);
  if (existingFlush && fetchImpl === fetch) {
    return existingFlush;
  }

  const run = (async (): Promise<OfflineFlushResult> => {
    const allQueued = readOfflineLeadQueue();
    const targets = slug
      ? allQueued.filter((item) => item.slug === slug)
      : allQueued;

    const syncedIds: string[] = [];
    const duplicateIds: string[] = [];
    const failedIds: string[] = [];
    const removableIds = new Set<string>();

    for (const item of targets) {
      try {
        const response = await fetchImpl("/api/public/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });

        if (response.status === 201) {
          syncedIds.push(item.clientSubmissionId);
          removableIds.add(item.clientSubmissionId);
        } else if (response.status === 200) {
          duplicateIds.push(item.clientSubmissionId);
          removableIds.add(item.clientSubmissionId);
        } else if (
          response.status === 400 ||
          response.status === 403 ||
          response.status === 404
        ) {
          failedIds.push(item.clientSubmissionId);
          removableIds.add(item.clientSubmissionId);
        } else {
          // Keep in queue for transient 429 / 5xx errors
          failedIds.push(item.clientSubmissionId);
        }
      } catch {
        failedIds.push(item.clientSubmissionId);
      }
    }

    const latestQueued = readOfflineLeadQueue();
    const remaining = latestQueued.filter(
      (item) => !removableIds.has(item.clientSubmissionId)
    );
    writeOfflineLeadQueue(remaining);

    return {
      syncedIds,
      duplicateIds,
      failedIds,
      remainingCount: slug
        ? remaining.filter((item) => item.slug === slug).length
        : remaining.length,
    };
  })();

  if (fetchImpl === fetch) {
    inflightFlushes.set(lockKey, run);
  }
  try {
    return await run;
  } finally {
    if (inflightFlushes.get(lockKey) === run) {
      inflightFlushes.delete(lockKey);
    }
  }
}
