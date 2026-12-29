import type { PublicLeadSource } from "./leads.types";
import {
  deleteIdbLead,
  getAllIdbLeads,
  LEADS_STORE,
  putIdbRecord,
  type OfflineSyncStatus,
} from "./offline-idb";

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
  syncStatus?: OfflineSyncStatus;
  retryCount?: number;
  lastError?: string | null;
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
  const enriched: QueuedLeadSubmission = {
    ...entry,
    syncStatus: entry.syncStatus ?? "pending_sync",
    retryCount: entry.retryCount ?? 0,
    lastError: entry.lastError ?? null,
  };
  const next = [...existing, enriched];
  writeOfflineLeadQueue(next);
  void putIdbRecord(LEADS_STORE, enriched);
  return next;
}

export function removeQueuedLead(clientSubmissionId: string): QueuedLeadSubmission[] {
  const next = readOfflineLeadQueue().filter(
    (item) => item.clientSubmissionId !== clientSubmissionId
  );
  writeOfflineLeadQueue(next);
  void deleteIdbLead(clientSubmissionId);
  return next;
}

/**
 * Hydrates the in-memory/localStorage mirror from IndexedDB so records saved
 * before a browser restart or quota clear remain visible and syncable.
 */
export async function hydrateOfflineLeadQueueFromIdb(): Promise<QueuedLeadSubmission[]> {
  const idbItems = await getAllIdbLeads<QueuedLeadSubmission>();
  const lsItems = readOfflineLeadQueue();
  if (idbItems.length === 0) {
    for (const item of lsItems) {
      void putIdbRecord(LEADS_STORE, item);
    }
    return lsItems;
  }
  const merged = new Map<string, QueuedLeadSubmission>();
  for (const item of lsItems) merged.set(item.clientSubmissionId, item);
  for (const item of idbItems) {
    if (item?.clientSubmissionId && item?.slug) {
      merged.set(item.clientSubmissionId, item);
    }
  }
  const next = Array.from(merged.values());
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
    const updatedById = new Map<string, QueuedLeadSubmission>();

    for (const item of targets) {
      try {
        const response = await fetchImpl("/api/public/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientSubmissionId: item.clientSubmissionId,
            slug: item.slug,
            source: item.source,
            visitorName: item.visitorName,
            visitorEmail: item.visitorEmail,
            visitorPhone: item.visitorPhone,
            location: item.location,
            customFields: item.customFields,
            communicationConsent: item.communicationConsent,
            submittedOfflineAt: item.submittedOfflineAt,
          }),
        });

        if (response.status === 201) {
          syncedIds.push(item.clientSubmissionId);
          removableIds.add(item.clientSubmissionId);
          void deleteIdbLead(item.clientSubmissionId);
        } else if (response.status === 200) {
          duplicateIds.push(item.clientSubmissionId);
          removableIds.add(item.clientSubmissionId);
          void deleteIdbLead(item.clientSubmissionId);
        } else if (
          response.status === 400 ||
          response.status === 403 ||
          response.status === 404
        ) {
          // Permanent server validation rejection — mark Sync Failed instead of silently discarding data
          failedIds.push(item.clientSubmissionId);
          const updated: QueuedLeadSubmission = {
            ...item,
            syncStatus: "sync_failed",
            retryCount: (item.retryCount ?? 0) + 1,
            lastError: `Server rejected (${response.status}).`,
          };
          updatedById.set(item.clientSubmissionId, updated);
          void putIdbRecord(LEADS_STORE, updated);
        } else {
          // Keep in queue for transient 401 / 429 / 5xx errors
          failedIds.push(item.clientSubmissionId);
          const updated: QueuedLeadSubmission = {
            ...item,
            syncStatus: "pending_sync",
            retryCount: (item.retryCount ?? 0) + 1,
            lastError: `Temporary error (${response.status}).`,
          };
          updatedById.set(item.clientSubmissionId, updated);
          void putIdbRecord(LEADS_STORE, updated);
        }
      } catch {
        failedIds.push(item.clientSubmissionId);
        const updated: QueuedLeadSubmission = {
          ...item,
          syncStatus: "pending_sync",
          retryCount: (item.retryCount ?? 0) + 1,
          lastError: "No connection.",
        };
        updatedById.set(item.clientSubmissionId, updated);
        void putIdbRecord(LEADS_STORE, updated);
      }
    }

    const latestQueued = readOfflineLeadQueue();
    const remaining = latestQueued
      .filter((item) => !removableIds.has(item.clientSubmissionId))
      .map((item) => updatedById.get(item.clientSubmissionId) ?? item);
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
