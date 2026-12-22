import crypto from "node:crypto";
import {
  normalizeWaitlistEmail,
  normalizeWaitlistPhone,
} from "./waitlist.schemas";

export type LegacyExportFormat = "csv" | "json" | "ndjson" | "firestore_json";

export type LegacySourceSystem =
  | "legacy_firebase_export"
  | "legacy_csv_export"
  | "legacy_json_export"
  | "legacy_sql_export";

export type LegacyRawRecord = {
  rowNumber: number;
  legacySourceId: string | null;
  raw: Record<string, unknown>;
};

export type NormalizedLegacyLead = {
  rowNumber: number;
  legacySourceId: string | null;
  sourceSystem: LegacySourceSystem;
  fullName: string;
  email: string;
  emailNormalized: string;
  phone: string | null;
  phoneNormalized: string | null;
  role: string | null;
  consentSource: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  refCode: string | null;
  isSubscribed: boolean;
  unsubscribeReason: string | null;
  unsubscribedAt: string | null;
  legacyCreatedAt: string | null;
  legacyRawPayload: Record<string, unknown>;
};

export type RowIssue = {
  rowNumber: number;
  legacySourceId: string | null;
  action: "skipped" | "failed";
  reason: string;
};

export type LegacyParseSummary = {
  detectedFormat: LegacyExportFormat;
  sourceSha256: string;
  totalRows: number;
  validRecords: NormalizedLegacyLead[];
  issues: RowIssue[];
  discoveredFields: string[];
  unmappedFields: string[];
};

export type ExistingWaitlistSnapshot = {
  id: string;
  email_normalized: string;
  phone_normalized: string | null;
  source_system: string;
  legacy_source_id: string | null;
  is_subscribed: boolean;
  legacy_created_at: string | null;
  updated_at: string;
  created_at: string;
};

export type PlannedLegacyAction =
  | { kind: "create"; record: NormalizedLegacyLead }
  | {
      kind: "update";
      existingId: string;
      record: NormalizedLegacyLead;
      reason: string;
    }
  | { kind: "skip"; record: NormalizedLegacyLead; reason: string };

export type LegacyImportPlan = {
  creates: Array<{ kind: "create"; record: NormalizedLegacyLead }>;
  updates: Array<{
    kind: "update";
    existingId: string;
    record: NormalizedLegacyLead;
    reason: string;
  }>;
  skips: Array<{ kind: "skip"; record: NormalizedLegacyLead; reason: string }>;
};

const KNOWN_SOURCE_KEYS = new Set([
  "id",
  "_id",
  "docid",
  "doc_id",
  "uid",
  "userid",
  "user_id",
  "legacy_id",
  "name",
  "full_name",
  "fullname",
  "full name",
  "email",
  "email_address",
  "emailaddress",
  "phone",
  "phone_number",
  "phonenumber",
  "mobile",
  "role",
  "user_role",
  "persona",
  "account_type",
  "createdat",
  "created_at",
  "timestamp",
  "submitted_at",
  "registered_at",
  "issubscribed",
  "is_subscribed",
  "subscribed",
  "unsubscribereason",
  "unsubscribe_reason",
  "unsubscribedat",
  "unsubscribed_at",
  "consent_source",
  "source",
  "utm_source",
  "utmsource",
  "utm_medium",
  "utmmedium",
  "utm_campaign",
  "utmcampaign",
  "utm_term",
  "utmterm",
  "utm_content",
  "utmcontent",
  "ref",
  "ref_code",
  "referral_code",
]);

