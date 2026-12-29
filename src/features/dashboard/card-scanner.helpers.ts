export type ExtractedBusinessCard = {
  name: string;
  title: string;
  email: string;
  phone: string;
  company: string;
  website: string;
  address?: string;
  handle: string;
  rawText: string;
};

export type PlatformMatchedProfile = {
  name: string;
  title: string;
  organization: string;
  usernameSlug: string;
  profileUrl: string;
  avatarUrl: string | null;
};

export type ExternalContactSummary = {
  name: string;
  email: string;
  phone: string;
  company: string;
  website: string;
  handle: string;
};

export type CardMatchApiResponse =
  | {
      matchType: "PLATFORM_USER";
      profile: PlatformMatchedProfile;
    }
  | {
      matchType: "EXTERNAL_CONTACT";
      contact: ExternalContactSummary;
    };

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TEXT_EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const VALID_AVTIVE_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
const SIMPLE_HANDLE_REGEX = /^@?[a-zA-Z0-9][a-zA-Z0-9._-]{1,48}[a-zA-Z0-9]?$/;

const SOCIAL_HOST_TO_PLATFORM: ReadonlyArray<{
  pattern: RegExp;
  platform: string;
  extractUsername: (pathname: string) => string | null;
}> = [
  {
    pattern: /(?:^|\.)linkedin\.com$/i,
    platform: "linkedin",
    extractUsername: (p) => {
      const m = p.match(/^\/(?:in|pub)\/([a-zA-Z0-9._-]+)/i);
      return m ? m[1] : null;
    },
  },
  {
    pattern: /(?:^|\.)instagram\.com$/i,
    platform: "instagram",
    extractUsername: (p) => {
      const m = p.match(/^\/([a-zA-Z0-9._]{2,30})\/?$/);
      return m && !/^(p|reel|stories|explore)$/i.test(m[1]) ? `@${m[1]}` : null;
    },
  },
  {
    pattern: /(?:^|\.)(?:x\.com|twitter\.com)$/i,
    platform: "x",
    extractUsername: (p) => {
      const m = p.match(/^\/([a-zA-Z0-9_]{2,20})\/?$/);
      return m && !/^(home|explore|search|i|intent)$/i.test(m[1]) ? `@${m[1]}` : null;
    },
  },
  {
    pattern: /(?:^|\.)github\.com$/i,
    platform: "github",
    extractUsername: (p) => {
      const m = p.match(/^\/([a-zA-Z0-9-]{2,39})\/?$/);
      return m ? `@${m[1]}` : null;
    },
  },
  {
    pattern: /(?:^|\.)facebook\.com$/i,
    platform: "facebook",
    extractUsername: (p) => {
      const m = p.match(/^\/([a-zA-Z0-9.]{3,50})\/?$/);
      return m && !/^(sharer|pages|groups|events)$/i.test(m[1]) ? m[1] : null;
    },
  },
  {
    pattern: /(?:^|\.)tiktok\.com$/i,
    platform: "tiktok",
    extractUsername: (p) => {
      const m = p.match(/^\/@?([a-zA-Z0-9._]{2,30})\/?$/);
      return m ? `@${m[1]}` : null;
    },
  },
];

const EXTERNAL_PLATFORM_PREFIX_REGEX =
  /^(instagram|ig|insta|linkedin|li|twitter|x|github|gh|facebook|fb|tiktok|tt|youtube|yt|snapchat|snap|threads|telegram|tg)\s*[:/]\s*@?(.+)$/i;

const LABELED_EXTERNAL_IN_TEXT_REGEX =
  /\b(instagram|ig|insta|linkedin|twitter|x|github|facebook|fb|tiktok|threads|telegram)\s*(?:[:\-]\s*@?|\s+@)([a-zA-Z0-9][a-zA-Z0-9._-]{1,48})\b/i;

const LABELED_AVTIVE_IN_TEXT_REGEX =
  /\bavtive(?:\.app)?\s*(?:[:\/\-]|\s+)\s*(?:p\/)?@?([a-zA-Z0-9][a-zA-Z0-9-]{1,48}[a-zA-Z0-9])\b/i;

