/**
 * Pure, isomorphic email normalization, RFC syntax, and domain-structure validation.
 * Safe to import in both browser components/schemas and Node.js server handlers.
 *
 * Does NOT use hardcoded provider/domain blocklists; server-side DNS/MX checks
 * in `email-domain.ts` handle non-existent domains and RFC 7505 Null MX records.
 */

export type EmailSyntaxValidationResult =
  | {
      valid: true;
      normalizedEmail: string;
      localPart: string;
      domain: string;
    }
  | {
      valid: false;
      reason: "empty" | "syntax" | "domain_structure" | "reserved_domain";
      message: string;
    };

/**
 * RFC 2606 / RFC 6761 reserved non-routable top-level domains that cannot
 * receive real internet mail.
 */
const NON_ROUTABLE_TLDS = new Set([
  "invalid",
  "localhost",
  "local",
  "localdomain",
  "internal",
  "home",
  "lan",
  "corp",
  "arpa",
]);

const MAX_EMAIL_LENGTH = 254;
const MAX_LOCAL_LENGTH = 64;
const MAX_DOMAIN_LENGTH = 253;
const LOCAL_PART_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const VALID_TLD_REGEX = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;

export function normalizeEmailAddress(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmailSyntaxAndStructure(
  rawEmail: string
): EmailSyntaxValidationResult {
  const normalized = normalizeEmailAddress(rawEmail ?? "");
  if (!normalized) {
    return {
      valid: false,
      reason: "empty",
      message: "Email address is required.",
    };
  }

  if (normalized.length > MAX_EMAIL_LENGTH || /\s/.test(normalized)) {
    return {
      valid: false,
      reason: "syntax",
      message: "Please enter a valid email address.",
    };
  }

  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf("@")) {
    return {
      valid: false,
      reason: "syntax",
      message: "Please enter a valid email address.",
    };
  }

  const localPart = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);

  if (
    !localPart ||
    localPart.length > MAX_LOCAL_LENGTH ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    !LOCAL_PART_REGEX.test(localPart)
  ) {
    return {
      valid: false,
      reason: "syntax",
      message: "Please enter a valid email address.",
    };
  }

  if (
    !domain ||
    domain.length > MAX_DOMAIN_LENGTH ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.includes("..") ||
    domain.startsWith("[") ||
    domain.endsWith("]")
  ) {
    return {
      valid: false,
      reason: "domain_structure",
      message: "Please enter an email address with a valid domain name.",
    };
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return {
      valid: false,
      reason: "domain_structure",
      message: "Please enter an email address with a valid domain (for example, name@company.com).",
    };
  }

  for (const label of labels) {
    if (!DOMAIN_LABEL_REGEX.test(label)) {
      return {
        valid: false,
        reason: "domain_structure",
        message: "The email domain contains invalid characters or formatting.",
      };
    }
  }

  const tld = labels[labels.length - 1];
  if (!VALID_TLD_REGEX.test(tld)) {
    return {
      valid: false,
      reason: "domain_structure",
      message: "The email domain has an invalid top-level domain.",
    };
  }

  if (NON_ROUTABLE_TLDS.has(tld)) {
    return {
      valid: false,
      reason: "reserved_domain",
      message: "This email domain cannot receive internet mail. Please use an active email address.",
    };
  }

  return {
    valid: true,
    normalizedEmail: normalized,
    localPart,
    domain,
  };
}
