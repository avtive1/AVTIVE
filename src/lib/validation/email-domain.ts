import dns from "node:dns";
import {
  validateEmailSyntaxAndStructure,
  type EmailSyntaxValidationResult,
} from "./email-syntax";

export type EmailDeliverabilityStatus =
  | "deliverable"
  | "deliverable_a_fallback"
  | "dns_unavailable_allowed"
  | "invalid_syntax"
  | "invalid_domain"
  | "reserved_domain"
  | "null_mx"
  | "domain_not_found"
  | "no_mail_records";

export type EmailDeliverabilityResult =
  | {
      ok: true;
      status: "deliverable" | "deliverable_a_fallback" | "dns_unavailable_allowed";
      normalizedEmail: string;
      domain: string;
      mxCount?: number;
      /**
       * Clarifies that domain-level mail checks succeeded (or failed open during a
       * transient DNS issue), while actual mailbox ownership still requires OTP
       * or user confirmation.
       */
      mailboxVerified: false;
    }
  | {
      ok: false;
      status:
        | "invalid_syntax"
        | "invalid_domain"
        | "reserved_domain"
        | "null_mx"
        | "domain_not_found"
        | "no_mail_records";
      normalizedEmail: string;
      domain?: string;
      message: string;
      mailboxVerified: false;
    };

export interface EmailDnsResolvers {
  resolveMx?: (domain: string) => Promise<Array<{ exchange: string; priority: number }>>;
  resolve4?: (domain: string) => Promise<string[]>;
  resolve6?: (domain: string) => Promise<string[]>;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  bypassCache?: boolean;
}

type CacheEntry = {
  expiresAt: number;
  outcome:
    | { ok: true; status: "deliverable" | "deliverable_a_fallback"; mxCount?: number }
    | {
        ok: false;
        status: "null_mx" | "domain_not_found" | "no_mail_records";
        message: string;
      };
};

const VALID_CACHE_TTL_MS = 5 * 60 * 1000;
const NEGATIVE_CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const DEFAULT_TIMEOUT_MS = 2500;

const domainCache = new Map<string, CacheEntry>();

const DOH_ENDPOINTS = [
  "https://dns.google/resolve",
  "https://cloudflare-dns.com/dns-query",
] as const;

const TRANSIENT_DNS_CODES = new Set([
  "ECONNREFUSED",
  "ETIMEOUT",
  "EAI_AGAIN",
  "ESERVFAIL",
  "EREFUSED",
  "EFORMERR",
  "ECANCELLED",
  "TIMEOUT",
]);

function readDomainCache(domain: string): CacheEntry["outcome"] | null {
  const entry = domainCache.get(domain);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    domainCache.delete(domain);
    return null;
  }
  return entry.outcome;
}

function writeDomainCache(domain: string, outcome: CacheEntry["outcome"]) {
  if (domainCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = domainCache.keys().next().value;
    if (oldestKey) domainCache.delete(oldestKey);
  }
  domainCache.set(domain, {
    expiresAt: Date.now() + (outcome.ok ? VALID_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS),
    outcome,
  });
}

export function clearEmailDomainValidationCache() {
  domainCache.clear();
}

function isNullMxRecords(records: Array<{ exchange: string; priority: number }>): boolean {
  if (records.length === 0) return false;
  return records.every((record) => {
    const exchange = (record.exchange ?? "").trim();
    return exchange === "" || exchange === ".";
  });
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error("DNS lookup timed out") as Error & { code?: string };
          err.code = "TIMEOUT";
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getErrorCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    return String((err as { code?: unknown }).code ?? "").toUpperCase();
  }
  return "";
}

type DohJsonResponse = {
  Status?: number;
  Answer?: Array<{ type?: number; data?: string }>;
};

