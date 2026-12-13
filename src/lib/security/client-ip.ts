import net from "node:net";
import type { NextRequest } from "next/server";

function normalizeIpCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate || candidate.length > 64) return null;

  // Strip brackets from bracketed IPv6 literals such as [::1] or [2001:db8::1]:443
  if (candidate.startsWith("[")) {
    const closeIdx = candidate.indexOf("]");
    if (closeIdx === -1) return null;
    candidate = candidate.slice(1, closeIdx);
  } else if (candidate.includes(".") && candidate.includes(":")) {
    // IPv4 with port suffix (e.g. 203.0.113.10:54321)
    const parts = candidate.split(":");
    if (parts.length === 2) {
      candidate = parts[0];
    }
  }

  // Strip IPv4-mapped IPv6 prefix ::ffff:1.2.3.4 -> 1.2.3.4
  if (candidate.toLowerCase().startsWith("::ffff:")) {
    const mapped = candidate.slice(7);
    if (net.isIP(mapped) === 4) {
      return mapped;
    }
  }

  return net.isIP(candidate) !== 0 ? candidate.toLowerCase() : null;
}

/**
 * Extracts and validates the client IP address for server-side rate limiting.
 *
 * On Vercel (`process.env.VERCEL === "1"`), `x-vercel-forwarded-for` and `x-real-ip`
 * are set and overwritten by the Vercel Edge Network and cannot be spoofed by callers.
 * Outside Vercel (local dev / generic reverse proxies), validated proxy headers are
 * checked and malformed or arbitrary strings are rejected.
 */
export function extractTrustedClientIp(request: NextRequest): string {
  const vercelForwarded = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = normalizeIpCandidate(vercelForwarded.split(",")[0]);
    if (first) return first;
  }

  const realIp = normalizeIpCandidate(request.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((part) => normalizeIpCandidate(part))
      .filter((ip): ip is string => Boolean(ip));

    if (hops.length > 0) {
      // On Vercel, x-forwarded-for is overwritten to the true client IP (index 0).
      // Behind multi-hop proxies where callers can prepend spoofed entries,
      // the rightmost proxy-appended hop is more trustworthy when VERCEL !== "1".
      return process.env.VERCEL === "1" ? hops[0] : hops[hops.length - 1];
    }
  }

  return "unknown";
}