const PHONE_REGEX =
  /(?:(?:\+|00)\s*\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,5}/g;

const URL_CANDIDATE_REGEX =
  /(?:https?:\/\/[^\s,;|()]+|(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z]{2,})+(?:\/[^\s,;|()]*)?)/gi;

const RELATIVE_AVTIVE_PATH_REGEX =
  /(?:^|[\s(|])(\/p\/([a-zA-Z0-9][a-zA-Z0-9-]{1,48}[a-zA-Z0-9]))(?=$|[\s.,;|)?#])/i;

const TITLE_KEYWORDS =
  /\b(ceo|cto|cfo|coo|cmo|cio|founder|co-founder|president|chairperson|director|manager|engineer|developer|programmer|designer|architect|consultant|analyst|specialist|lead|head|vp|vice president|partner|associate|officer|coordinator|executive|strategist|sales|marketing|product|operations|researcher|scientist|advisor|counsel|attorney|lawyer|doctor|professor|instructor|editor|producer)\b/i;

const LEGAL_COMPANY_SUFFIXES =
  /\b(inc\.?|llc\.?|ltd\.?|llp\.?|plc\.?|corp\.?|corporation|company|co\.?|holdings|enterprises|industries|ventures|foundation|institute|university|bank)\b/i;

const COMPANY_SUFFIXES =
  /\b(inc\.?|llc\.?|ltd\.?|llp\.?|plc\.?|corp\.?|corporation|company|co\.?|studios?|labs?|technologies|technology|tech|solutions|group|consulting|ventures|partners|agency|digital|systems|global|enterprise|enterprises|industries|holdings|networks|media|interactive|collective|foundation|institute|university|bank|capital)\b/i;

const CONTACT_LABEL_PREFIX_REGEX =
  /^(?:e-?mail|mail|e|tel(?:ephone)?|phone|mob(?:ile)?|cell|ph|m|p|t|fax|web(?:site)?|url|site|w|office|direct|avtive|handle|social|ig|instagram|twitter|x|linkedin|github|facebook|fb)\s*[:\-]\s*/i;

/**
 * Normalizes and validates an email address.
 * Trims whitespace, converts to lowercase, and returns null when invalid.
 */
export function normalizeEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().toLowerCase();
  if (!cleaned || cleaned.length > 160) return null;
  return STRICT_EMAIL_REGEX.test(cleaned) ? cleaned : null;
}

/**
 * Normalizes a phone number while retaining actual country-code digits.
 * Never invents a missing country code and avoids duplicating a country code
 * present in both `countryCode` and `value`.
 * Mirrors Postgres `public.normalize_phone_for_match(p_phone, p_country_code)`.
 */
export function normalizePhone(
  value: string | null | undefined,
  countryCode?: string | null
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const hasExplicitPlus = trimmed.startsWith("+");
  const hasDoubleZero = !hasExplicitPlus && trimmed.startsWith("00");
  let valueDigits = trimmed.replace(/\D/g, "");
  if (hasDoubleZero) {
    valueDigits = valueDigits.slice(2);
  }
  if (!valueDigits) return null;

  // Explicit international prefix printed in `value`: keep as-is without duplicating countryCode.
  if (hasExplicitPlus || hasDoubleZero) {
    if (valueDigits.length < 7 || valueDigits.length > 15) return null;
    return `+${valueDigits}`;
  }

  let ccDigits = (countryCode ?? "").trim().replace(/\D/g, "");
  if (ccDigits.startsWith("00")) {
    ccDigits = ccDigits.slice(2);
  }

  if (ccDigits.length > 0 && ccDigits.length <= 4) {
    // Avoid duplicating country code when `value` already begins with it (e.g., cc="+1", val="14155550192").
    if (
      valueDigits.startsWith(ccDigits) &&
      valueDigits.length - ccDigits.length >= 7
    ) {
      if (valueDigits.length < 7 || valueDigits.length > 15) return null;
      return `+${valueDigits}`;
    }

    const combined = `${ccDigits}${valueDigits}`;
    if (combined.length < 7 || combined.length > 15) return null;
    return `+${combined}`;
  }

  // No country code supplied or printed — never invent one.
  if (valueDigits.length < 7 || valueDigits.length > 15) return null;
  return valueDigits;
}

/**
 * Normalizes an HTTP/HTTPS URL cleanly, rejecting non-web schemes such as `javascript:` or `mailto:`.
 */
export function normalizeWebsiteUrl(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  const cleaned = value.trim().replace(/[.,;)]+$/, "");
  if (!cleaned || cleaned.includes("@") || /\s/.test(cleaned)) return null;

  if (/^[a-z][a-z0-9+.-]*:/i.test(cleaned) && !/^https?:\/\//i.test(cleaned)) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `https://${cleaned}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || (host !== "localhost" && !host.includes("."))) {
      return null;
    }
    const pathname =
      parsed.pathname === "/" && !parsed.search && !parsed.hash
        ? ""
        : parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ""}${pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function isAvtiveHost(hostname: string, extraHosts: string[] = []): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "avtive.app" || lower.endsWith(".avtive.app")) return true;
  if (lower === "localhost" || lower === "127.0.0.1") return true;
  return extraHosts.some((h) => h.toLowerCase() === lower);
}

