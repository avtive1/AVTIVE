/**
 * Edge- & Node-compatible HMAC-SHA256 signing and verification for the
 * server-managed `avtive_activity_ts` HttpOnly cookie so clients cannot spoof
 * activity timestamps via `document.cookie`.
 *
 * Uses Web Crypto API (`crypto.subtle`) so it works identically in Next.js Proxy
 * and Route Handlers with zero extra dependencies.
 */

const textEncoder = new TextEncoder();

function resolveSigningSecret(): string | null {
  const explicit =
    process.env.SESSION_ACTIVITY_SECRET?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "";
  if (explicit) return explicit;

  // Deterministic non-secret fallback ONLY when no server secret is configured in local/test envs
  if (process.env.NODE_ENV !== "production") {
    return "avtive-local-dev-activity-signing-key";
  }
  return null;
}

function bytesToHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < view.length; i += 1) {
    out += view[i].toString(16).padStart(2, "0");
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function computeHmacHex(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, textEncoder.encode(payload));
  return bytesToHex(sig);
}

/**
 * Signs `<userId>.<epochMs>` into a tamper-evident HttpOnly cookie value.
 * Binding to `userId` prevents replaying one user's activity cookie for another.
 */
export async function signActivityCookieValue(
  userId: string,
  timestampMs: number = Date.now()
): Promise<string> {
  const ts = Math.floor(timestampMs);
  const payload = `${userId}.${ts}`;
  const secret = resolveSigningSecret();
  if (!secret) {
    return `${ts}.unsigned`;
  }
  const mac = await computeHmacHex(payload, secret);
  return `${ts}.${mac}`;
}

/**
 * Verifies a signed `avtive_activity_ts` cookie value against the active `userId`.
 * Returns the verified epoch ms timestamp, or `null` if absent, malformed, or tampered.
 */
export async function verifyActivityCookieValue(
  rawCookie: string | undefined | null,
  userId: string
): Promise<number | null> {
  if (!rawCookie || !userId) return null;
  const dotIdx = rawCookie.indexOf(".");
  if (dotIdx <= 0) return null;

  const tsStr = rawCookie.slice(0, dotIdx);
  const providedMac = rawCookie.slice(dotIdx + 1);
  if (!/^\d{10,16}$/.test(tsStr) || !providedMac) return null;

  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || ts <= 0) return null;

  const secret = resolveSigningSecret();
  if (!secret) {
    return providedMac === "unsigned" ? ts : null;
  }

  const expectedMac = await computeHmacHex(`${userId}.${ts}`, secret);
  if (!constantTimeEqual(providedMac, expectedMac)) {
    return null;
  }
  return ts;
}