const EMAIL_VALIDATION_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sha256Text(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function unwrapFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val !== "object") return val;

  const obj = val as Record<string, unknown>;
  if ("stringValue" in obj && typeof obj.stringValue === "string") {
    return obj.stringValue;
  }
  if ("booleanValue" in obj && typeof obj.booleanValue === "boolean") {
    return obj.booleanValue;
  }
  if ("integerValue" in obj) {
    return Number(obj.integerValue);
  }
  if ("doubleValue" in obj) {
    return Number(obj.doubleValue);
  }
  if ("timestampValue" in obj && typeof obj.timestampValue === "string") {
    return obj.timestampValue;
  }
  if ("nullValue" in obj) {
    return null;
  }
  if (
    "mapValue" in obj &&
    obj.mapValue &&
    typeof obj.mapValue === "object" &&
    "fields" in (obj.mapValue as Record<string, unknown>)
  ) {
    const fields = (obj.mapValue as { fields?: Record<string, unknown> }).fields;
    if (fields && typeof fields === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) {
        out[k] = unwrapFirestoreValue(v);
      }
      return out;
    }
  }
  if (
    "arrayValue" in obj &&
    obj.arrayValue &&
    typeof obj.arrayValue === "object" &&
    "values" in (obj.arrayValue as Record<string, unknown>)
  ) {
    const values = (obj.arrayValue as { values?: unknown[] }).values;
    if (Array.isArray(values)) {
      return values.map(unwrapFirestoreValue);
    }
  }
  return val;
}

export function parseLegacyTimestamp(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;

  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000;
    const dt = new Date(ms);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{10,13}$/.test(trimmed)) {
      const num = Number(trimmed);
      const ms = trimmed.length >= 13 ? num : num * 1000;
      const dt = new Date(ms);
      return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
    }
    const dt = new Date(trimmed);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const seconds =
      typeof obj._seconds === "number"
        ? obj._seconds
        : typeof obj.seconds === "number"
          ? obj.seconds
          : null;
    if (seconds !== null && Number.isFinite(seconds)) {
      const nanos =
        typeof obj._nanoseconds === "number"
          ? obj._nanoseconds
          : typeof obj.nanoseconds === "number"
            ? obj.nanoseconds
            : 0;
      const dt = new Date(seconds * 1000 + Math.floor(nanos / 1e6));
      return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
    }
  }

  return null;
}

function parseLegacyBoolean(value: unknown, fallback = true): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (["false", "0", "no", "unsubscribed", "opted_out"].includes(lower)) {
      return false;
    }
    if (["true", "1", "yes", "subscribed"].includes(lower)) {
      return true;
    }
  }
  return fallback;
}

function getFieldInsensitive(
  obj: Record<string, unknown>,
  candidates: string[]
): unknown {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    lowerMap.set(k.trim().toLowerCase(), v);
  }
  for (const key of candidates) {
    if (lowerMap.has(key)) {
      const val = lowerMap.get(key);
      if (val !== undefined && val !== null && val !== "") {
        return val;
      }
    }
  }
  return undefined;
}

function asCleanString(value: unknown, maxLen = 250): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

/**
 * RFC 4180-compatible CSV parser supporting quoted fields, embedded commas,
 * escaped quotes (`""`), and CRLF/LF line breaks.
 */
export function parseCsvRows(content: string): Record<string, string>[] {
  const cleanContent = content.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < cleanContent.length; i++) {
    const char = cleanContent[i];
    const next = cleanContent[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (char === "\r" && next === "\n") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i++;
    } else if (char === "\n" || char === "\r") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((r) => r.some((cell) => cell.trim() !== ""));
  if (nonEmptyRows.length < 2) return [];

  const headers = nonEmptyRows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < nonEmptyRows.length; r++) {
    const row = nonEmptyRows[r];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;
      obj[header] = (row[c] ?? "").trim();
    }
    records.push(obj);
  }

  return records;
}