/**
 * Extracts a verified Avtive public profile slug strictly from an explicit Avtive URL
 * or Avtive handle. Third-party social handles (Instagram, LinkedIn, X, GitHub, etc.)
 * are NEVER treated as Avtive profile slugs.
 */
export function extractAvtiveSlugFromUrl(
  urlValue: string | null | undefined,
  extraAllowedHosts: string[] = []
): string | null {
  if (!urlValue) return null;
  const trimmed = urlValue.trim().replace(/[.,;)]+$/, "");
  if (!trimmed) return null;

  // Relative Avtive path `/p/<slug>`
  const relativeMatch = trimmed.match(/^\/p\/([a-zA-Z0-9][a-zA-Z0-9-]{1,48}[a-zA-Z0-9])\/?(?:[?#].*)?$/i);
  if (relativeMatch) {
    const slug = relativeMatch[1].toLowerCase();
    return VALID_AVTIVE_SLUG_REGEX.test(slug) ? slug : null;
  }

  const normalized = normalizeWebsiteUrl(trimmed);
  if (!normalized) return null;

  try {
    const parsed = new URL(normalized);
    if (!isAvtiveHost(parsed.hostname, extraAllowedHosts)) {
      return null;
    }
    const pathMatch = parsed.pathname.match(
      /^\/p\/([a-zA-Z0-9][a-zA-Z0-9-]{1,48}[a-zA-Z0-9])\/?$/i
    );
    if (!pathMatch) return null;
    const slug = pathMatch[1].toLowerCase();
    return VALID_AVTIVE_SLUG_REGEX.test(slug) ? slug : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes a recognized handle string (Avtive `/p/slug`, `avtive:@slug`, `@handle`,
 * or platform-qualified social handle like `instagram:@user` / `linkedin:user`).
 */
export function normalizeHandle(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/[.,;)]+$/, "");
  if (!trimmed || trimmed.length > 120) return null;

  // Reject emails accidentally entered as handles
  if (STRICT_EMAIL_REGEX.test(trimmed)) return null;

  // Explicit Avtive profile URL -> canonical `/p/<slug>`
  const avtiveSlugFromUrl = extractAvtiveSlugFromUrl(trimmed);
  if (avtiveSlugFromUrl) {
    return `/p/${avtiveSlugFromUrl}`;
  }

  // Explicit Avtive prefix (`avtive:@slug`, `avtive/slug`, `avtive: slug`)
  const explicitAvtive = trimmed.match(
    /^avtive(?:\.app)?\s*[:/]\s*(?:p\/)?@?([a-zA-Z0-9][a-zA-Z0-9-]{1,48}[a-zA-Z0-9])$/i
  );
  if (explicitAvtive) {
    return `/p/${explicitAvtive[1].toLowerCase()}`;
  }

  // Third-party social URL -> `<platform>:<username>` (explicitly marked non-Avtive!)
  const normalizedUrl = normalizeWebsiteUrl(trimmed);
  if (normalizedUrl) {
    try {
      const parsed = new URL(normalizedUrl);
      for (const social of SOCIAL_HOST_TO_PLATFORM) {
        if (social.pattern.test(parsed.hostname)) {
          const username = social.extractUsername(parsed.pathname);
          if (username) {
            return `${social.platform}:${username.toLowerCase()}`;
          }
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  // Labeled third-party social handle (`instagram:@foo`, `ig:@foo`, `linkedin:foo`, `x:@foo`)
  const extMatch = trimmed.match(EXTERNAL_PLATFORM_PREFIX_REGEX);
  if (extMatch) {
    const rawPlatform = extMatch[1].toLowerCase();
    const platform =
      rawPlatform === "ig" || rawPlatform === "insta"
        ? "instagram"
        : rawPlatform === "li"
          ? "linkedin"
          : rawPlatform === "twitter"
            ? "x"
            : rawPlatform === "gh"
              ? "github"
              : rawPlatform === "fb"
                ? "facebook"
                : rawPlatform === "tt"
                  ? "tiktok"
                  : rawPlatform;
    const rawUser = extMatch[2].trim().replace(/^@+/, "").toLowerCase();
    if (rawUser && /^[a-z0-9][a-z0-9._-]{1,48}$/.test(rawUser)) {
      return `${platform}:@${rawUser}`;
    }
    return null;
  }

  // Bare `@handle` or handle token
  if (SIMPLE_HANDLE_REGEX.test(trimmed)) {
    const clean = trimmed.replace(/^@+/, "").toLowerCase();
    if (clean.length >= 2 && clean.length <= 50) {
      return `@${clean}`;
    }
  }

  return null;
}

/**
 * Resolves an Avtive `username_slug` ONLY from explicit Avtive URLs (`/p/slug`, `avtive.app/p/slug`)
 * or explicit Avtive handles (`avtive:@slug`, `avtive:slug`, `avtive/slug`, `avtive.app/@slug`).
 * Returns `null` for bare `@handles` and for Instagram, LinkedIn, X, GitHub, Facebook, TikTok,
 * or any other third-party social handle so third-party usernames are never mistaken for Avtive slugs.
 */
export function extractAvtiveSlug(
  input: {
    handle?: string | null;
    website?: string | null;
  },
  extraAllowedHosts: string[] = []
): string | null {
  // 1. Explicit Avtive URL in handle field
  const fromHandleUrl = extractAvtiveSlugFromUrl(input.handle, extraAllowedHosts);
  if (fromHandleUrl) return fromHandleUrl;

  // 2. Explicit Avtive URL in website field
  const fromWebsiteUrl = extractAvtiveSlugFromUrl(input.website, extraAllowedHosts);
  if (fromWebsiteUrl) return fromWebsiteUrl;

  // 3. Explicit Avtive handle (`avtive:@slug`, `avtive:slug`, `avtive/slug`, `avtive.app/@slug`)
  const rawHandle = (input.handle ?? "").trim();
  if (!rawHandle) return null;

  // Never treat third-party platform prefixes or third-party URLs as Avtive slugs
  if (EXTERNAL_PLATFORM_PREFIX_REGEX.test(rawHandle)) return null;
  if (normalizeWebsiteUrl(rawHandle)) {
    const atUrlMatch = rawHandle.match(
      /^(?:https?:\/\/)?(?:www\.)?avtive\.app\/@([a-zA-Z0-9][a-zA-Z0-9-]{1,48}[a-zA-Z0-9])\/?$/i
    );
    if (atUrlMatch) {
      const slug = atUrlMatch[1].toLowerCase();
      return VALID_AVTIVE_SLUG_REGEX.test(slug) ? slug : null;
    }
    return null;
  }

  const explicitAvtive = rawHandle.match(
    /^avtive(?:\.app)?\s*(?:[:/]|\s+)\s*(?:p\/)?@?([a-zA-Z0-9][a-zA-Z0-9-]{1,48}[a-zA-Z0-9])$/i
  );
  if (explicitAvtive) {
    const slug = explicitAvtive[1].toLowerCase();
    return VALID_AVTIVE_SLUG_REGEX.test(slug) ? slug : null;
  }

  return null;
}

function classifyUrl(
  rawUrl: string
): {
  kind: "avtive" | "social" | "website";
  normalizedUrl: string;
  handle: string | null;
} | null {
  const avtiveSlug = extractAvtiveSlugFromUrl(rawUrl);
  const normalizedUrl = normalizeWebsiteUrl(rawUrl);
  if (avtiveSlug) {
    return {
      kind: "avtive",
      normalizedUrl: normalizedUrl || `/p/${avtiveSlug}`,
      handle: `/p/${avtiveSlug}`,
    };
  }

  if (!normalizedUrl) return null;

  try {
    const parsed = new URL(normalizedUrl);
    for (const social of SOCIAL_HOST_TO_PLATFORM) {
      if (social.pattern.test(parsed.hostname)) {
        const username = social.extractUsername(parsed.pathname);
        return {
          kind: "social",
          normalizedUrl,
          handle: username ? `${social.platform}:${username.toLowerCase()}` : null,
        };
      }
    }
  } catch {
    return null;
  }

  return {
    kind: "website",
    normalizedUrl,
    handle: null,
  };
}

/**
 * Conservatively parses structured business card fields from raw OCR text.
 * Supports varied card layouts, inline multi-field lines, case-insensitive emails,
 * international phone numbers, URLs with or without `https://`, `@handles`, and `/p/slug` Avtive links.
 * Never fabricates missing fields.
 */
export function parseBusinessCardText(rawText: string): ExtractedBusinessCard {
  const trimmedRaw = rawText.trim();
  const normalizedLines = rawText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length >= 2);

  // 1. Extract email (case-insensitive, horizontal spaces only so newlines are never collapsed!)
  const sanitizedForEmail = rawText
    .replace(/[ \t]*\(at\)[ \t]*/gi, "@")
    .replace(/([a-z0-9._%+-])[ \t]*@[ \t]*([a-z0-9.-]+)/gi, "$1@$2");
  const emailMatch = sanitizedForEmail.match(TEXT_EMAIL_REGEX);
  const email = emailMatch ? normalizeEmail(emailMatch[0]) ?? "" : "";
  const emailLocalTokens = email
    ? email
        .split("@")[0]
        .toLowerCase()
        .split(/[._-]+/)
        .filter((t) => t.length >= 2)
    : [];
  const emailDomainRoot = (() => {
    if (!email) return "";
    const host = (email.split("@")[1] ?? "").toLowerCase();
    if (/^(gmail|yahoo|hotmail|outlook|icloud|proton|live|aol)\./.test(host)) {
      return "";
    }
    return host.split(".")[0] ?? "";
  })();

  // 2. Extract URLs (distinguishing Avtive URLs, social profile URLs, and websites)
  let website = "";
  let avtiveHandle = "";
  let socialHandle = "";
  let fallbackAvtiveUrl = "";
  const matchedRawUrls: string[] = [];

  // Check relative `/p/slug` paths anywhere in text first
  const relativeAvtiveMatch = rawText.match(RELATIVE_AVTIVE_PATH_REGEX);
  if (relativeAvtiveMatch) {
    avtiveHandle = `/p/${relativeAvtiveMatch[2].toLowerCase()}`;
    matchedRawUrls.push(relativeAvtiveMatch[1]);
  }

  const textWithoutEmail = email
    ? sanitizedForEmail.replace(
        new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
        " "
      )
    : sanitizedForEmail;

  const urlMatches = textWithoutEmail.match(URL_CANDIDATE_REGEX) ?? [];
  for (const rawCandidate of urlMatches) {
    const cleaned = rawCandidate.replace(/[.,;)]+$/, "");
    // Avoid mistaking e.g. "Dr. Smith" or decimal numbers for URLs
    if (!/[a-zA-Z]/.test(cleaned)) continue;
    // Skip bare non-TLD tokens like "ali.raza" when they don't start with http/www
    if (
      !/^(?:https?:\/\/|www\.)/i.test(cleaned) &&
      !cleaned.includes("/") &&
      !/\.(?:com|io|org|net|co|app|dev|ai|edu|gov|biz|info|me|uk|pk|de|fr|es|it|nl|au|ca|in|ae|sa|sg|jp|tech|studio|agency|digital|cloud|design|health|group|labs|solutions|consulting|global|media|systems|capital|ventures|partners|club|xyz|online|site|store|shop|pro|tv|cc|us|eu)(?:$|[?#])/i.test(
        cleaned
      )
    ) {
      continue;
    }
    const classified = classifyUrl(cleaned);
    if (!classified) continue;

    matchedRawUrls.push(cleaned);
    if (classified.kind === "avtive") {
      if (!avtiveHandle && classified.handle) avtiveHandle = classified.handle;
      if (!fallbackAvtiveUrl) fallbackAvtiveUrl = classified.normalizedUrl;
    } else if (classified.kind === "social") {
      if (!socialHandle && classified.handle) socialHandle = classified.handle;
    } else if (!website) {
      website = classified.normalizedUrl;
    }
  }

  if (!website && fallbackAvtiveUrl && /^https?:\/\//i.test(fallbackAvtiveUrl)) {
    website = fallbackAvtiveUrl;
  }

  // 3. Extract Phone (strip emails and URLs first; prefer Mob/Phone/Tel over Fax)
  let phone = "";
  let matchedRawPhone = "";
  let fallbackFaxPhone = "";
  let fallbackFaxRaw = "";
  for (const line of normalizedLines) {
    let cleaned = line.replace(TEXT_EMAIL_REGEX, " ");
    for (const u of matchedRawUrls) {
      cleaned = cleaned.replace(u, " ");
    }
    const isFaxOnlyLine =
      /^\s*(?:fax|f)\s*[:\-]/i.test(cleaned) &&
      !/\b(?:mob|mobile|cell|tel|phone|direct|office|m|p|t)\b/i.test(cleaned);
    const matches = cleaned.match(PHONE_REGEX) ?? [];
    for (const candidate of matches) {
      const normalized = normalizePhone(candidate);
      if (!normalized) continue;
      if (isFaxOnlyLine) {
        if (!fallbackFaxPhone) {
          fallbackFaxPhone = candidate.trim().replace(/[.,;]+$/, "");
          fallbackFaxRaw = candidate.trim();
        }
        continue;
      }
      phone = candidate.trim().replace(/[.,;]+$/, "");
      matchedRawPhone = candidate.trim();
      break;
    }
    if (phone) break;
  }
  if (!phone && fallbackFaxPhone) {
    phone = fallbackFaxPhone;
    matchedRawPhone = fallbackFaxRaw;
  }

  // 4. Extract Handle (priority: explicit Avtive URL/handle > labeled social handle > bare @handle > social URL)
  let handle = avtiveHandle;
  const matchedRawHandles: string[] = [];

  let textWithoutUrls = textWithoutEmail;
  for (const u of matchedRawUrls) {
    textWithoutUrls = textWithoutUrls.replace(u, " ");
  }

  if (!handle) {
    const avtiveLabeled = textWithoutUrls.match(LABELED_AVTIVE_IN_TEXT_REGEX);
    if (avtiveLabeled) {
      handle = `/p/${avtiveLabeled[1].toLowerCase()}`;
      matchedRawHandles.push(avtiveLabeled[0]);
    }
  }

  if (!handle) {
    const labeledExternal = textWithoutUrls.match(LABELED_EXTERNAL_IN_TEXT_REGEX);
    if (labeledExternal && !/^(?:https?|www)$/i.test(labeledExternal[2])) {
      const normalizedExt = normalizeHandle(`${labeledExternal[1]}:${labeledExternal[2]}`);
      if (normalizedExt) {
        handle = normalizedExt;
        matchedRawHandles.push(labeledExternal[0]);
      }
    }
  }

  if (!handle) {
    // Look for a standalone `@handle` token (strictly not inside an email address or URL)
    const bareHandleMatch = textWithoutUrls.match(
      /(?:^|[\s(|/])(@[a-zA-Z0-9][a-zA-Z0-9._-]{1,48})(?=$|[\s.,;|)])/
    );
    if (bareHandleMatch) {
      const normalizedBare = normalizeHandle(bareHandleMatch[1]);
      if (normalizedBare) {
        // If a third-party social URL with the same username was already detected on the card,
        // retain the platform prefix so it is never treated as an Avtive slug.
        const bareUser = normalizedBare.replace(/^@/, "");
        const socialMatchesBare =
          socialHandle &&
          socialHandle.split(":").slice(1).join(":").replace(/^@/, "") === bareUser;
        handle = socialMatchesBare ? socialHandle : normalizedBare;
        matchedRawHandles.push(bareHandleMatch[1]);
      }
    }
  }

  if (!handle && socialHandle) {
    handle = socialHandle;
  }

  // 5. Extract Address, Name, Title, and Company from remaining non-contact segments
  const candidateSegments: string[] = [];
  const addressParts: string[] = [];
  const ADDRESS_KEYWORD_REGEX =
    /\b(street|st\.?|ave\.?|avenue|road|rd\.?|floor|fl\.?|suite|ste\.?|blvd|boulevard|lane|ln\.?|drive|dr\.?|parkway|pkwy|plaza|tower|building|bldg|p\.?o\.?\s*box|district|sector|block|office\s*#?\d+|room\s*#?\d+)\b/i;

  for (const line of normalizedLines) {
    let cleaned = line;
    if (email) {
      cleaned = cleaned.replace(
        new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
        " | "
      );
    }
    if (matchedRawPhone) {
      cleaned = cleaned.replace(matchedRawPhone, " | ");
    }
    for (const u of matchedRawUrls) {
      cleaned = cleaned.replace(u, " | ");
    }
    for (const h of matchedRawHandles) {
      cleaned = cleaned.replace(h, " | ");
    }
    // Remove bare @handle occurrences from identity text
    cleaned = cleaned.replace(/(?:^|\s)@[a-zA-Z0-9][a-zA-Z0-9._-]{1,48}/g, " | ");

    // Split multi-part inline lines (`|`, `•`, `·`, `—`, `–`, ` - `)
    const parts = cleaned.split(/\s*(?:\||•|·|—|–| - )\s*/);
    for (const rawPart of parts) {
      const part = rawPart
        .replace(CONTACT_LABEL_PREFIX_REGEX, "")
        .replace(/^[.,:;/\-]+|[,:;/\-]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (part.length < 2) continue;
      if (/^[\d\s\-()+.,/#]+$/.test(part)) continue;
      if (
        ADDRESS_KEYWORD_REGEX.test(part) ||
        /\b\d{5}(?:-\d{4})?\b/.test(part)
      ) {
        if (part.length <= 160 && !addressParts.includes(part)) {
          addressParts.push(part);
        }
        continue;
      }
      // Skip leftover lone contact labels like "Tel", "Email", "Web", "Instagram"
      if (
        /^(?:e-?mail|mail|tel|telephone|phone|mobile|mob|cell|fax|web|website|url|address|addr|avtive|instagram|ig|twitter|x|linkedin|github|facebook|fb)$/i.test(
          part
        )
      ) {
        continue;
      }

      // Split "Full Name, Job Title" inline comma format when right half is clearly a title
      const commaParts = part.split(/\s*,\s*/);
      if (
        commaParts.length === 2 &&
        TITLE_KEYWORDS.test(commaParts[1]) &&
        !TITLE_KEYWORDS.test(commaParts[0]) &&
        !COMPANY_SUFFIXES.test(commaParts[1])
      ) {
        candidateSegments.push(commaParts[0].trim(), commaParts[1].trim());
      } else {
        candidateSegments.push(part);
      }
    }
  }

  const address = addressParts.join(", ").slice(0, 220);
  let name = "";
  let title = "";
  let company = "";

  // First pass: detect explicit Job Title and explicit Company (including email-domain match!)
  for (const segment of candidateSegments) {
    if (!title && TITLE_KEYWORDS.test(segment) && !LEGAL_COMPANY_SUFFIXES.test(segment)) {
      title = segment.slice(0, 100);
      continue;
    }
    if (!company && COMPANY_SUFFIXES.test(segment)) {
      company = segment.slice(0, 100);
      continue;
    }
    if (
      !company &&
      emailDomainRoot.length >= 3 &&
      segment.toLowerCase().replace(/[^a-z0-9]/g, "").includes(emailDomainRoot) &&
      !emailLocalTokens.some((tok) => segment.toLowerCase().includes(tok))
    ) {
      company = segment.slice(0, 100);
    }
  }

  // Second pass: prefer segment matching email local-part tokens (e.g. "john.smith@...") as person's name
  if (!name && emailLocalTokens.length > 0) {
    for (const segment of candidateSegments) {
      if (segment === title || segment === company) continue;
      const lower = segment.toLowerCase();
      if (
        emailLocalTokens.some((tok) => new RegExp(`\\b${tok}\\b`, "i").test(lower)) &&
        /^[A-Za-z\s.'-]+$/.test(segment) &&
        !TITLE_KEYWORDS.test(segment) &&
        !COMPANY_SUFFIXES.test(segment)
      ) {
        name = segment.slice(0, 100);
        break;
      }
    }
  }

  // Third pass: detect person's full name (2–4 alphabetic words, avoiding ALL-CAPS brand names if another candidate fits)
  if (!name) {
    const personCandidates = candidateSegments.filter((segment) => {
      if (segment === title || segment === company) return false;
      const words = segment.split(/\s+/);
      return (
        words.length >= 2 &&
        words.length <= 4 &&
        words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w)) &&
        !TITLE_KEYWORDS.test(segment) &&
        !COMPANY_SUFFIXES.test(segment)
      );
    });
    const titleCaseCandidate = personCandidates.find((s) => s !== s.toUpperCase());
    if (titleCaseCandidate) {
      name = titleCaseCandidate.slice(0, 100);
    } else if (personCandidates[0]) {
      name = personCandidates[0].slice(0, 100);
    }
  }

  // Fourth pass: fallback for remaining segments if name or company is still empty
  for (const segment of candidateSegments) {
    if (segment === name || segment === title || segment === company) continue;
    if (!name && segment.length <= 60 && /^[A-Za-z\s.'-]+$/.test(segment)) {
      name = segment;
    } else if (!company && segment.length <= 80) {
      company = segment;
    }
  }

  return {
    name,
    title,
    email,
    phone,
    company,
    website,
    ...(address ? { address } : {}),
    handle,
    rawText: trimmedRaw,
  };
}

/**
 * Generates a deterministic deduplication key for scanned business cards using normalized identifiers.
 * Priority: 1. Email -> 2. Phone -> 3. Reliable handle -> 4. Name + Company fallback.
 */
export function buildCardScanDedupeKey(input: {
  email?: string | null;
  phone?: string | null;
  countryCode?: string | null;
  handle?: string | null;
  name: string;
  company?: string | null;
}): string {
  const normalizedEmail = normalizeEmail(input.email);
  if (normalizedEmail) return `card_scan:email:${normalizedEmail}`;

  const normalizedPhone = normalizePhone(input.phone, input.countryCode);
  if (normalizedPhone) {
    const digitsOnly = normalizedPhone.replace(/\D/g, "");
    return `card_scan:phone:${digitsOnly}`;
  }

  const normalizedHandle = normalizeHandle(input.handle);
  if (normalizedHandle && normalizedHandle.replace(/[^a-z0-9]/gi, "").length >= 2) {
    return `card_scan:handle:${normalizedHandle.toLowerCase()}`;
  }

  const cleanName = input.name.trim().toLowerCase().replace(/\s+/g, " ");
  const cleanCompany = (input.company ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return `card_scan:name:${cleanName}|${cleanCompany}`;
}
