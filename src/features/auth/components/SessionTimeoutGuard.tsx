"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { clearPendingAccountType } from "@/features/auth/account-type-intent";
import { signOutUser } from "@/features/auth/auth.actions";
import { clearPendingResumeDraft } from "@/features/onboarding/resume-draft";
import {
  ACTIVITY_HEARTBEAT_INTERVAL_MS,
  getSessionInactivityTimeoutMinutes,
  getSessionInactivityTimeoutMs,
  getSessionWarningThresholdMs,
  SESSION_BROADCAST_CHANNEL,
  SESSION_STORAGE_ACTIVITY_KEY,
  SESSION_STORAGE_LOGOUT_KEY,
} from "@/lib/auth/session-timeout";

type BroadcastPayload =
  | { type: "activity"; timestamp: number }
  | { type: "logout"; reason: "manual" | "inactivity_timeout"; timestamp: number };

const ACTIVITY_EVENTS = [
  "mousemove",
  "mousedown",
  "keydown",
  "scroll",
  "touchstart",
] as const;

function clearClientAuthArtifacts(): void {
  clearPendingResumeDraft();
  clearPendingAccountType();
  try {
    window.sessionStorage.removeItem("avtive_pending_invite_next");
  } catch {
    // Ignore storage cleanup errors
  }
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/**
 * Global inactivity timeout guard mounted in the authenticated workspace layout.
 *
 * - Default policy: 30 minutes of inactivity, 2-minute warning dialog at 28 minutes.
 * - Tracks genuine user interaction ONLY (never background polling or token refreshes).
 * - Synchronizes activity and logout events across browser tabs.
 * - Keeps the server-issued HMAC activity cookie updated via throttled heartbeats.
 * - Coordinates single-flight logout with email notification before clearing session.
 */
export function SessionTimeoutGuard() {
  const router = useRouter();
  const [warningOpen, setWarningOpen] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  const lastActivityRef = useRef<number>(0);
  const lastHeartbeatRef = useRef<number>(0);
  const logoutInFlightRef = useRef(false);
  const warningOpenRef = useRef(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const timeoutMs = getSessionInactivityTimeoutMs();
  const warningThresholdMs = getSessionWarningThresholdMs();
  const timeoutMinutes = getSessionInactivityTimeoutMinutes();

  useEffect(() => {
    warningOpenRef.current = warningOpen;
  }, [warningOpen]);

  const sendActivityHeartbeat = useCallback(async () => {
    const now = Date.now();
    if (now - lastHeartbeatRef.current < ACTIVITY_HEARTBEAT_INTERVAL_MS) {
      return;
    }
    lastHeartbeatRef.current = now;
    try {
      await fetch("/api/auth/session-activity", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
      });
    } catch {
      // Transient heartbeat failures are handled cleanly by the next interaction
    }
  }, []);

  const broadcast = useCallback((payload: BroadcastPayload) => {
    try {
      channelRef.current?.postMessage(payload);
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  const recordActivity = useCallback(
    (source: "local" | "remote" = "local", remoteTimestamp?: number) => {
      if (logoutInFlightRef.current) return;
      const now = remoteTimestamp ?? Date.now();
      if (now < lastActivityRef.current) return;

      lastActivityRef.current = now;
      if (warningOpenRef.current && source === "remote") {
        setWarningOpen(false);
      }

      if (source === "local") {
        try {
          window.localStorage.setItem(SESSION_STORAGE_ACTIVITY_KEY, String(now));
        } catch {
          // Ignore storage quota errors
        }
        broadcast({ type: "activity", timestamp: now });
        void sendActivityHeartbeat();
      }
    },
    [broadcast, sendActivityHeartbeat]
  );

  const performLogout = useCallback(
    async (
      reason: "manual" | "inactivity_timeout",
      fromRemoteTab = false
    ) => {
      if (logoutInFlightRef.current) return;
      logoutInFlightRef.current = true;
      setLoggingOut(true);

      try {
        clearClientAuthArtifacts();
        if (!fromRemoteTab) {
          try {
            window.localStorage.setItem(
              SESSION_STORAGE_LOGOUT_KEY,
              JSON.stringify({ reason, timestamp: Date.now() })
            );
          } catch {
            // Ignore storage errors
          }
          broadcast({ type: "logout", reason, timestamp: Date.now() });
          await signOutUser({ reason, notify: true });
        }
      } finally {
        setWarningOpen(false);
        const dest =
          reason === "inactivity_timeout"
            ? "/login?reason=session_expired"
            : "/login";
        router.replace(dest);
        router.refresh();
      }
    },
    [broadcast, router]
  );

  const handleStayLoggedIn = useCallback(() => {
    setWarningOpen(false);
    lastHeartbeatRef.current = 0;
    recordActivity("local");
  }, [recordActivity]);

  useEffect(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    // Seed initial timestamp from localStorage if another tab was recently active
    try {
      const stored = Number(
        window.localStorage.getItem(SESSION_STORAGE_ACTIVITY_KEY) ?? ""
      );
      if (Number.isFinite(stored) && stored > 0 && now - stored < timeoutMs) {
        lastActivityRef.current = Math.max(now, stored);
      } else {
        window.localStorage.setItem(
          SESSION_STORAGE_ACTIVITY_KEY,
          String(now)
        );
      }
    } catch {
      // Ignore storage errors
    }

    // Establish initial signed server-side activity cookie on mount
    lastHeartbeatRef.current = 0;
    void sendActivityHeartbeat();

    // Multi-tab sync via BroadcastChannel + localStorage fallback
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const channel = new BroadcastChannel(SESSION_BROADCAST_CHANNEL);
        channelRef.current = channel;
        channel.onmessage = (event: MessageEvent<BroadcastPayload>) => {
          const data = event.data;
          if (!data || typeof data !== "object") return;
          if (data.type === "activity" && typeof data.timestamp === "number") {
            recordActivity("remote", data.timestamp);
          } else if (data.type === "logout") {
            void performLogout(data.reason, true);
          }
        };
      } catch {
        channelRef.current = null;
      }
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === SESSION_STORAGE_ACTIVITY_KEY && e.newValue) {
        const ts = Number(e.newValue);
        if (Number.isFinite(ts) && ts > 0) {
          recordActivity("remote", ts);
        }
      } else if (e.key === SESSION_STORAGE_LOGOUT_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as {
            reason?: "manual" | "inactivity_timeout";
          };
          void performLogout(parsed.reason ?? "manual", true);
        } catch {
          void performLogout("inactivity_timeout", true);
        }
      }
    };

    let moveThrottleTimer: ReturnType<typeof setTimeout> | null = null;
    const handleUserEvent = () => {
      // While the warning modal is visible, require explicit "Stay Logged In" click
      // (so accidental mouse bumps don't silently dismiss the security prompt).
      if (warningOpenRef.current || logoutInFlightRef.current) return;

      if (moveThrottleTimer) return;
      moveThrottleTimer = setTimeout(() => {
        moveThrottleTimer = null;
      }, 1500);
      recordActivity("local");
    };

    ACTIVITY_EVENTS.forEach((evt) => {
      window.addEventListener(evt, handleUserEvent, { passive: true });
    });
    window.addEventListener("storage", handleStorage);

    const interval = window.setInterval(() => {
      if (logoutInFlightRef.current) return;
      const elapsed = Date.now() - lastActivityRef.current;

      if (elapsed >= timeoutMs) {
        void performLogout("inactivity_timeout", false);
        return;
      }

      if (elapsed >= warningThresholdMs) {
        setRemainingMs(timeoutMs - elapsed);
        if (!warningOpenRef.current) {
          setWarningOpen(true);
        }
      } else if (warningOpenRef.current) {
        setWarningOpen(false);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
      if (moveThrottleTimer) clearTimeout(moveThrottleTimer);
      ACTIVITY_EVENTS.forEach((evt) => {
        window.removeEventListener(evt, handleUserEvent);
      });
      window.removeEventListener("storage", handleStorage);
      try {
        channelRef.current?.close();
      } catch {
        // Ignore close errors
      }
      channelRef.current = null;
    };
  }, [
    performLogout,
    recordActivity,
    sendActivityHeartbeat,
    timeoutMs,
    warningThresholdMs,
  ]);

  return (
    <Dialog
      open={warningOpen}
      onOpenChange={(nextOpen) => {
        if (nextOpen) setWarningOpen(true);
      }}
    >
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-[420px] rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-600">
            <Clock className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle className="text-lg font-semibold text-gray-900">
            Session About to Expire
          </DialogTitle>
          <DialogDescription className="mt-1.5 text-sm leading-relaxed text-gray-600">
            Your session is about to expire due to inactivity. Would you like to
            stay logged in?
          </DialogDescription>

          <div
            role="timer"
            aria-live="polite"
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800"
          >
            <span>Logging out in</span>
            <span className="font-mono tabular-nums">
              {formatCountdown(remainingMs)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-gray-400">
            Automatic logout occurs after {timeoutMinutes} minutes of inactivity.
          </p>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={loggingOut}
            onClick={() => void performLogout("manual", false)}
            className="h-10 gap-1.5 rounded-lg border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 sm:flex-1"
          >
            {loggingOut ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="size-3.5" aria-hidden="true" />
            )}
            <span>Log Out</span>
          </Button>

          <Button
            type="button"
            disabled={loggingOut}
            onClick={handleStayLoggedIn}
            className="h-10 rounded-lg bg-[#335CFF] text-xs font-semibold text-white hover:bg-[#294EE0] sm:flex-1"
          >
            Stay Logged In
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