async function queryDohRecord(
  domain: string,
  recordType: "MX" | "A" | "AAAA",
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<DohJsonResponse | null> {
  for (const base of DOH_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `${base}?name=${encodeURIComponent(domain)}&type=${recordType}`;
      const res = await fetchFn(url, {
        method: "GET",
        headers: { Accept: "application/dns-json" },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as DohJsonResponse;
      if (typeof json.Status === "number") {
        return json;
      }
    } catch {
      // Try next DoH endpoint
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function parseDohMxAnswers(
  answers: Array<{ type?: number; data?: string }> | undefined
): Array<{ priority: number; exchange: string }> {
  if (!Array.isArray(answers)) return [];
  const parsed: Array<{ priority: number; exchange: string }> = [];
  for (const ans of answers) {
    if (ans.type !== 15 || typeof ans.data !== "string") continue;
    const parts = ans.data.trim().split(/\s+/);
    if (parts.length < 2) continue;
    const priority = Number.parseInt(parts[0], 10);
    const exchange = parts.slice(1).join(" ").trim();
    parsed.push({
      priority: Number.isFinite(priority) ? priority : 0,
      exchange,
    });
  }
  return parsed;
}

async function resolveViaDoh(
  domain: string,
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<CacheEntry["outcome"] | null> {
  const mxRes = await queryDohRecord(domain, "MX", fetchFn, timeoutMs);
  if (!mxRes) return null;

  // DNS RCODE 3 = NXDOMAIN (domain does not exist)
  if (mxRes.Status === 3) {
    return {
      ok: false,
      status: "domain_not_found",
      message:
        "This email domain does not exist. Please check the spelling and try again.",
    };
  }

  // DNS RCODE 2 = SERVFAIL or other transient failure -> do not reject legitimate domains
  if (mxRes.Status !== 0) {
    return null;
  }

  const mxRecords = parseDohMxAnswers(mxRes.Answer);
  if (mxRecords.length > 0) {
    // RFC 7505 Null MX (e.g. `0 .` on parked domains such as abcemail.com):
    // explicitly declares that the domain accepts NO email; MUST NOT fall back to A/AAAA.
    if (isNullMxRecords(mxRecords)) {
      return {
        ok: false,
        status: "null_mx",
        message:
          "This email domain does not accept incoming email. Please use an active email address.",
      };
    }

    return {
      ok: true,
      status: "deliverable",
      mxCount: mxRecords.length,
    };
  }

  // Per RFC 5321 Section 5.1, if no MX record exists (not Null MX), fall back to A / AAAA.
  const [aRes, aaaaRes] = await Promise.all([
    queryDohRecord(domain, "A", fetchFn, timeoutMs),
    queryDohRecord(domain, "AAAA", fetchFn, timeoutMs),
  ]);

  const hasA =
    aRes?.Status === 0 &&
    Array.isArray(aRes.Answer) &&
    aRes.Answer.some((item) => item.type === 1 && Boolean(item.data));
  const hasAaaa =
    aaaaRes?.Status === 0 &&
    Array.isArray(aaaaRes.Answer) &&
    aaaaRes.Answer.some((item) => item.type === 28 && Boolean(item.data));

  if (hasA || hasAaaa) {
    return {
      ok: true,
      status: "deliverable_a_fallback",
    };
  }

  // Only reject if at least one A/AAAA query completed cleanly with Status 0 or 3
  if ((aRes && (aRes.Status === 0 || aRes.Status === 3)) || (aaaaRes && (aaaaRes.Status === 0 || aaaaRes.Status === 3))) {
    return {
      ok: false,
      status: "no_mail_records",
      message:
        "This email domain cannot receive email (no mail records found). Please check for typos and try again.",
    };
  }

  return null;
}

function mapSyntaxFailure(
  syntax: Extract<EmailSyntaxValidationResult, { valid: false }>,
  rawEmail: string
): EmailDeliverabilityResult {
  const status =
    syntax.reason === "reserved_domain"
      ? "reserved_domain"
      : syntax.reason === "domain_structure"
        ? "invalid_domain"
        : "invalid_syntax";
  return {
    ok: false,
    status,
    normalizedEmail: (rawEmail ?? "").trim().toLowerCase(),
    message: syntax.message,
    mailboxVerified: false,
  };
}

/**
 * Server-side email & domain deliverability validation.
 *
 * 1. Validates syntax, normalization, and domain structure.
 * 2. Resolves MX records via Node DNS, falling back to DNS-over-HTTPS when the
 *    local resolver is unavailable/refused (common in sandboxed or Windows hosts).
 * 3. Rejects RFC 7505 Null MX domains (e.g. `MX 0 .`) without falling back to A records.
 * 4. Rejects NXDOMAIN and domains lacking both MX and A/AAAA records.
 * 5. Fails OPEN on transient DNS/network errors so valid custom domains are never
 *    incorrectly blocked during temporary DNS outages. Actual mailbox ownership is
 *    still confirmed via OTP verification.
 */
export async function validateEmailDeliverability(
  rawEmail: string,
  options: EmailDnsResolvers = {}
): Promise<EmailDeliverabilityResult> {
  const syntax = validateEmailSyntaxAndStructure(rawEmail);
  if (!syntax.valid) {
    return mapSyntaxFailure(syntax, rawEmail);
  }

  const { normalizedEmail, domain } = syntax;
  const useCache =
    !options.bypassCache &&
    !options.resolveMx &&
    !options.resolve4 &&
    !options.resolve6 &&
    !options.fetchFn;

  if (useCache) {
    const cached = readDomainCache(domain);
    if (cached) {
      return cached.ok
        ? {
            ok: true,
            status: cached.status,
            normalizedEmail,
            domain,
            mxCount: cached.mxCount,
            mailboxVerified: false,
          }
        : {
            ok: false,
            status: cached.status,
            normalizedEmail,
            domain,
            message: cached.message,
            mailboxVerified: false,
          };
    }
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const resolveMx = options.resolveMx ?? dns.promises.resolveMx;
  const resolve4 = options.resolve4 ?? dns.promises.resolve4;
  const resolve6 = options.resolve6 ?? dns.promises.resolve6;
  const fetchFn = options.fetchFn ?? fetch;

  let needsDohFallback = false;

  try {
    const records = await withTimeout(resolveMx(domain), timeoutMs);
    if (records.length > 0) {
      if (isNullMxRecords(records)) {
        const outcome: CacheEntry["outcome"] = {
          ok: false,
          status: "null_mx",
          message:
            "This email domain does not accept incoming email. Please use an active email address.",
        };
        if (useCache) writeDomainCache(domain, outcome);
        return {
          ok: false,
          status: outcome.status,
          normalizedEmail,
          domain,
          message: outcome.message,
          mailboxVerified: false,
        };
      }

      const outcome: CacheEntry["outcome"] = {
        ok: true,
        status: "deliverable",
        mxCount: records.length,
      };
      if (useCache) writeDomainCache(domain, outcome);
      return {
        ok: true,
        status: "deliverable",
        normalizedEmail,
        domain,
        mxCount: records.length,
        mailboxVerified: false,
      };
    }
  } catch (err) {
    const code = getErrorCode(err);
    if (code === "ENOTFOUND") {
      const outcome: CacheEntry["outcome"] = {
        ok: false,
        status: "domain_not_found",
        message:
          "This email domain does not exist. Please check the spelling and try again.",
      };
      if (useCache) writeDomainCache(domain, outcome);
      return {
        ok: false,
        status: outcome.status,
        normalizedEmail,
        domain,
        message: outcome.message,
        mailboxVerified: false,
      };
    }

    if (code === "ENODATA" || code === "ENODOMAIN") {
      // No MX record present (not Null MX): check A / AAAA fallback per RFC 5321.
      const [v4Res, v6Res] = await Promise.allSettled([
        withTimeout(resolve4(domain), timeoutMs),
        withTimeout(resolve6(domain), timeoutMs),
      ]);

      const hasV4 =
        v4Res.status === "fulfilled" &&
        Array.isArray(v4Res.value) &&
        v4Res.value.length > 0;
      const hasV6 =
        v6Res.status === "fulfilled" &&
        Array.isArray(v6Res.value) &&
        v6Res.value.length > 0;
      if (hasV4 || hasV6) {
        const outcome: CacheEntry["outcome"] = {
          ok: true,
          status: "deliverable_a_fallback",
        };
        if (useCache) writeDomainCache(domain, outcome);
        return {
          ok: true,
          status: "deliverable_a_fallback",
          normalizedEmail,
          domain,
          mailboxVerified: false,
        };
      }

      const v4Code = v4Res.status === "rejected" ? getErrorCode(v4Res.reason) : "";
      const v6Code = v6Res.status === "rejected" ? getErrorCode(v6Res.reason) : "";
      if (TRANSIENT_DNS_CODES.has(v4Code) || TRANSIENT_DNS_CODES.has(v6Code)) {
        needsDohFallback = true;
      } else {
        const outcome: CacheEntry["outcome"] = {
          ok: false,
          status: "no_mail_records",
          message:
            "This email domain cannot receive email (no mail records found). Please check for typos and try again.",
        };
        if (useCache) writeDomainCache(domain, outcome);
        return {
          ok: false,
          status: outcome.status,
          normalizedEmail,
          domain,
          message: outcome.message,
          mailboxVerified: false,
        };
      }
    } else {
      needsDohFallback = true;
    }
  }

  if (needsDohFallback) {
    const dohOutcome = await resolveViaDoh(domain, fetchFn, timeoutMs);
    if (dohOutcome) {
      if (useCache) writeDomainCache(domain, dohOutcome);
      return dohOutcome.ok
        ? {
            ok: true,
            status: dohOutcome.status,
            normalizedEmail,
            domain,
            mxCount: dohOutcome.mxCount,
            mailboxVerified: false,
          }
        : {
            ok: false,
            status: dohOutcome.status,
            normalizedEmail,
            domain,
            message: dohOutcome.message,
            mailboxVerified: false,
          };
    }
  }

  // Transient DNS outage: fail open so legitimate custom domains are never blocked.
  return {
    ok: true,
    status: "dns_unavailable_allowed",
    normalizedEmail,
    domain,
    mailboxVerified: false,
  };
}