function extractRawRecordsFromJson(
  parsed: unknown
): { format: LegacyExportFormat; records: LegacyRawRecord[] } {
  // Case 1: Array of record objects
  if (Array.isArray(parsed)) {
    return {
      format: "json",
      records: parsed.map((item, idx) => {
        const obj =
          item && typeof item === "object" && !Array.isArray(item)
            ? (item as Record<string, unknown>)
            : {};
        const docId = asCleanString(
          getFieldInsensitive(obj, [
            "id",
            "_id",
            "docid",
            "doc_id",
            "uid",
            "userid",
            "user_id",
            "legacy_id",
          ]),
          128
        );
        return { rowNumber: idx + 1, legacySourceId: docId, raw: obj };
      }),
    };
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("JSON export must be an array or object containing records.");
  }

  const root = parsed as Record<string, unknown>;

  // Case 2: Firestore REST export `{ documents: [{ name: ".../Users/<id>", fields: {...} }] }`
  if (Array.isArray(root.documents)) {
    const records: LegacyRawRecord[] = root.documents.map((doc, idx) => {
      const docObj = (doc ?? {}) as Record<string, unknown>;
      const docName = typeof docObj.name === "string" ? docObj.name : "";
      const docId = docName ? docName.split("/").pop() ?? null : null;
      const fieldsObj =
        docObj.fields && typeof docObj.fields === "object"
          ? (docObj.fields as Record<string, unknown>)
          : docObj;
      const unwrapped: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fieldsObj)) {
        unwrapped[k] = unwrapFirestoreValue(v);
      }
      return {
        rowNumber: idx + 1,
        legacySourceId: docId,
        raw: unwrapped,
      };
    });
    return { format: "firestore_json", records };
  }

  // Case 3: Firestore Admin backup `{ __collections__: { Users: { "<docId>": { ... } } } }`
  if (
    root.__collections__ &&
    typeof root.__collections__ === "object" &&
    !Array.isArray(root.__collections__)
  ) {
    const collections = root.__collections__ as Record<string, unknown>;
    const usersCollection =
      collections.Users ??
      collections.users ??
      Object.values(collections).find(
        (v) => v && typeof v === "object" && !Array.isArray(v)
      );
    if (usersCollection && typeof usersCollection === "object") {
      const entries = Object.entries(
        usersCollection as Record<string, unknown>
      );
      return {
        format: "firestore_json",
        records: entries.map(([docId, value], idx) => ({
          rowNumber: idx + 1,
          legacySourceId: docId,
          raw:
            value && typeof value === "object" && !Array.isArray(value)
              ? (value as Record<string, unknown>)
              : {},
        })),
      };
    }
  }

  // Case 4: Wrapped array `{ Users: [...] }`, `{ users: [...] }`, `{ data: [...] }`, `{ records: [...] }`
  for (const wrapperKey of ["Users", "users", "waitlist", "leads", "records", "data"]) {
    const candidate = root[wrapperKey];
    if (Array.isArray(candidate)) {
      return extractRawRecordsFromJson(candidate);
    }
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      const entries = Object.entries(candidate as Record<string, unknown>);
      return {
        format: "firestore_json",
        records: entries.map(([docId, value], idx) => ({
          rowNumber: idx + 1,
          legacySourceId: docId,
          raw:
            value && typeof value === "object" && !Array.isArray(value)
              ? (value as Record<string, unknown>)
              : {},
        })),
      };
    }
  }

  // Case 5: Flat Firestore doc-id map `{ "abc123": { email: "...", name: "..." } }`
  const rootValues = Object.values(root);
  if (
    rootValues.length > 0 &&
    rootValues.every((v) => v && typeof v === "object" && !Array.isArray(v))
  ) {
    return {
      format: "firestore_json",
      records: Object.entries(root).map(([docId, value], idx) => ({
        rowNumber: idx + 1,
        legacySourceId: docId,
        raw: value as Record<string, unknown>,
      })),
    };
  }

  throw new Error(
    "Unrecognized JSON export structure. Expected an array of records, Firestore document export, or `{ Users: ... }` object."
  );
}

/**
 * Parses, validates, normalizes, and deduplicates a legacy website export file
 * without mutating any database state.
 */
