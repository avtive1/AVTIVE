import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  enqueueOfflineLead,
  flushOfflineLeadQueue,
  readOfflineLeadQueue,
  type QueuedLeadSubmission,
} from "@/features/leads/offline-queue";

const ROOT = process.cwd();
const readFile = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

describe("Offline QR code & Lead Capture PWA support", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const localStorage = makeMemoryStorage();
    vi.stubGlobal("window", {
      localStorage,
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.stubGlobal("window", originalWindow);
  });

  const sampleLead: QueuedLeadSubmission = {
    clientSubmissionId: "11111111-1111-4111-8111-111111111111",
    slug: "alice-dev",
    source: "qr_code",
    visitorName: "Bob Smith",
    visitorEmail: "bob@example.com",
    visitorPhone: "+1 415 555 0192",
    location: "San Francisco",
    customFields: { company: "Acme Corp" },
    communicationConsent: true,
    submittedOfflineAt: "2026-12-29T10:00:00.000Z",
  };

  it("queues leads locally with Pending Sync status, deduplicates by clientSubmissionId, and syncs on 201/200", async () => {
    enqueueOfflineLead(sampleLead);
    enqueueOfflineLead(sampleLead); // duplicate local enqueue ignored
    expect(readOfflineLeadQueue("alice-dev").length).toBe(1);
    expect(readOfflineLeadQueue("alice-dev")[0].syncStatus).toBe("pending_sync");

    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: "created" }), { status: 201 }));
    const res = await flushOfflineLeadQueue("alice-dev", fetchMock);
    expect(res.syncedIds).toEqual([sampleLead.clientSubmissionId]);
    expect(res.remainingCount).toBe(0);
    expect(readOfflineLeadQueue("alice-dev").length).toBe(0);

    // Server duplicate (200) also clears safely without duplication
    enqueueOfflineLead(sampleLead);
    const dupFetch = vi.fn(async () => new Response(JSON.stringify({ status: "duplicate" }), { status: 200 }));
    const dupRes = await flushOfflineLeadQueue("alice-dev", dupFetch);
    expect(dupRes.duplicateIds).toEqual([sampleLead.clientSubmissionId]);
    expect(dupRes.remainingCount).toBe(0);
  });

  it("preserves unsynced leads on network failure and marks rejected leads as Sync Failed instead of silently deleting", async () => {
    enqueueOfflineLead(sampleLead);
    const offlineFetch = vi.fn(async () => {
      throw new Error("Network down");
    });
    const res1 = await flushOfflineLeadQueue("alice-dev", offlineFetch);
    expect(res1.failedIds).toEqual([sampleLead.clientSubmissionId]);
    expect(readOfflineLeadQueue("alice-dev").length).toBe(1);
    expect(readOfflineLeadQueue("alice-dev")[0].syncStatus).toBe("pending_sync");
    expect(readOfflineLeadQueue("alice-dev")[0].retryCount).toBe(1);

    const rejectedFetch = vi.fn(async () => new Response("Invalid", { status: 400 }));
    const res2 = await flushOfflineLeadQueue("alice-dev", rejectedFetch);
    expect(res2.failedIds).toEqual([sampleLead.clientSubmissionId]);
    expect(readOfflineLeadQueue("alice-dev").length).toBe(1);
    expect(readOfflineLeadQueue("alice-dev")[0].syncStatus).toBe("sync_failed");
  });

  it("keeps the service worker security-first and serves /offline-lead.html for uncached /p/* offline QR scans", () => {
    const sw = readFile("public/sw.js");
    const offlineHtml = readFile("public/offline.html");
    const offlineLead = readFile("public/offline-lead.html");
    const manifest = readFile("public/manifest.webmanifest");

    expect(sw).toContain('"/offline-lead.html"');
    expect(sw).toContain('"/api/"');
    expect(sw).toContain('"/dashboard"');
    expect(sw).toContain('"/profile"');
    expect(sw).toContain('"/workspaces"');
    expect(sw).toContain('"/p/"');
    expect(sw).toContain('caches.match("/offline-lead.html")');
    expect(offlineHtml).toContain("No lead was submitted");
    expect(manifest).toContain('"name": "Avtive"');

    // Offline HTML lead capture form must be self-contained with zero external assets
    expect(offlineLead).not.toMatch(/https?:\/\//i);
    expect(offlineLead).toContain("Full Name");
    expect(offlineLead).toContain("Email");
    expect(offlineLead).toContain("Phone Number");
    expect(offlineLead).toContain("Company");
    expect(offlineLead).toContain("Designation");
    expect(offlineLead).toContain("avtive-offline-db");
    expect(offlineLead).toContain("pending_leads");
    expect(offlineLead).toContain("/api/public/leads");
    expect(offlineLead).toContain(
      "Your details have been saved. Your connection request will be sent when internet is available."
    );
  });

  it("displays exact offline save message and caches QR PNGs offline in DashboardShareModal", () => {
    const modal = readFile(
      "src/features/leads/components/PublicLeadCaptureModal.tsx"
    );
    const shareModal = readFile(
      "src/features/dashboard/components/DashboardShareModal.tsx"
    );

    expect(modal.replace(/\s+/g, " ")).toContain(
      "Your details have been saved. Your connection request will be sent when internet is available."
    );
    expect(modal).toContain("Pending Sync");
    expect(modal).toContain("Sync Failed");
    expect(modal).toContain("hydrateOfflineLeadQueueFromIdb");
    expect(shareModal).toContain("saveCachedQrRecord");
    expect(shareModal).toContain("readCachedQrRecord");
    expect(shareModal).toContain("Offline");
  });
});
