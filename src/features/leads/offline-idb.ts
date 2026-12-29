/**
 * Lightweight IndexedDB helper for Avtive offline lead capture queue and
 * cached QR PNG codes. Falls back gracefully (returning null/false) in SSR,
 * unit tests, or restricted private browsing environments without IndexedDB.
 */

const DB_NAME = "avtive-offline-db";
const DB_VERSION = 1;
const LEADS_STORE = "pending_leads";
const QR_STORE = "cached_qr";

export type OfflineSyncStatus =
  | "pending_sync"
  | "synced"
  | "sync_failed";

export type CachedQrRecord = {
  slug: string;
  dataUrl: string;
  profileUrl: string;
  cachedAt: string;
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function isIndexedDbAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.indexedDB !== "undefined" &&
    window.indexedDB !== null
  );
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LEADS_STORE)) {
          const store = db.createObjectStore(LEADS_STORE, {
            keyPath: "clientSubmissionId",
          });
          store.createIndex("by_slug", "slug", { unique: false });
        }
        if (!db.objectStoreNames.contains(QR_STORE)) {
          db.createObjectStore(QR_STORE, { keyPath: "slug" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function putIdbRecord<T>(
  storeName: typeof LEADS_STORE | typeof QR_STORE,
  value: T
): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getAllIdbLeads<T>(): Promise<T[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise<T[]>((resolve) => {
    try {
      const tx = db.transaction(LEADS_STORE, "readonly");
      const req = tx.objectStore(LEADS_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteIdbLead(clientSubmissionId: string): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(LEADS_STORE, "readwrite");
      tx.objectStore(LEADS_STORE).delete(clientSubmissionId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveCachedQrRecord(record: CachedQrRecord): Promise<void> {
  await putIdbRecord(QR_STORE, record);
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(
        `avtive.cachedQr.v1:${record.slug}`,
        JSON.stringify(record)
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function readCachedQrRecord(
  slug: string
): Promise<CachedQrRecord | null> {
  const db = await openOfflineDb();
  if (db) {
    const idbResult = await new Promise<CachedQrRecord | null>((resolve) => {
      try {
        const tx = db.transaction(QR_STORE, "readonly");
        const req = tx.objectStore(QR_STORE).get(slug);
        req.onsuccess = () =>
          resolve((req.result as CachedQrRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (idbResult?.dataUrl) return idbResult;
  }

  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(`avtive.cachedQr.v1:${slug}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedQrRecord;
        if (parsed?.dataUrl) return parsed;
      }
    }
  } catch {
    // Ignore malformed cache
  }
  return null;
}

export { LEADS_STORE, QR_STORE };