export function parseLegacyExportContent(
  content: string,
  formatHint: LegacyExportFormat | "auto" = "auto",
  filename = ""
): LegacyParseSummary {
  const sourceSha256 = sha256Text(content);
  const trimmed = content.trim();
  const ext = filename.toLowerCase().split(".").pop() ?? "";

  let detectedFormat: LegacyExportFormat;
  let rawRecords: LegacyRawRecord[];

  if (
    formatHint === "csv" ||
    (formatHint === "auto" &&
      (ext === "csv" || (!trimmed.startsWith("{") && !trimmed.startsWith("["))))
  ) {
    detectedFormat = "csv";
    const csvRows = parseCsvRows(content);
    rawRecords = csvRows.map((row, idx) => ({
      rowNumber: idx + 2, // Row 1 is CSV header
      legacySourceId: asCleanString(
        getFieldInsensitive(row, [
          "id",
          "_id",
          "docid",
          "doc_id",
          "uid",
          "userid",
          "user_id",
          "legacy_id",
        ]),
        128
      ),
      raw: row,
    }));
  } else if (
    formatHint === "ndjson" ||
    (formatHint === "auto" && (ext === "ndjson" || ext === "jsonl"))
  ) {
    detectedFormat = "ndjson";
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    rawRecords = lines.map((line, idx) => {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      return {
        rowNumber: idx + 1,
        legacySourceId: asCleanString(
          getFieldInsensitive(parsed, [
            "id",
            "_id",
            "docid",
            "doc_id",
            "uid",
            "userid",
            "user_id",
            "legacy_id",
          ]),
          128
        ),
        raw: parsed,
      };
    });
  } else {
    const parsedJson = JSON.parse(trimmed) as unknown;
    const extracted = extractRawRecordsFromJson(parsedJson);
    detectedFormat =
      formatHint === "firestore_json" ? "firestore_json" : extracted.format;
    rawRecords = extracted.records;
  }

  const sourceSystem: LegacySourceSystem =
    detectedFormat === "firestore_json"
      ? "legacy_firebase_export"
      : detectedFormat === "csv"
        ? "legacy_csv_export"
        : "legacy_json_export";

  const discoveredSet = new Set<string>();
  const unmappedSet = new Set<string>();
  const issues: RowIssue[] = [];
  const dedupedByEmail = new Map<string, NormalizedLegacyLead>();
  const seenSourceIds = new Set<string>();

  for (const item of rawRecords) {
    for (const key of Object.keys(item.raw)) {
      discoveredSet.add(key);
      if (!KNOWN_SOURCE_KEYS.has(key.trim().toLowerCase())) {
        unmappedSet.add(key);
      }
    }

    const rawEmail = asCleanString(
      getFieldInsensitive(item.raw, ["email", "email_address", "emailaddress"]),
      254
    );
    if (!rawEmail || !EMAIL_VALIDATION_REGEX.test(rawEmail)) {
      issues.push({
        rowNumber: item.rowNumber,
        legacySourceId: item.legacySourceId,
        action: "failed",
        reason: rawEmail
          ? "Invalid email address format"
          : "Missing required email address",
      });
      continue;
    }

    const emailNormalized = normalizeWaitlistEmail(rawEmail);
    const rawName = asCleanString(
      getFieldInsensitive(item.raw, ["name", "full_name", "fullname", "full name"]),
      120
    );
    const fallbackName = emailNormalized.split("@")[0] || "Legacy Subscriber";
    const fullName = rawName || fallbackName;

    const rawPhone = asCleanString(
      getFieldInsensitive(item.raw, ["phone", "phone_number", "phonenumber", "mobile"]),
      40
    );
    const phoneNormalized = rawPhone ? normalizeWaitlistPhone(rawPhone) : null;

    const role = asCleanString(
      getFieldInsensitive(item.raw, ["role", "user_role", "persona", "account_type"]),
      80
    );

    const legacyCreatedAt = parseLegacyTimestamp(
      getFieldInsensitive(item.raw, [
        "createdat",
        "created_at",
        "timestamp",
        "submitted_at",
        "registered_at",
      ])
    );

    const unsubscribedAt = parseLegacyTimestamp(
      getFieldInsensitive(item.raw, ["unsubscribedat", "unsubscribed_at"])
    );
    const unsubscribeReason = asCleanString(
      getFieldInsensitive(item.raw, ["unsubscribereason", "unsubscribe_reason"]),
      500
    );
    const rawSubscribed = getFieldInsensitive(item.raw, [
      "issubscribed",
      "is_subscribed",
      "subscribed",
    ]);
    const isSubscribed = unsubscribedAt
      ? false
      : parseLegacyBoolean(rawSubscribed, true);

    const consentSource =
      asCleanString(
        getFieldInsensitive(item.raw, ["consent_source", "source"]),
        80
      ) ||
      (detectedFormat === "firestore_json"
        ? "legacy_firestore_users"
        : `legacy_${detectedFormat}`);

    const normalized: NormalizedLegacyLead = {
      rowNumber: item.rowNumber,
      legacySourceId: item.legacySourceId,
      sourceSystem,
      fullName,
      email: rawEmail,
      emailNormalized,
      phone: rawPhone,
      phoneNormalized: phoneNormalized || null,
      role,
      consentSource,
      utmSource: asCleanString(
        getFieldInsensitive(item.raw, ["utm_source", "utmsource"]),
        80
      ),
      utmMedium: asCleanString(
        getFieldInsensitive(item.raw, ["utm_medium", "utmmedium"]),
        80
      ),
      utmCampaign: asCleanString(
        getFieldInsensitive(item.raw, ["utm_campaign", "utmcampaign"]),
        80
      ),
      utmTerm: asCleanString(
        getFieldInsensitive(item.raw, ["utm_term", "utmterm"]),
        80
      ),
      utmContent: asCleanString(
        getFieldInsensitive(item.raw, ["utm_content", "utmcontent"]),
        80
      ),
      refCode: asCleanString(
        getFieldInsensitive(item.raw, ["ref", "ref_code", "referral_code"]),
        80
      ),
      isSubscribed,
      unsubscribeReason,
      unsubscribedAt,
      legacyCreatedAt,
      legacyRawPayload: item.raw,
    };

    if (item.legacySourceId) {
      if (seenSourceIds.has(item.legacySourceId)) {
        issues.push({
          rowNumber: item.rowNumber,
          legacySourceId: item.legacySourceId,
          action: "skipped",
          reason: "Duplicate legacy_source_id within export batch",
        });
        continue;
      }
      seenSourceIds.add(item.legacySourceId);
    }

    const previous = dedupedByEmail.get(emailNormalized);
    if (previous) {
      const prevTs = previous.legacyCreatedAt
        ? Date.parse(previous.legacyCreatedAt)
        : 0;
      const nextTs = normalized.legacyCreatedAt
        ? Date.parse(normalized.legacyCreatedAt)
        : 0;

      // Preserve the newer duplicate within the batch; always respect an opt-out
      if (nextTs > prevTs) {
        issues.push({
          rowNumber: previous.rowNumber,
          legacySourceId: previous.legacySourceId,
          action: "skipped",
          reason: "Duplicate normalized email within export batch (superseded by newer row)",
        });
        dedupedByEmail.set(emailNormalized, {
          ...normalized,
          isSubscribed: previous.isSubscribed && normalized.isSubscribed,
          unsubscribedAt: normalized.unsubscribedAt ?? previous.unsubscribedAt,
          unsubscribeReason:
            normalized.unsubscribeReason ?? previous.unsubscribeReason,
        });
      } else {
        issues.push({
          rowNumber: item.rowNumber,
          legacySourceId: item.legacySourceId,
          action: "skipped",
          reason: "Duplicate normalized email within export batch",
        });
        if (!normalized.isSubscribed && previous.isSubscribed) {
          dedupedByEmail.set(emailNormalized, {
            ...previous,
            isSubscribed: false,
            unsubscribedAt: normalized.unsubscribedAt ?? previous.unsubscribedAt,
            unsubscribeReason:
              normalized.unsubscribeReason ?? previous.unsubscribeReason,
          });
        }
      }
      continue;
    }

    dedupedByEmail.set(emailNormalized, normalized);
  }

  return {
    detectedFormat,
    sourceSha256,
    totalRows: rawRecords.length,
    validRecords: Array.from(dedupedByEmail.values()),
    issues,
    discoveredFields: Array.from(discoveredSet).sort(),
    unmappedFields: Array.from(unmappedSet).sort(),
  };
}

