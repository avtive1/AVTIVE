/**
 * Converts low-level Supabase / PostgREST / PostgreSQL errors into calm,
 * actionable user-facing copy without exposing SQL, schema names, or internal codes.
 */
export function formatUserSafeDbError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string
): string {
  if (!error) return fallback;
  const code = (error.code ?? "").toUpperCase();
  const msg = (error.message ?? "").toLowerCase();

  if (
    code === "PGRST202" ||
    code === "PGRST205" ||
    code === "42P01" ||
    code === "42703" ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  ) {
    return "This service is temporarily unavailable while workspace setup completes. Please contact support if this continues.";
  }

  if (code === "42501" || msg.includes("row-level security") || msg.includes("permission denied")) {
    return "You don't have permission to perform this action.";
  }

  if (code === "23505" || msg.includes("duplicate key")) {
    return "This record already exists. Please use a different value.";
  }

  if (code === "22P02") {
    return "Invalid input format. Please check your entries and try again.";
  }

  return fallback;
}
