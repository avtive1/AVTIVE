#!/usr/bin/env node
/**
 * Avtive Controlled Legacy Data Import CLI
 *
 * Safely validates, dry-runs, commits, or rolls back developer-supplied legacy
 * website exports into `public.marketing_waitlist_leads` + `public.legacy_import_runs`.
 *
 * STRICT INTEGRITY GUARANTEES:
 * - Defaults to `--dry-run` (zero database writes unless `--commit` is explicitly passed).
 * - Treats the input export file as strictly read-only and computes its SHA-256 hash.
 * - NEVER inserts or modifies `auth.users`, `profiles`, `connections`, or `lead_submissions`.
 * - NEVER overwrites newer `web_marketing` rows with older legacy data.
 * - NEVER re-subscribes an already unsubscribed email address.
 * - NEVER prints raw emails, phones, or API secrets to stdout.
 *
 * Usage:
 *   node scripts/import-legacy-data.mjs --file ./backups/legacy-export.json --dry-run
 *   node scripts/import-legacy-data.mjs --file ./backups/legacy-export.csv --commit --report ./import-report.json
 *   node scripts/import-legacy-data.mjs --rollback-run <legacy_import_runs_uuid>
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createClient } from "@supabase/supabase-js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KNOWN_KEYS = new Set([
  "id", "_id", "docid", "doc_id", "uid", "userid", "user_id", "legacy_id",
  "name", "full_name", "fullname", "full name",
  "email", "email_address", "emailaddress",
  "phone", "phone_number", "phonenumber", "mobile",
  "role", "user_role", "persona", "account_type",
  "createdat", "created_at", "timestamp", "submitted_at", "registered_at",
  "issubscribed", "is_subscribed", "subscribed",
  "unsubscribereason", "unsubscribe_reason",
  "unsubscribedat", "unsubscribed_at",
  "consent_source", "source",
  "utm_source", "utmsource", "utm_medium", "utmmedium",
  "utm_campaign", "utmcampaign", "utm_term", "utmterm",
  "utm_content", "utmcontent", "ref", "ref_code", "referral_code",
]);

function printUsage() {
  console.log(`Avtive Legacy Data Import CLI (Dry-Run First)

Usage:
  node scripts/import-legacy-data.mjs --file <path> [options]
  node scripts/import-legacy-data.mjs --rollback-run <uuid>

Options:
  --file <path>           Path to read-only legacy export file (CSV, JSON, NDJSON, Firestore JSON)
  --format <fmt>          auto | csv | json | ndjson | firestore_json (default: auto)
  --dry-run               Validate & preview operations without writing to Supabase (default)
  --commit                Persist validated operations to public.marketing_waitlist_leads
  --report <path>         Write detailed non-PII JSON summary report to disk
  --initiated-by <label>  Operator label stored in legacy_import_runs.initiated_by (default: cli)
  --rollback-run <uuid>   Delete rows created by a specific legacy_import_runs.id and mark rolled_back
  --help                  Show this help message

Required environment variables for DB comparison / --commit / --rollback-run:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SECRET_KEY
`);
}

function parseArgs(argv) {
  const args = {
    file: "",
    format: "auto",
    commit: false,
    dryRun: true,
    report: "",
    initiatedBy: "cli",
    rollbackRun: "",
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--commit") {
      args.commit = true;
      args.dryRun = false;
    } else if (arg === "--dry-run") {
      args.dryRun = true;
      args.commit = false;
    } else if (arg === "--file" && argv[i + 1]) {
      args.file = argv[++i];
    } else if (arg.startsWith("--file=")) {
      args.file = arg.slice("--file=".length);
    } else if (arg === "--format" && argv[i + 1]) {
      args.format = argv[++i];
    } else if (arg.startsWith("--format=")) {
      args.format = arg.slice("--format=".length);
    } else if (arg === "--report" && argv[i + 1]) {
      args.report = argv[++i];
    } else if (arg.startsWith("--report=")) {
      args.report = arg.slice("--report=".length);
    } else if (arg === "--initiated-by" && argv[i + 1]) {
      args.initiatedBy = argv[++i];
    } else if (arg.startsWith("--initiated-by=")) {
      args.initiatedBy = arg.slice("--initiated-by=".length);
    } else if (arg === "--rollback-run" && argv[i + 1]) {
      args.rollbackRun = argv[++i];
    } else if (arg.startsWith("--rollback-run=")) {
      args.rollbackRun = arg.slice("--rollback-run=".length);
    }
  }
  return args;
}

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function normalizeEmail(raw) {
  return String(raw ?? "").trim().toLowerCase();
}

function normalizePhone(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

function unwrapFirestoreValue(val) {
  if (!val || typeof val !== "object") return val;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("timestampValue" in val) return val.timestampValue;
  if ("nullValue" in val) return null;
  if (val.mapValue?.fields) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue.fields)) {
      out[k] = unwrapFirestoreValue(v);
    }
    return out;
  }
  if (Array.isArray(val.arrayValue?.values)) {
    return val.arrayValue.values.map(unwrapFirestoreValue);
  }
  return val;
}

function parseTimestamp(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) {
    const dt = new Date(val > 1e12 ? val : val * 1000);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }
  if (typeof val === "string") {
    const t = val.trim();
    if (!t) return null;
    if (/^\d{10,13}$/.test(t)) {
      const n = Number(t);
      const dt = new Date(t.length >= 13 ? n : n * 1000);
      return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
    }
    const dt = new Date(t);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }
  if (typeof val === "object") {
    const secs = typeof val._seconds === "number" ? val._seconds : val.seconds;
    if (typeof secs === "number" && Number.isFinite(secs)) {
      const nanos = typeof val._nanoseconds === "number" ? val._nanoseconds : val.nanoseconds ?? 0;
      const dt = new Date(secs * 1000 + Math.floor(nanos / 1e6));
      return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
    }
  }
  return null;
}

function parseBool(val, fallback = true) {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    if (["false", "0", "no", "unsubscribed", "opted_out"].includes(s)) return false;
    if (["true", "1", "yes", "subscribed"].includes(s)) return true;
  }
  return fallback;
}

function getField(obj, keys) {
  const map = new Map();
  for (const [k, v] of Object.entries(obj)) {
    map.set(k.trim().toLowerCase(), v);
  }
  for (const k of keys) {
    if (map.has(k)) {
      const v = map.get(k);
      if (v !== undefined && v !== null && v !== "") return v;
    }
  }
  return undefined;
}

function cleanStr(val, maxLen = 250) {
  if (val === null || val === undefined) return null;
  if (typeof val !== "string" && typeof val !== "number") return null;
  const s = String(val).trim();
  return s ? s.slice(0, maxLen) : null;
}

function parseCsv(content) {
  const clean = content.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (nonEmpty.length < 2) return [];
  const headers = nonEmpty[0].map((h) => h.trim());
  return nonEmpty.slice(1).map((cells) => {
    const rec = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) rec[headers[c]] = (cells[c] ?? "").trim();
    }
    return rec;
  });
}

function extractRawRecords(content, formatHint, filename) {
  const trimmed = content.trim();
  const ext = path.extname(filename).toLowerCase().replace(".", "");

  if (formatHint === "csv" || (formatHint === "auto" && (ext === "csv" || (!trimmed.startsWith("{") && !trimmed.startsWith("["))))) {
    return {
      format: "csv",
      records: parseCsv(content).map((raw, i) => ({
        rowNumber: i + 2,
        legacySourceId: cleanStr(getField(raw, ["id", "_id", "docid", "doc_id", "uid", "userid", "user_id", "legacy_id"]), 128),
        raw,
      })),
    };
  }

  if (formatHint === "ndjson" || (formatHint === "auto" && (ext === "ndjson" || ext === "jsonl"))) {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    return {
      format: "ndjson",
      records: lines.map((l, i) => {
        const raw = JSON.parse(l);
        return {
          rowNumber: i + 1,
          legacySourceId: cleanStr(getField(raw, ["id", "_id", "docid", "doc_id", "uid", "userid", "user_id", "legacy_id"]), 128),
          raw,
        };
      }),
    };
  }

  const parsed = JSON.parse(trimmed);
  if (Array.isArray(parsed)) {
    return {
      format: "json",
      records: parsed.map((raw, i) => ({
        rowNumber: i + 1,
        legacySourceId: cleanStr(getField(raw ?? {}, ["id", "_id", "docid", "doc_id", "uid", "userid", "user_id", "legacy_id"]), 128),
        raw: raw && typeof raw === "object" ? raw : {},
      })),
    };
  }

  if (Array.isArray(parsed?.documents)) {
    return {
      format: "firestore_json",
      records: parsed.documents.map((doc, i) => {
        const docId = typeof doc?.name === "string" ? doc.name.split("/").pop() ?? null : null;
        const fields = doc?.fields && typeof doc.fields === "object" ? doc.fields : doc ?? {};
        const raw = {};
        for (const [k, v] of Object.entries(fields)) raw[k] = unwrapFirestoreValue(v);
        return { rowNumber: i + 1, legacySourceId: docId, raw };
      }),
    };
  }

  if (parsed?.__collections__ && typeof parsed.__collections__ === "object") {
    const col = parsed.__collections__.Users ?? parsed.__collections__.users ?? Object.values(parsed.__collections__)[0];
    return {
      format: "firestore_json",
      records: Object.entries(col ?? {}).map(([docId, raw], i) => ({
        rowNumber: i + 1,
        legacySourceId: docId,
        raw: raw && typeof raw === "object" ? raw : {},
      })),
    };
  }

  for (const key of ["Users", "users", "waitlist", "leads", "records", "data"]) {
    const val = parsed?.[key];
    if (Array.isArray(val)) {
      return extractRawRecords(JSON.stringify(val), "json", filename);
    }
    if (val && typeof val === "object") {
      return {
        format: "firestore_json",
        records: Object.entries(val).map(([docId, raw], i) => ({
          rowNumber: i + 1,
          legacySourceId: docId,
          raw: raw && typeof raw === "object" ? raw : {},
        })),
      };
    }
  }

  return {
    format: "firestore_json",
    records: Object.entries(parsed ?? {}).map(([docId, raw], i) => ({
      rowNumber: i + 1,
      legacySourceId: docId,
      raw: raw && typeof raw === "object" ? raw : {},
    })),
  };
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function runRollback(runId) {
  const admin = getSupabaseAdmin();
  if (!admin) {
    console.error("ERROR: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required for --rollback-run.");
    process.exit(1);
  }

  const { data: run, error: runErr } = await admin
    .from("legacy_import_runs")
    .select("id, status, mode")
    .eq("id", runId)
    .maybeSingle();

  if (runErr || !run) {
    console.error("ERROR: Could not locate legacy_import_runs record:", runErr?.message ?? "not found");
    process.exit(1);
  }

  const { data: deletedRows, error: delErr } = await admin
    .from("marketing_waitlist_leads")
    .delete()
    .eq("import_run_id", runId)
    .select("id");

  if (delErr) {
    console.error("ERROR: Rollback delete failed:", delErr.message);
    process.exit(1);
  }

  await admin
    .from("legacy_import_runs")
    .update({ status: "rolled_back", completed_at: new Date().toISOString() })
    .eq("id", runId);

  console.log(JSON.stringify({ ok: true, action: "rolled_back", runId, deletedLeadsCount: deletedRows?.length ?? 0 }, null, 2));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    process.exit(0);
  }

  if (args.rollbackRun) {
    await runRollback(args.rollbackRun);
    return;
  }

  if (!args.file) {
    console.error("ERROR: --file <path> is required (or pass --help).");
    process.exit(1);
  }

  const resolvedFile = path.resolve(args.file);
  if (!fs.existsSync(resolvedFile)) {
    console.error(`ERROR: Export file not found: ${resolvedFile}`);
    process.exit(1);
  }

  const rawContent = fs.readFileSync(resolvedFile, "utf8");
  const fileSha256 = sha256(rawContent);
  const { format, records } = extractRawRecords(rawContent, args.format, resolvedFile);
  const sourceSystem =
    format === "firestore_json"
      ? "legacy_firebase_export"
      : format === "csv"
        ? "legacy_csv_export"
        : "legacy_json_export";

  const discoveredFields = new Set();
  const unmappedFields = new Set();
  const issues = [];
  const deduped = new Map();
  const seenSourceIds = new Set();

  for (const item of records) {
    for (const key of Object.keys(item.raw)) {
      discoveredFields.add(key);
      if (!KNOWN_KEYS.has(key.trim().toLowerCase())) unmappedFields.add(key);
    }

    const email = cleanStr(getField(item.raw, ["email", "email_address", "emailaddress"]), 254);
    if (!email || !EMAIL_REGEX.test(email)) {
      issues.push({
        rowNumber: item.rowNumber,
        legacySourceId: item.legacySourceId,
        action: "failed",
        reason: email ? "Invalid email format" : "Missing required email",
      });
      continue;
    }

    const emailNormalized = normalizeEmail(email);
    const fullName =
      cleanStr(getField(item.raw, ["name", "full_name", "fullname", "full name"]), 120) ||
      emailNormalized.split("@")[0] ||
      "Legacy Subscriber";
    const phone = cleanStr(getField(item.raw, ["phone", "phone_number", "phonenumber", "mobile"]), 40);
    const phoneNormalized = normalizePhone(phone);
    const role = cleanStr(getField(item.raw, ["role", "user_role", "persona", "account_type"]), 80);
    const legacyCreatedAt = parseTimestamp(getField(item.raw, ["createdat", "created_at", "timestamp", "submitted_at", "registered_at"]));
    const unsubscribedAt = parseTimestamp(getField(item.raw, ["unsubscribedat", "unsubscribed_at"]));
    const unsubscribeReason = cleanStr(getField(item.raw, ["unsubscribereason", "unsubscribe_reason"]), 500);
    const isSubscribed = unsubscribedAt ? false : parseBool(getField(item.raw, ["issubscribed", "is_subscribed", "subscribed"]), true);
    const consentSource = cleanStr(getField(item.raw, ["consent_source", "source"]), 80) || (format === "firestore_json" ? "legacy_firestore_users" : `legacy_${format}`);

    if (item.legacySourceId) {
      if (seenSourceIds.has(item.legacySourceId)) {
        issues.push({ rowNumber: item.rowNumber, legacySourceId: item.legacySourceId, action: "skipped", reason: "Duplicate legacy_source_id in export" });
        continue;
      }
      seenSourceIds.add(item.legacySourceId);
    }

    const normalized = {
      rowNumber: item.rowNumber,
      legacySourceId: item.legacySourceId,
      sourceSystem,
      fullName,
      email,
      emailNormalized,
      phone,
      phoneNormalized,
      role,
      consentSource,
      utmSource: cleanStr(getField(item.raw, ["utm_source", "utmsource"]), 80),
      utmMedium: cleanStr(getField(item.raw, ["utm_medium", "utmmedium"]), 80),
      utmCampaign: cleanStr(getField(item.raw, ["utm_campaign", "utmcampaign"]), 80),
      utmTerm: cleanStr(getField(item.raw, ["utm_term", "utmterm"]), 80),
      utmContent: cleanStr(getField(item.raw, ["utm_content", "utmcontent"]), 80),
      refCode: cleanStr(getField(item.raw, ["ref", "ref_code", "referral_code"]), 80),
      isSubscribed,
      unsubscribeReason,
      unsubscribedAt,
      legacyCreatedAt,
      legacyRawPayload: item.raw,
    };

    const existingInBatch = deduped.get(emailNormalized);
    if (existingInBatch) {
      issues.push({ rowNumber: item.rowNumber, legacySourceId: item.legacySourceId, action: "skipped", reason: "Duplicate normalized email in export" });
      if (!normalized.isSubscribed && existingInBatch.isSubscribed) {
        existingInBatch.isSubscribed = false;
        existingInBatch.unsubscribedAt = normalized.unsubscribedAt ?? existingInBatch.unsubscribedAt;
        existingInBatch.unsubscribeReason = normalized.unsubscribeReason ?? existingInBatch.unsubscribeReason;
      }
      continue;
    }

    deduped.set(emailNormalized, normalized);
  }

  const validRecords = Array.from(deduped.values());
  const admin = getSupabaseAdmin();

  if (args.commit && !admin) {
    console.error("ERROR: --commit requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
    process.exit(1);
  }

  let existingRows = [];
  if (admin) {
    const { data, error } = await admin
      .from("marketing_waitlist_leads")
      .select("id, email_normalized, phone_normalized, source_system, legacy_source_id, is_subscribed, legacy_created_at, updated_at, created_at");
    if (error) {
      console.error(`ERROR: Unable to query public.marketing_waitlist_leads (${error.code ?? "unknown"}): ${error.message}`);
      console.error("Verify additive Migration #18 has been reviewed and applied before committing.");
      process.exit(1);
    }
    existingRows = data ?? [];
  }

  const byEmail = new Map(existingRows.map((r) => [r.email_normalized, r]));
  const byPhone = new Map(existingRows.filter((r) => r.phone_normalized).map((r) => [r.phone_normalized, r]));
  const byLegacy = new Map(existingRows.filter((r) => r.legacy_source_id).map((r) => [`${r.source_system}:${r.legacy_source_id}`, r]));

  const creates = [];
  const updates = [];
  const dbSkips = [];
  const claimedPhones = new Set();

  for (const rec of validRecords) {
    const existing = (rec.legacySourceId ? byLegacy.get(`${rec.sourceSystem}:${rec.legacySourceId}`) : undefined) ?? byEmail.get(rec.emailNormalized);
    if (existing) {
      if (existing.source_system === "web_marketing") {
        if (!rec.isSubscribed && existing.is_subscribed) {
          updates.push({ existingId: existing.id, rec, reason: "Propagate legacy opt-out" });
        } else {
          dbSkips.push({ rowNumber: rec.rowNumber, legacySourceId: rec.legacySourceId, action: "skipped", reason: "Preserved existing web_marketing record" });
        }
      } else {
        const existingTs = Date.parse(existing.legacy_created_at ?? existing.updated_at ?? existing.created_at);
        const incomingTs = rec.legacyCreatedAt ? Date.parse(rec.legacyCreatedAt) : 0;
        if (!rec.isSubscribed && existing.is_subscribed) {
          updates.push({ existingId: existing.id, rec, reason: "Synced legacy opt-out" });
        } else if (incomingTs > existingTs) {
          updates.push({ existingId: existing.id, rec: { ...rec, isSubscribed: existing.is_subscribed && rec.isSubscribed }, reason: "Newer legacy timestamp" });
        } else {
          dbSkips.push({ rowNumber: rec.rowNumber, legacySourceId: rec.legacySourceId, action: "skipped", reason: "Already imported (idempotent skip)" });
        }
      }
      continue;
    }

    if (rec.phoneNormalized && (byPhone.has(rec.phoneNormalized) || claimedPhones.has(rec.phoneNormalized))) {
      dbSkips.push({ rowNumber: rec.rowNumber, legacySourceId: rec.legacySourceId, action: "skipped", reason: "Duplicate normalized phone" });
      continue;
    }
    if (rec.phoneNormalized) claimedPhones.add(rec.phoneNormalized);
    creates.push(rec);
  }

  let createdCount = creates.length;
  let updatedCount = updates.length;
  const skippedCount = issues.filter((i) => i.action === "skipped").length + dbSkips.length;
  let failedCount = issues.filter((i) => i.action === "failed").length;
  const commitErrors = [];
  let importRunId = null;

  if (args.commit && admin) {
    const { data: runRow, error: runInsertErr } = await admin
      .from("legacy_import_runs")
      .insert({
        source_format: format,
        source_filename: path.basename(resolvedFile),
        source_sha256: fileSha256,
        mode: "commit",
        status: "completed",
        total_rows: records.length,
        initiated_by: args.initiatedBy,
      })
      .select("id")
      .single();

    if (runInsertErr || !runRow) {
      console.error("ERROR: Could not create legacy_import_runs audit row:", runInsertErr?.message ?? "unknown");
      process.exit(1);
    }
    importRunId = runRow.id;

    createdCount = 0;
    updatedCount = 0;

    for (const rec of creates) {
      const unsubscribeTokenHash = sha256(crypto.randomBytes(24).toString("hex"));
      const { error } = await admin.from("marketing_waitlist_leads").insert({
        full_name: rec.fullName,
        email: rec.email,
        email_normalized: rec.emailNormalized,
        phone: rec.phone,
        phone_normalized: rec.phoneNormalized,
        role: rec.role,
        source_system: rec.sourceSystem,
        legacy_source_id: rec.legacySourceId,
        consent_source: rec.consentSource,
        utm_source: rec.utmSource,
        utm_medium: rec.utmMedium,
        utm_campaign: rec.utmCampaign,
        utm_term: rec.utmTerm,
        utm_content: rec.utmContent,
        ref_code: rec.refCode,
        is_subscribed: rec.isSubscribed,
        unsubscribe_reason: rec.unsubscribeReason,
        unsubscribed_at: rec.unsubscribedAt,
        unsubscribe_token_hash: unsubscribeTokenHash,
        legacy_raw_payload: rec.legacyRawPayload,
        legacy_created_at: rec.legacyCreatedAt,
        import_run_id: importRunId,
      });
      if (error) {
        failedCount++;
        commitErrors.push({ rowNumber: rec.rowNumber, legacySourceId: rec.legacySourceId, action: "failed", reason: error.code ?? "insert_failed" });
      } else {
        createdCount++;
      }
    }

    for (const item of updates) {
      const { error } = await admin
        .from("marketing_waitlist_leads")
        .update({
          is_subscribed: item.rec.isSubscribed,
          unsubscribe_reason: item.rec.unsubscribeReason,
          unsubscribed_at: item.rec.unsubscribedAt,
          legacy_raw_payload: item.rec.legacyRawPayload,
        })
        .eq("id", item.existingId);
      if (error) {
        failedCount++;
        commitErrors.push({ rowNumber: item.rec.rowNumber, legacySourceId: item.rec.legacySourceId, action: "failed", reason: error.code ?? "update_failed" });
      } else {
        updatedCount++;
      }
    }

    await admin
      .from("legacy_import_runs")
      .update({
        status: failedCount > 0 && createdCount === 0 && updatedCount === 0 ? "failed" : "completed",
        created_count: createdCount,
        updated_count: updatedCount,
        skipped_count: skippedCount,
        failed_count: failedCount,
        error_summary: [...issues, ...dbSkips, ...commitErrors].slice(0, 200),
        completed_at: new Date().toISOString(),
      })
      .eq("id", importRunId);
  }

  const summary = {
    mode: args.commit ? "commit" : "dry_run",
    importRunId,
    sourceFilename: path.basename(resolvedFile),
    sourceSha256: fileSha256,
    detectedFormat: format,
    sourceSystem,
    databaseChecked: Boolean(admin),
    counts: {
      totalRows: records.length,
      created: createdCount,
      updated: updatedCount,
      skipped: skippedCount,
      failed: failedCount,
    },
    discoveredFields: Array.from(discoveredFields).sort(),
    unmappedFieldsPreservedInRawPayload: Array.from(unmappedFields).sort(),
    issues: [...issues, ...dbSkips, ...commitErrors],
  };

  if (args.report) {
    fs.writeFileSync(path.resolve(args.report), JSON.stringify(summary, null, 2), "utf8");
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error("FATAL:", err instanceof Error ? err.message : "Unknown error");
  process.exit(1);
});
