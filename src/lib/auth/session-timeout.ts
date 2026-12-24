/**
 * Centralized session inactivity timeout policy (client & server shared).
 *
 * Default: 30 minutes of inactivity with a 2-minute warning modal shown at 28 minutes.
 * Can be tuned centrally via NEXT_PUBLIC_SESSION_TIMEOUT_MINUTES (5..480 minutes).
 */

export const DEFAULT_SESSION_TIMEOUT_MINUTES = 30;
export const SESSION_WARNING_LEAD_MS = 2 * 60 * 1000; // 2 minutes
export const ACTIVITY_HEARTBEAT_INTERVAL_MS = 60 * 1000; // 1 minute throttle
export const ACTIVITY_COOKIE_NAME = "avtive_activity_ts";
export const LAST_LOGIN_EMAIL_COOKIE_NAME = "avtive_login_mail_id";
export const SESSION_BROADCAST_CHANNEL = "avtive_session_activity_v1";
export const SESSION_STORAGE_ACTIVITY_KEY = "avtive_last_activity_ms";
export const SESSION_STORAGE_LOGOUT_KEY = "avtive_forced_logout_at";

export const PROTECTED_ROUTE_PREFIXES = [
  "/dashboard",
  "/profile",
  "/contacts",
  "/workspaces",
  "/onboarding",
  "/settings",
  "/sharing",
  "/leads",
  "/exports",
  "/verification",
  "/recommendations",
  "/account",
  "/support",
  "/admin",
] as const;

export function getSessionInactivityTimeoutMinutes(): number {
  const raw = Number(process.env.NEXT_PUBLIC_SESSION_TIMEOUT_MINUTES ?? "");
  if (Number.isFinite(raw) && raw >= 5 && raw <= 480) {
    return Math.floor(raw);
  }
  return DEFAULT_SESSION_TIMEOUT_MINUTES;
}

export function getSessionInactivityTimeoutMs(): number {
  return getSessionInactivityTimeoutMinutes() * 60 * 1000;
}

export function getSessionWarningThresholdMs(): number {
  const total = getSessionInactivityTimeoutMs();
  return Math.max(60 * 1000, total - SESSION_WARNING_LEAD_MS);
}

export function isProtectedWorkspacePath(pathname: string): boolean {
  if (!pathname) return false;
  // Public workspace invite landing page remains accessible without forcing login redirect
  if (pathname.startsWith("/workspaces/invite/")) {
    return false;
  }
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isActivityTimestampExpired(
  lastActivityMs: number,
  nowMs: number = Date.now(),
  timeoutMs: number = getSessionInactivityTimeoutMs()
): boolean {
  if (!Number.isFinite(lastActivityMs) || lastActivityMs <= 0) {
    return false;
  }
  // Reject implausibly future timestamps (> 5 min clock skew) as untrusted
  if (lastActivityMs > nowMs + 5 * 60 * 1000) {
    return true;
  }
  return nowMs - lastActivityMs > timeoutMs;
}