/**
 * Plans idempotent create / update / skip operations against existing
 * `public.marketing_waitlist_leads` rows while guaranteeing:
 * - Newer application records are NEVER overwritten by older legacy rows
 * - Already-unsubscribed users are NEVER re-subscribed
 * - Duplicate phones or emails never cause batch crashes
 */
export function planLegacyImportOperations(
  records: NormalizedLegacyLead[],
  existingRows: ExistingWaitlistSnapshot[]
): LegacyImportPlan {
  const byEmail = new Map<string, ExistingWaitlistSnapshot>();
  const byPhone = new Map<string, ExistingWaitlistSnapshot>();
  const byLegacyKey = new Map<string, ExistingWaitlistSnapshot>();

  for (const row of existingRows) {
    byEmail.set(row.email_normalized, row);
    if (row.phone_normalized) {
      byPhone.set(row.phone_normalized, row);
    }
    if (row.legacy_source_id) {
      byLegacyKey.set(`${row.source_system}:${row.legacy_source_id}`, row);
    }
  }

  const creates: LegacyImportPlan["creates"] = [];
  const updates: LegacyImportPlan["updates"] = [];
  const skips: LegacyImportPlan["skips"] = [];
  const claimedPhones = new Set<string>();

  for (const record of records) {
    const existingByLegacy = record.legacySourceId
      ? byLegacyKey.get(`${record.sourceSystem}:${record.legacySourceId}`)
      : undefined;
    const existingByEmail = byEmail.get(record.emailNormalized);
    const existing = existingByLegacy ?? existingByEmail;

    if (existing) {
      // Never overwrite a live main-app web_marketing signup with an older legacy export
      if (existing.source_system === "web_marketing") {
        // Exception: propagate a confirmed legacy opt-out if the user is still subscribed
        if (!record.isSubscribed && existing.is_subscribed) {
          updates.push({
            kind: "update",
            existingId: existing.id,
            record,
            reason: "Propagated confirmed legacy unsubscribe status onto existing record",
          });
        } else {
          skips.push({
            kind: "skip",
            record,
            reason: "Existing web_marketing record preserved (never overwrite newer app record)",
          });
        }
        continue;
      }

      const existingTs = Date.parse(
        existing.legacy_created_at ?? existing.updated_at ?? existing.created_at
      );
      const incomingTs = record.legacyCreatedAt
        ? Date.parse(record.legacyCreatedAt)
        : 0;

      // Only update if legacy export brings a confirmed unsubscribe or strictly newer legacy timestamp
      if (!record.isSubscribed && existing.is_subscribed) {
        updates.push({
          kind: "update",
          existingId: existing.id,
          record,
          reason: "Synced legacy unsubscribe preference onto existing imported lead",
        });
      } else if (incomingTs > existingTs) {
        updates.push({
          kind: "update",
          existingId: existing.id,
          record: {
            ...record,
            isSubscribed: existing.is_subscribed && record.isSubscribed,
          },
          reason: "Updated older legacy record with newer export timestamp",
        });
      } else {
        skips.push({
          kind: "skip",
          record,
          reason: "Idempotent skip: identical or newer record already exists in database",
        });
      }
      continue;
    }

    // Prevent unique phone collision with a different email already in DB or batch
    if (record.phoneNormalized) {
      if (
        byPhone.has(record.phoneNormalized) ||
        claimedPhones.has(record.phoneNormalized)
      ) {
        skips.push({
          kind: "skip",
          record,
          reason: "Skipped due to duplicate normalized phone belonging to another subscriber",
        });
        continue;
      }
      claimedPhones.add(record.phoneNormalized);
    }

    creates.push({ kind: "create", record });
  }

  return { creates, updates, skips };
}
