"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { CardLivePreview } from "@/features/cards/components/CardLivePreview";
import type { CardPreviewData } from "@/features/cards/cards.types";
import {
  createDefaultLeadCaptureConfig,
  type PublicLeadSource,
} from "../leads.types";
import {
  flushOfflineLeadQueue,
  hydrateOfflineLeadQueueFromIdb,
  readOfflineLeadQueue,
  subscribeOfflineLeadQueue,
} from "../offline-queue";
import { PublicLeadCaptureModal } from "./PublicLeadCaptureModal";

type PublicCardClientProps = {
  card: CardPreviewData;
  profileUrl: string;
  source: PublicLeadSource;
  autoOpenLeadCapture: boolean;
};

/**
 * Interactive client wrapper for `/p/[slug]`.
 * Opens Lead Capture automatically when configured & opened via a shared source (`?src=qr|link|nfc`),
 * wires the "Exchange Contact" CTA, and synchronizes any offline-queued leads when back online.
 */
export function PublicCardClient({
  card,
  profileUrl,
  source,
  autoOpenLeadCapture,
}: PublicCardClientProps) {
  const leadCaptureConfig =
    card.leadCapture ?? createDefaultLeadCaptureConfig(card.name);

  const [modalOpen, setModalOpen] = useState(
    autoOpenLeadCapture && leadCaptureConfig.enabled
  );
  const queuedItems = useSyncExternalStore(
    subscribeOfflineLeadQueue,
    () => readOfflineLeadQueue(card.usernameSlug),
    () => []
  );
  const queuedCount = queuedItems.length;
  const hasSyncFailed = queuedItems.some(
    (item) => item.syncStatus === "sync_failed"
  );
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const syncIfOnline = async () => {
      const hydrated = await hydrateOfflineLeadQueueFromIdb();
      const pending = hydrated.filter(
        (item) =>
          item.slug === card.usernameSlug && item.syncStatus !== "sync_failed"
      );
      if (!navigator.onLine || pending.length === 0) return;
      setSyncing(true);
      try {
        const res = await flushOfflineLeadQueue(card.usernameSlug);
        if (res.syncedIds.length > 0 || res.duplicateIds.length > 0) {
          setSyncNotice(
            `Synced ${res.syncedIds.length + res.duplicateIds.length} lead(s).`
          );
        }
      } finally {
        setSyncing(false);
      }
    };

    void syncIfOnline();
    window.addEventListener("online", syncIfOnline);
    return () => window.removeEventListener("online", syncIfOnline);
  }, [card.usernameSlug]);

  const handleManualSync = async () => {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await flushOfflineLeadQueue(card.usernameSlug);
      if (res.syncedIds.length > 0 || res.duplicateIds.length > 0) {
        setSyncNotice(
          `Synchronized ${res.syncedIds.length + res.duplicateIds.length} offline contact submission(s).`
        );
      } else if (res.failedIds.length > 0) {
        setSyncNotice(
          "Could not sync queued submissions yet. Please check your connection and retry."
        );
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <>
      {queuedCount > 0 ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            hasSyncFailed
              ? "border-red-200 bg-red-50 text-red-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <CloudOff className="size-3.5 shrink-0" />
            <span>
              {queuedCount} {hasSyncFailed ? "Sync Failed" : "Pending Sync"}
            </span>
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleManualSync()}
            className="inline-flex items-center gap-1 rounded-md border border-current/20 bg-white px-2 py-1 text-[11px] font-medium hover:bg-gray-50"
          >
            <RefreshCw className={`size-3 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Syncing..." : "Sync"}</span>
          </button>
        </div>
      ) : null}

      {syncNotice ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800"
        >
          {syncNotice}
        </div>
      ) : null}

      <CardLivePreview
        card={card}
        mode="public"
        profileUrl={profileUrl}
        onExchangeContact={
          leadCaptureConfig.enabled ? () => setModalOpen(true) : undefined
        }
      />

      {leadCaptureConfig.enabled ? (
        <PublicLeadCaptureModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          slug={card.usernameSlug}
          ownerName={card.name}
          source={source}
          config={leadCaptureConfig}
          blocking={autoOpenLeadCapture}
        />
      ) : null}
    </>
  );
}
