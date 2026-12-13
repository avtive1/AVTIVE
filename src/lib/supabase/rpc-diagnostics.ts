export type SupabaseRpcErrorCategory =
  | "missing_migration"
  | "permission_or_auth"
  | "unexpected_db_error";

export type SupabaseErrorLike = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

export type ClassifiedSupabaseError = {
  category: SupabaseRpcErrorCategory;
  httpStatus: 500 | 502 | 503;
  code: string;
  upstreamStatus: number | null;
  sanitizedMessage: string;
};

const MISSING_MIGRATION_CODES = new Set([
  "PGRST202",
  "PGRST205",
  "42883",
  "42P01",
  "42703",
]);

const PERMISSION_OR_AUTH_CODES = new Set(["42501", "PGRST301", "PGRST302"]);

/**
 * Strips secrets, JWTs, bearer tokens, emails, and long numeric sequences
 * from server-side diagnostic messages before writing to server logs.
 */
export function sanitizeDiagnosticMessage(raw: unknown): string {
  const text =
    raw instanceof Error
      ? raw.message
      : typeof raw === "string"
        ? raw
        : "Unknown server error";

  const redacted = text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[jwt-redacted]")
    .replace(/\b(?:sb_secret_|sb_publishable_|re_|sk-|AIza)[A-Za-z0-9_-]{6,}\b/g, "[key-redacted]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email-redacted]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "[number-redacted]")
    .replace(/\s+/g, " ")
    .trim();

  return redacted.slice(0, 180) || "Unknown server error";
}

/**
 * Classifies a PostgREST / PostgreSQL RPC error into an operational category
 * and safe public HTTP status code without exposing internals to callers.
 */
export function classifySupabaseRpcError(
  error: SupabaseErrorLike,
  upstreamStatus?: number | null
): ClassifiedSupabaseError {
  const code = (error.code ?? "").trim() || "unknown";
  const rawMessage = typeof error.message === "string" ? error.message : "";
  const sanitizedMessage = sanitizeDiagnosticMessage(rawMessage);
  const status = typeof upstreamStatus === "number" ? upstreamStatus : null;

  if (
    MISSING_MIGRATION_CODES.has(code) ||
    /schema cache|could not find the function|does not exist/i.test(rawMessage)
  ) {
    return {
      category: "missing_migration",
      httpStatus: 503,
      code,
      upstreamStatus: status,
      sanitizedMessage,
    };
  }

  if (
    PERMISSION_OR_AUTH_CODES.has(code) ||
    status === 401 ||
    status === 403 ||
    /invalid api key|permission denied|not allowed|forbidden|jwt|unauthorized/i.test(
      rawMessage
    )
  ) {
    return {
      category: "permission_or_auth",
      httpStatus: 502,
      code,
      upstreamStatus: status,
      sanitizedMessage,
    };
  }

  return {
    category: "unexpected_db_error",
    httpStatus: 500,
    code,
    upstreamStatus: status,
    sanitizedMessage,
  };
}
