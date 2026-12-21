# Avtive Legacy Website Data Mapping Specification

**Status:** Ready for Developer Export Inspection (No Sample Data Imported)  
**Legacy Marketing Repository Audited:** `https://github.com/devarsl/avtive.git` (`main` @ `942592958b10024751549f16b374a71d55948bd6`)  
**Target Database:** Main Avtive Supabase PostgreSQL (`public.marketing_waitlist_leads` + `public.legacy_import_runs`, defined in additive Migration #18 `supabase/migrations/20261221190000_marketing_waitlist_and_legacy_import.sql`)  
**Import Tooling:** `src/features/marketing/legacy-import.ts` + `scripts/import-legacy-data.mjs`

---

## 1. Audited Legacy Data Sources Discovered in `devarsl/avtive`

Inspection of `devarsl/avtive` confirmed **one active data store** and **zero user authentication tables**:

1. **Firebase Firestore Collection: `Users`** (Early Access / Beta Waitlist registrations)
   - Written by legacy `AccessPopup` (`src/components/landing/AccessPopup.tsx`)
   - Updated by legacy `Unsubscribe` (`src/app/unsubscribe/page.tsx` via `/api/unsubscribe`)
   - **Important:** Despite the legacy collection name `Users`, these records are **unverified marketing waitlist leads** (no passwords, no OTP verification, no login sessions, no profiles, no workspaces).

> **Unknown Additional Legacy Data:** Because the developer's actual export file has not yet been supplied, any additional collections, tables, contact inquiries, beta applications, or file attachments discovered in the real export MUST be inspected and approved before mapping. Unmapped fields are preserved non-destructively inside `legacy_raw_payload` (`jsonb`) — never silently dropped.

---

## 2. Strict Database Integrity & Isolation Rules

| Forbidden Target Table | Rule |
| --- | --- |
| `auth.users` | **FORBIDDEN.** Never insert unverified waitlist leads into Supabase Auth. |
| `public.profiles` | **FORBIDDEN.** Waitlist leads are not authenticated Avtive users. |
| `public.connections` | **FORBIDDEN.** Marketing waitlist signups are not confirmed digital-card connections. |
| `public.lead_submissions` | **FORBIDDEN.** Keep global marketing waitlist data strictly isolated from workspace-specific digital card lead captures. |

### Mandatory Row-Level Protections

1. **Read-only backup:** Save the developer's original export file unmodified and verify its SHA-256 digest before running the importer.
2. **Preserve original values:** Store original email capitalization in `email` and original phone formatting in `phone`, while using `email_normalized` (`lower(trim(email))`) and `phone_normalized` (canonical digits) strictly for unique duplicate detection.
3. **Preserve original timestamps & source IDs:** Map original Firestore document IDs into `legacy_source_id` (indexed uniquely with `source_system`) and original timestamps into `legacy_created_at`.
4. **Never overwrite newer application records:** Existing `web_marketing` rows or newer imported records are skipped automatically unless propagating a confirmed `is_subscribed = false` opt-out.
5. **Never re-subscribe opted-out users:** Once `is_subscribed = false` (or `unsubscribed_at` is set), subsequent re-imports never revert `is_subscribed` to `true`.
6. **Private PII protection:** `public.marketing_waitlist_leads` and `public.legacy_import_runs` have RLS enabled with ALL privileges revoked from `public`, `anon`, and `authenticated` (`service_role` only).

---

## 3. Source-to-Target Field Mapping (`Firestore Users` -> `public.marketing_waitlist_leads`)

| Legacy Field (Firestore `Users` / Export Alias) | Legacy Type | Target Column (`public.marketing_waitlist_leads`) | Target Type | Transformation & Validation Rule |
| --- | --- | --- | --- | --- |
| Document ID / `id` / `docId` / `userId` | `string` | `legacy_source_id` | `text` | Trimmed (max 128 chars). Used for idempotent `(source_system, legacy_source_id)` matching and backward-compatible `/unsubscribe?userId=<docId>` links. |
| `name` / `full_name` / `fullName` | `string` | `full_name` | `text not null` | Trimmed (max 120 chars). If missing on a valid-email row, falls back to email local-part and records original empty value in `legacy_raw_payload`. |
| `email` / `email_address` | `string` | `email` + `email_normalized` | `text not null` | Validated syntactically; rows with missing/invalid email are marked `failed`. Original stored in `email`; `trim().toLowerCase()` stored in `email_normalized`. |
| `phone` / `phone_number` / `mobile` | `string` | `phone` + `phone_normalized` | `text` | Preserves original formatting in `phone`; stores canonical digits (with leading `+` if originally present, never fabricating a country code) in `phone_normalized`. |
| `role` / `user_role` / `persona` | `string` | `role` | `text` | Preserved verbatim (e.g. `"Student"`, `"Freelance/Self Employeed"`, `"Employee"`, `"Business Owner / Founder"`, `"Other"`). |
| `createdAt` / `created_at` / `timestamp` | Firestore Timestamp / ISO / Unix | `legacy_created_at` | `timestamptz` | Supports Firestore `{ _seconds, _nanoseconds }`, `{ seconds, nanoseconds }`, ISO-8601 strings, and Unix epoch seconds/ms. Invalid values become `null` (never fabricated). |
| `isSubscribed` / `is_subscribed` / `subscribed` | `boolean` / string | `is_subscribed` | `boolean not null` | Defaults to `true` unless `false` or `unsubscribedAt` is populated. |
| `unsubscribeReason` / `unsubscribe_reason` | `string` | `unsubscribe_reason` | `text` | Trimmed (max 500 chars). |
| `unsubscribedAt` / `unsubscribed_at` | Firestore Timestamp / ISO | `unsubscribed_at` | `timestamptz` | Normalized UTC ISO timestamp. Forces `is_subscribed = false`. |
| `consent_source` / `source` | `string` | `consent_source` | `text` | Defaults to `legacy_firestore_users` (or `legacy_csv` / `legacy_json`). |
| `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `ref` | `string` | Matching `utm_*` / `ref_code` columns | `text` | Trimmed (max 80 chars) if present in export. |
| Any other legacy fields | Any JSON | `legacy_raw_payload` | `jsonb not null` | Full original record object preserved intact so zero legacy attributes are lost. |
| *(Generated at import time)* | `uuid` | `import_run_id` | `uuid` (FK) | Links every created row to its `public.legacy_import_runs.id` for full auditability and one-command rollback. |
| *(Generated at import time)* | `text` | `unsubscribe_token_hash` | `text` | Fresh SHA-256 hash of cryptographic token generated per row for future unsubscribe links. |

---

## 4. Required Developer Export Package Format

Request the following from the developer managing the legacy `www.avtive.app` deployment:

1. **Preferred format (in order of preference):**
   - **Firestore JSON Export** preserving document IDs (`{ "__collections__": { "Users": { "<docId>": { ... } } } }` or Firestore REST `{ "documents": [...] }` or `{ "<docId>": { ... } }`), **OR**
   - **Standard JSON array** (`[{ "id": "...", "name": "...", "email": "...", "phone": "...", "role": "...", "createdAt": "...", "isSubscribed": true, "unsubscribeReason": null, "unsubscribedAt": null }]`), **OR**
   - **NDJSON (`.ndjson` / `.jsonl`)** or **UTF-8 CSV (`.csv`)** with header row including `id` (Firestore doc ID).
2. **Scope confirmation from developer:**
   - Confirm whether any other Firestore collections, Firebase Storage files, contact forms, or external sheets exist besides `Users`.
   - Confirm the export timestamp (UTC) and total expected record count so our dry-run total can be reconciled against the source count.
3. **Security transfer rule:**
   - Deliver the export file privately (never commit PII export files to Git; keep them outside the repository or inside an ignored local folder).

---

## 5. Safe Execution & Rollback Workflow

```powershell
# 1. Verify Migration #18 is applied on Staging first (NEVER directly to Production without approval)

# 2. Run dry-run validation (default mode — zero writes)
node scripts/import-legacy-data.mjs `
  --file "C:\secure-exports\avtive-legacy-users.json" `
  --dry-run `
  --report "C:\secure-exports\dry-run-summary.json"

# 3. Review counts (totalRows, created, updated, skipped, failed) and unmappedFields

# 4. After Staging approval, run commit against Staging Supabase
node scripts/import-legacy-data.mjs `
  --file "C:\secure-exports\avtive-legacy-users.json" `
  --commit `
  --initiated-by "staging-operator" `
  --report "C:\secure-exports\staging-commit-summary.json"

# 5. Rollback (if ever required — removes ONLY rows created by that specific run UUID)
node scripts/import-legacy-data.mjs --rollback-run "<importRunId>"
```
