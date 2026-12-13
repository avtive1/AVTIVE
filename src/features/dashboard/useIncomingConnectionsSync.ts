"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ConnectionRecord } from "@/features/leads/leads.types";
import { createClient } from "@/lib/supabase/client";
import type { NotificationRecord } from "./integrations.types";

type ConnectionMetrics = {
  daily: number;
  weekly: number;
  monthly: number;
};

type IncomingSyncResponse = {
  activeWorkspaceId?: string | null;
  connections?: ConnectionRecord[];
  connectionMetrics?: ConnectionMetrics;
  connectionsTableReady?: boolean;
  notifications?: NotificationRecord[];
  focusedConnection?: ConnectionRecord | null;
};

type UseIncomingConnectionsSyncOptions = {
  userId: string;
  initialConnections: ConnectionRecord[];
  initialMetrics: ConnectionMetrics;
  initialTablesReady: boolean;
  initialNotifications: NotificationRecord[];
  pollIntervalMs?: number;
};

const DEFAULT_POLL_INTERVAL_MS = 10_000;

/**
 * Keeps dashboard connections, custom lead fields, metrics, and notifications synchronized
 * in real time without manual reloads using:
 * 1. Supabase Realtime postgres_changes (RLS-enforced on `connections` & `notifications`), and
 * 2. Authenticated `/api/dashboard/incoming` fallback refresh on focus, visibility change,
 *    and a lightweight visible-tab interval.
 */
export function useIncomingConnectionsSync({
  userId,
  initialConnections,
  initialMetrics,
  initialTablesReady,
  initialNotifications,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
}: UseIncomingConnectionsSyncOptions) {
  const [connections, setConnections] =
    useState<ConnectionRecord[]>(initialConnections);
  const [connectionMetrics, setConnectionMetrics] =
    useState<ConnectionMetrics>(initialMetrics);
  const [tablesReady, setTablesReady] = useState<boolean>(initialTablesReady);
  const [notifications, setNotifications] =
    useState<NotificationRecord[]>(initialNotifications);
  const [focusedExternalConnection, setFocusedExternalConnection] =
    useState<ConnectionRecord | null>(null);

  const [prevInitial, setPrevInitial] = useState({
    initialConnections,
    initialMetrics,
    initialTablesReady,
    initialNotifications,
  });

  if (
    prevInitial.initialConnections !== initialConnections ||
    prevInitial.initialMetrics !== initialMetrics ||
    prevInitial.initialTablesReady !== initialTablesReady ||
    prevInitial.initialNotifications !== initialNotifications
  ) {
    setPrevInitial({
      initialConnections,
      initialMetrics,
      initialTablesReady,
      initialNotifications,
    });
    setConnections(initialConnections);
    setConnectionMetrics(initialMetrics);
    setTablesReady(initialTablesReady);
    setNotifications(initialNotifications);
  }

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const latestFocusIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshNow = useCallback(
    async (connectionId?: string | null) => {
      if (connectionId !== undefined) {
        latestFocusIdRef.current = connectionId;
      }
      if (inFlightRef.current && connectionId === undefined) return;

      inFlightRef.current = true;
      try {
        const targetId =
          connectionId !== undefined ? connectionId : latestFocusIdRef.current;
        const query = targetId
          ? `?connectionId=${encodeURIComponent(targetId)}`
          : "";
        const response = await fetch(`/api/dashboard/incoming${query}`, {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        if (!response.ok || !mountedRef.current) return;

        const payload = (await response.json()) as IncomingSyncResponse;
        if (!mountedRef.current) return;

        if (Array.isArray(payload.connections)) {
          setConnections(payload.connections);
        }
        if (payload.connectionMetrics) {
          setConnectionMetrics(payload.connectionMetrics);
        }
        if (typeof payload.connectionsTableReady === "boolean") {
          setTablesReady(payload.connectionsTableReady);
        }
        if (Array.isArray(payload.notifications)) {
          setNotifications(payload.notifications);
        }
        if (targetId) {
          const inActiveWorkspace = (payload.connections ?? []).some(
            (c) => c.id === targetId
          );
          if (inActiveWorkspace) {
            setFocusedExternalConnection(null);
          } else {
            setFocusedExternalConnection(payload.focusedConnection ?? null);
          }
        } else if (connectionId === null) {
          setFocusedExternalConnection(null);
        }
      } catch {
        // Ignore transient network errors; next trigger or Realtime event will retry cleanly
      } finally {
        inFlightRef.current = false;
      }
    },
    []
  );

  // Supabase Realtime push subscription (strictly RLS-enforced)
  useEffect(() => {
    if (!userId) return;

    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    let supabase: ReturnType<typeof createClient> | null = null;

    try {
      supabase = createClient();
      channel = supabase
        .channel(`avtive-incoming-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          () => {
            void refreshNow();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "connections",
            filter: `user_id=eq.${userId}`,
          },
          () => {
            void refreshNow();
          }
        )
        .subscribe();
    } catch {
      // Realtime unavailable (e.g., offline or unconfigured env); polling & focus sync still operate
    }

    return () => {
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [userId, refreshNow]);

  // Focus, visibilitychange, and visible-tab polling fallback
  useEffect(() => {
    if (!userId) return;

    const handleFocus = () => {
      void refreshNow();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshNow();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshNow();
      }
    }, pollIntervalMs);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(timer);
    };
  }, [userId, pollIntervalMs, refreshNow]);

  const clearFocusedExternal = useCallback(() => {
    latestFocusIdRef.current = null;
    setFocusedExternalConnection(null);
  }, []);

  return {
    connections,
    connectionMetrics,
    tablesReady,
    notifications,
    focusedExternalConnection,
    refreshNow,
    clearFocusedExternal,
  };
}
