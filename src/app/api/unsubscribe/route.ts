/**
 * Backward-compatible alias for legacy marketing emails referencing `/api/unsubscribe`.
 * Delegates directly to the hardened `/api/marketing/unsubscribe` route handler.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export { POST } from "@/app/api/marketing/unsubscribe/route";
