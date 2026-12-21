import { sanitizeRedirectPath } from "./auth.schemas";
import type { AccountType } from "./auth.types";

const PENDING_ACCOUNT_TYPE_STORAGE_KEY = "avtive_pending_account_type";
const ACCOUNT_TYPE_CHANGE_EVENT = "avtive:account-type-change";

/**
 * Parses an untrusted query parameter or stored string into a strict AccountType,
 * returning null when absent or invalid so callers can distinguish explicit intent
 * from defaults.
 */
export function parseAccountTypeParam(
  raw: string | null | undefined
): AccountType | null {
  if (!raw || typeof raw !== "string") {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "team" || normalized === "self") {
    return normalized;
  }
  return null;
}

export function savePendingAccountType(accountType: AccountType): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_ACCOUNT_TYPE_STORAGE_KEY, accountType);
    window.dispatchEvent(new Event(ACCOUNT_TYPE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors in restricted browser modes
  }
}

export function readPendingAccountType(): AccountType | null {
  if (typeof window === "undefined") return null;
  try {
    return parseAccountTypeParam(
      window.sessionStorage.getItem(PENDING_ACCOUNT_TYPE_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function getServerPendingAccountType(): AccountType | null {
  return null;
}

export function subscribePendingAccountType(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(ACCOUNT_TYPE_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(ACCOUNT_TYPE_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function clearPendingAccountType(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_ACCOUNT_TYPE_STORAGE_KEY);
    window.dispatchEvent(new Event(ACCOUNT_TYPE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Builds a /signup, /register, or /login href preserving accountType, safe next path,
 * and pre-filled invited email when present.
 */
export function buildAuthFlowHref(
  pathname: "/signup" | "/register" | "/login",
  options?: {
    accountType?: AccountType | null;
    next?: string | null;
    email?: string | null;
  }
): string {
  const params = new URLSearchParams();
  if (pathname !== "/login" && options?.accountType) {
    params.set("accountType", options.accountType);
  }
  const safeNext = options?.next ? sanitizeRedirectPath(options.next, "") : "";
  if (safeNext) {
    params.set("next", safeNext);
  }
  const cleanEmail = (options?.email ?? "").trim();
  if (cleanEmail) {
    params.set("email", cleanEmail);
  }
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
