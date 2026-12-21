# Avtive Legacy Website Data Import Report

**Current Status:** `PENDING — Awaiting Real Developer Export & Migration #18 Approval`  
**Import Executed Against Production:** `NO`  
**Import Executed Against Staging:** `NO`  
**Sample / Fabricated Records Imported:** `0` (Strictly prohibited)

---

## 1. Pre-Import Readiness Checklist

| Prerequisite | Status | Notes |
| --- | --- | --- |
| Legacy marketing repository (`devarsl/avtive`) audited | **COMPLETE** | Confirmed Firestore `Users` collection schema (`name`, `email`, `phone`, `role`, `createdAt`, `isSubscribed`, `unsubscribeReason`, `unsubscribedAt`) and zero auth tables. |
| Additive Migration #18 authored (`20261221190000_marketing_waitlist_and_legacy_import.sql`) | **READY FOR REVIEW** | Creates isolated `public.marketing_waitlist_leads` & `public.legacy_import_runs` with RLS + `service_role`-only grants. **Not applied to production.** |
| Import parser, validator & deduplicator (`src/features/marketing/legacy-import.ts`) | **COMPLETE & UNIT TESTED** | Supports CSV, JSON, NDJSON, and Firestore JSON exports; preserves original values, timestamps, `legacy_source_id`, and `legacy_raw_payload`. |
| Dry-run-first CLI (`scripts/import-legacy-data.mjs`) | **COMPLETE & CLI VERIFIED** | Supports `--dry-run` (default), `--commit`, `--report`, and `--rollback-run <uuid>`. |
| Source-to-target mapping document (`docs/migration/LEGACY_DATA_MAPPING.md`) | **COMPLETE** | Documents all verified fields, forbidden tables, and developer export specification. |
| Real developer export file received | **BLOCKED (PENDING DEVELOPER)** | Waiting for developer to deliver read-only backup of live legacy website database. |
| Staging dry-run & reconciliation report | **PENDING EXPORT** | To be executed immediately upon receiving export file. |
| Owner approval for Production Migration #18 + import | **PENDING** | Required before touching production database. |

---

## 2. Execution Log (To Be Populated Only From Real Runs)

### Staging Dry-Run Summary
- **Run Date (UTC):** _Pending real developer export_
- **Export Filename & Read-Only Backup Location:** _Pending_
- **Source File SHA-256:** _Pending_
- **Detected Format:** _Pending_
- **Discovered Fields:** _Pending_
- **Unmapped Fields Preserved in `legacy_raw_payload`:** _Pending_

| Metric | Count |
| --- | --- |
| Total Source Rows | _Pending_ |
| Planned Creates | _Pending_ |
| Planned Updates | _Pending_ |
| Planned Skips (Duplicates / Newer App Records) | _Pending_ |
| Failed Validation Rows | _Pending_ |

### Staging Commit Summary
- **Import Run ID (`legacy_import_runs.id`):** _Pending_
- **Created:** _Pending_
- **Updated:** _Pending_
- **Skipped:** _Pending_
- **Failed:** _Pending_
- **Re-run Idempotency Check (`created = 0, updated = 0`):** _Pending_

### Production Commit Summary
- **Owner Approval Reference:** _Pending_
- **Migration #18 Applied Verified:** _Pending_
- **Import Run ID (`legacy_import_runs.id`):** _Pending_
- **Created / Updated / Skipped / Failed:** _Pending_
- **Post-Import Smoke Check (`/unsubscribe?userId=<legacy_id>` & Waitlist duplicate check):** _Pending_

---

## 3. Rollback & Recovery Procedure

Every committed batch records a unique `import_run_id` in `public.legacy_import_runs` and tags every newly inserted row in `public.marketing_waitlist_leads.import_run_id`.

If an import must be reverted:
1. Run `node scripts/import-legacy-data.mjs --rollback-run <import_run_id>`.
2. Confirm only rows inserted by that run were deleted (`web_marketing` rows created directly by website visitors have `import_run_id IS NULL` and are untouched).
3. Verify `public.legacy_import_runs.status = 'rolled_back'`.
4. Original developer export file remains untouched in its read-only backup location for re-inspection or corrected re-import.
