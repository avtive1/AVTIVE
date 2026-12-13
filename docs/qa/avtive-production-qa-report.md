# Avtive — Production QA, Security Hardening & Deployment Readiness Report

**Audit Date:** 2026-12-13  
**Workspace:** `D:\Office\AVTIVE PROJECT`  
**QA Working Branch:** `fix/avtive-production-qa-hardening` (branched cleanly from `main` @ `5abf0889159a0b48ce8b26886e8c4e3a69094905`)

---

## 1. Executive Summary

**Production Launch Verdict: NOT YET READY FOR LIVE PUBLIC TRAFFIC — Code-Level Hardening Complete, Pending Owner Infrastructure Cutover.**

All confirmed application-level bugs, critical/high SQL & API security vulnerabilities, missing CI checks, missing E2E smoke tests, and missing deployment configuration files have been fixed and verified on `fix/avtive-production-qa-hardening` (`npm ci`, `npm run lint`, `npm run typecheck`, `npm test` [156/156], `npm run build`, and `npm run test:e2e` [15/15 runnable Playwright Chrome tests] all pass).

However, **Avtive is NOT yet safe to open to live public users** until the project owner completes these blocking manual actions (documented step-by-step in [`avtive-manual-production-setup.md`](./avtive-manual-production-setup.md)):

1. **Apply 3 pending Supabase migrations** to production (`qjcrakuoeuwczqklinba`), including `20261213071043_production_qa_security_hardening.sql`.
2. **Add required server secrets in Vercel Production:** `SUPABASE_SECRET_KEY`, `CRON_SECRET`, and `OAUTH_TOKEN_ENCRYPTION_KEY`.
3. **Attach custom public domain `app.avtive.app`** (currently `avtive-chi.vercel.app` is gated by Vercel Authentication `all_except_custom_domains`, blocking public `/p/[slug]` digital card visitors) and update `NEXT_PUBLIC_SITE_URL` + Supabase Auth redirect allowlists.
4. **Merge `fix/avtive-production-qa-hardening` into `main` and deploy to Vercel Production** only after migrations and secrets are in place.

---

## 2. Repository and Branch Details

- **GitHub Repository:** `https://github.com/avtive1/AVTIVE.git`
- **Primary Branch (`main`):** Synced with `origin/main` at `5abf0889159a0b48ce8b26886e8c4e3a69094905` (`feat: implement first-party Avtive design system, workspaces, Otter notes, and UI fixes`).
- **Deployed Vercel Production Commit:** `5abf0889159a0b48ce8b26886e8c4e3a69094905` (`dpl_44W2GAoxyyZQJkHmzRDF2P5asCM6`, state `READY`).
- **QA Working Branch:** `fix/avtive-production-qa-hardening` (0 commits pushed, 0 merges, 0 deployments performed automatically).
- **Stack Verified:** Next.js `16.2.7` (App Router, webpack build), React `19`, TypeScript, Tailwind CSS v4, `@supabase/ssr`, `@supabase/supabase-js`, Radix UI, Zod, Vitest `3.2.7`, Playwright.

---

## 3. Confirmed Bugs

| # | Bug | Root Cause | Resolution |
| --- | --- | --- | --- |
| B1 | **Keep me logged in checkbox had no effect** | `LoginForm.tsx` sent `keepLoggedIn` to `loginWithPassword()`, which ignored the flag in `supabase.auth.signInWithPassword()`. | Added `src/lib/supabase/session-persistence.ts` (`avtive_session_mode=session` cookie marker) wired into browser, server, proxy SSR cookie adapters and auth actions so unchecked login emits session-only cookies (no `Max-Age`/`Expires`) while checked login preserves persistent cookies. |
| B2 | **51–60 character workspace card slugs rejected on public cards & lead capture** | `workspace_cards.username_slug` allows up to 60 chars, while `cards.queries.ts` and `leads.schemas.ts` validated regex `{1,48}` (max 50 chars). | Updated both regexes to `{1,58}` (2–60 chars) matching database constraints. |
| B3 | **Instagram OAuth falsely connected Facebook accounts / showed Connect when Meta Facebook credentials existed** | `connect/route.ts`, `callback/route.ts`, and `integrations.queries.ts` reused Facebook `public_profile` OAuth and `META_APP_ID` for Instagram. | Blocked Instagram on `/connect` and `/callback` with `instagram_business_api_required` and updated `isExternalOAuthProviderConfigured("instagram")` to return `configured: false` honestly until Meta Instagram Business Login app approval exists. |
| B4 | **OAuth token encryption failure left orphaned `connected` rows** | `linked-accounts/[provider]/callback/route.ts` upserted `linked_accounts` (`status = 'connected'`) *before* calling `encryptOAuthToken()`. | Moved `encryptOAuthToken()` ahead of database writes and added cleanup rollback if `linked_account_secrets` upsert fails. |
| B5 | **AI Assistant leaked personal/cross-workspace reminders and notes across workspaces** | `safeRecentReminders()` and `safeRecentNotes()` in `src/app/api/dashboard/assistant/route.ts` omitted `workspace_id` scoping. | Scoped both queries to the active `workspace_id` (or `workspace_id IS NULL` for Personal workspace). |
| B6 | **`.vercelignore` was missing from GitHub `main`** | Previously existed only locally; deploying from Git risked uploading 147 MB `docs/design-reference/Avtive.pdf`, tests, and `.agents/`. | Added root-anchored `.vercelignore` preserving `src/lib/supabase/`. |
| B7 | **ESLint failed after Playwright E2E runs** | `eslint.config.mjs` did not ignore generated `playwright-report/**`, `test-results/**`, or `coverage/**` directories. | Added all three directories to `globalIgnores` in `eslint.config.mjs`. |
| B8 | **Linked Accounts status banner rendered unvalidated query param text** | `dashboard/linked-accounts/page.tsx` interpolated raw `?connected=` / `?provider=` URL query params directly into alert banners. | Validated query params against the strict `LinkedPlatformId` allowlist before displaying labels. |
| B9 | **Next.js proxy did not forward `@supabase/ssr` CDN cache headers** | `src/lib/supabase/proxy.ts` ignored the second `headers` parameter in `setAll(cookiesToSet, headers)`. | Forwarded `headers` (`Cache-Control: private, no-store`) onto `supabaseResponse` during token refreshes. |

---

## 4. Security Findings

Comprehensive static audit of all 9 existing SQL migrations (25 tables, 12 `SECURITY DEFINER` functions, 3 storage buckets) and all 15 API routes identified:

### Critical Findings
1. **C1 — Public Lead Capture Rate-Limit Bypass (`submit_public_lead`):** Granted `EXECUTE` to `anon` and `authenticated`; direct PostgREST callers could forge `p_rate_key` and `p_response_token_hash`, bypassing `/api/public/leads` IP rate limiting and hijacking response tokens.
2. **C2 — Cross-Tenant Trigger Over-Update (`cancel_jobs_on_lead_opt_out`):** `SECURITY DEFINER` trigger updated `public.connections` and `public.scheduled_jobs` without scoping by `user_id = new.owner_user_id`; combined with unrestricted `lead_submissions.connection_id`, a user could point a lead row at another tenant's connection UUID and opt it out.
3. **C3 — Workspace Admin-to-Owner Privilege Escalation:** `workspaces` `UPDATE` RLS permitted `admin` members to update `owner_user_id` or flip `is_personal`, and `workspace_members` `UPDATE` did not prevent reassigning `workspace_id`/`user_id`.
4. **C4 — Cross-Tenant Shared Otter.ai Enterprise Transcript Exposure:** A single server-wide `OTTER_API_KEY` was accessible to *any* authenticated Avtive user via `GET/POST /api/dashboard/smart-notes/otter`, exposing all meetings in the shared Otter Enterprise workspace.

### High Findings
5. **H1 — Unlimited Connection Response Replay & Lack of Rate Limiting (`respond_to_connection`):** Granted directly to `anon`/`authenticated`, lacked `FOR UPDATE` locking, allowed re-toggling after decision, never expired tokens, never cleared `response_token_hash`, and lacked DB-backed rate limiting.
6. **H2 — `connections` & `meeting_notes` Workspace RLS Drift + Ownership Reassignment:** `UPDATE`/`DELETE` policies did not cleanly guard `workspace_id`/`user_id` mutations across workspace roles.
7. **H3 — `profile-media` Storage Bucket UUID Enumeration:** `profile_media_public_read` granted `SELECT` on `storage.objects` to `anon` and `authenticated`, enabling full listing of all users' UUID folder prefixes via the Storage list API.
8. **H4 — Cross-Table Public Handle (`username_slug`) Hijacking:** `profiles.username_slug` and `workspace_cards.username_slug` enforced uniqueness only within their own tables, allowing a workspace card to shadow an existing user's `/p/[slug]` (or vice versa).
9. **H5 — `workspace_cards.vcard_theme` Entitlement Bypass:** Unlike `profiles`, `workspace_cards` lacked a server-side trigger blocking non-entitled Standard/Premium/Platinum themes.
10. **H6 — Otter.ai Recording URL SSRF Filter Gaps:** `validateRecordingUrl()` allowed cleartext `http://` and did not strip IPv6 brackets (`[::1]`, `[fc00::1]`, `[fe80::1]`), `0.0.0.0`, CGNAT `100.64.0.0/10`, or IPv4-mapped IPv6 `::ffff:*`.
11. **H7 — Meta OAuth Secret & Access Token Sent in GET Query Strings:** Facebook token exchange passed `client_secret` in URL query parameters and Graph `/me` passed `access_token` in query strings (risking proxy/server access-log exposure).
12. **H8 — Otter Webhook Missing Workspace Membership Check:** Webhook inserted into `meeting_notes` via `service_role` without verifying `targetUserId` belonged to `requestedWorkspaceId`.

### Medium / Low Findings
13. **M1 — Unvalidated Proxy IP Header Extraction:** `x-forwarded-for` could be spoofed outside Vercel without IPv4/IPv6 validation or `x-vercel-forwarded-for` preference.
14. **M2 — Weak `OAUTH_TOKEN_ENCRYPTION_KEY` Minimum & Non-Strict GCM Tag Length:** Previously allowed 16-char keys and did not explicitly reject truncated GCM IV/tag buffers prior to `createDecipheriv`.
15. **M3 — Non-Constant-Time OAuth CSRF State Comparison:** `linked-accounts/[provider]/callback` compared OAuth `state` with `!==` instead of `crypto.timingSafeEqual`.
16. **M4 — Control Characters & Internal Routes in `sanitizeRedirectPath()`:** Did not strip/reject `\t`, `\r`, `\n`, `/api/*`, or `/auth/callback` loops.
17. **M5 — Raw Database / Storage Error Leakage:** `cron/process-jobs`, `webhooks/otter`, `profile/media`, `onboarding/resume`, and auth actions could leak raw Postgres or Storage error messages or unredacted Bearer tokens in `last_error`.
18. **M6 — Missing `updated_at` Triggers, Missing `sharing_configs` `service_role` Grant, and 9 Missing FK/Workspace Indexes.**
19. **M7 (Open — Deferred to Future Migration):** Direct `authenticated` write policies remain on `scheduled_jobs` and `linked_accounts` (own-row RLS only), `workspace_invitations` SELECT returns `token_hash` to matching JWT email without checking `email_confirmed_at`, and `workspace_members_insert_authorized` lets owner/admin add a `user_id` directly. Documented in Section 17.

---

## 5. Vulnerabilities Fixed

All Critical (C1–C4), High (H1–H8), and Medium (M1–M6) vulnerabilities above were fixed cleanly on `fix/avtive-production-qa-hardening`:

- **New Forward-Only Migration [`supabase/migrations/20261213071043_production_qa_security_hardening.sql`](../../supabase/migrations/20261213071043_production_qa_security_hardening.sql):**
  - Revokes `submit_public_lead` and `respond_to_connection` from `public, anon, authenticated`; grants `EXECUTE` strictly to `service_role`.
  - Adds `check_public_rate_limit(p_bucket_key, p_max_hits, p_window_seconds)` (`SECURITY DEFINER`, `set search_path = ''`, `service_role` only).
  - Hardens `respond_to_connection` (`FOR UPDATE` row lock, `status = 'pending'` single-use check, 30-day token expiry, nulls `response_token_hash` after decision) and updates `get_connection_invite_summary` (checks `is_public = true` + workspace card slug).
  - Scopes `cancel_jobs_on_lead_opt_out` and `cancel_jobs_on_connection_change` by owner `user_id` and adds `trg_validate_lead_submission_connection_owner`.
  - Adds `trg_protect_workspace_ownership` and `trg_protect_workspace_member_identity`.
  - Tightens `connections` & `meeting_notes` `UPDATE`/`DELETE` RLS and adds `trg_protect_connections_ownership` / `trg_protect_meeting_notes_ownership`.
  - Replaces `profile_media_public_read` with `profile_media_select_own` (public asset URLs continue serving via `public = true` without exposing bucket listing).
  - Adds cross-table slug uniqueness triggers (`trg_profiles_cross_slug_unique`, `trg_workspace_cards_cross_slug_unique`) and `trg_workspace_cards_entitlement`.
  - Adds missing `set_updated_at()` triggers (`workspaces`, `workspace_invitations`, `workspace_cards`), `sharing_configs` `service_role` grant, and 9 missing indexes.
- **Server-Only Public Endpoints & Trusted IP Extraction:**
  - Created `src/lib/security/client-ip.ts` (`extractTrustedClientIp`: prefers Vercel Edge `x-vercel-forwarded-for` / `x-real-ip`, validates IPv4/IPv6 with `net.isIP()`).
  - Updated `POST /api/public/leads` and `POST /api/public/connections/respond` to require `isServerSupabaseAdminConfigured()`, invoke RPCs through `createAdminClient()` (`service_role`), apply `check_public_rate_limit`, and handle `already_responded` (`409`) & `expired` (`410`).
  - Added browser-context runtime guards to `src/lib/supabase/admin.ts` and `src/lib/security/token-crypto.ts`.
- **OAuth, Crypto, Otter & Error-Hygiene Hardening:**
  - Enforced minimum 32-char `OAUTH_TOKEN_ENCRYPTION_KEY` and strict 12-byte IV + 16-byte GCM tag lengths in `token-crypto.ts`.
  - Switched Meta Facebook token exchange to `POST` body and Graph `/me` to `Authorization: Bearer` header; switched OAuth `state` verification to `crypto.timingSafeEqual`.
  - Hardened `validateRecordingUrl()` (HTTPS only, IPv6/CGNAT/loopback/ULA/link-local blocking), added `isUserAuthorizedForOtterApi()` + `OTTER_ALLOWED_USER_IDS` allowlist, and added `workspace_members` verification in `/api/webhooks/otter`.
  - Hardened `sanitizeRedirectPath()` and sanitized error responses across `/api/cron/process-jobs`, `/api/webhooks/otter`, `/api/profile/media`, `/api/onboarding/resume`, and `auth.actions.ts`.

---

## 6. Supabase Audit

> **Honesty Separation:** Below we strictly separate **static SQL inspection** (all 10 migration files in `supabase/migrations/`) from **live read-only CLI inspection** against verified Supabase project `Avtive` (`qjcrakuoeuwczqklinba`). **Zero remote migrations or production mutations were executed.**

### 6.1 Live Read-Only Migration History (`npx supabase migration list --linked`)

Verified against `https://qjcrakuoeuwczqklinba.supabase.co`:

| Migration Version | Filename | Remote Status (`qjcrakuoeuwczqklinba`) |
| --- | --- | --- |
| `202612090001` | `core_application_tables.sql` | **Applied** |
| `202612090002` | `private_resumes_storage.sql` | **Applied** |
| `20261210083524` | `individual_profile_and_entitlements.sql` | **Applied** |
| `20261210083722` | `individual_media_storage.sql` | **Applied** |
| `20261210091749` | `individual_sharing_configs.sql` | **Applied** |
| `20261210093507` | `individual_leads_connections_scheduler.sql` | **Applied** |
| `20261210102522` | `individual_dashboard_integrations.sql` | **Applied** |
| `20261212074436` | `card_scan_matching_and_handle.sql` | **PENDING (Not Applied Remotely)** |
| `20261212150000` | `individual_workspaces_and_otter.sql` | **PENDING (Not Applied Remotely)** |
| `20261213071043` | `production_qa_security_hardening.sql` | **PENDING (New QA Migration)** |

### 6.2 Static SQL Schema, RLS, `SECURITY DEFINER` & Storage Audit

- **All 25 tables verified with RLS enabled:** `profiles`, `contact_information`, `social_links`, `profile_expertise_skills`, `user_settings`, `company_profiles`, `company_contacts`, `company_social_links`, `user_entitlements`, `sharing_configs`, `lead_capture_configs`, `follow_up_configs`, `connections`, `lead_submissions`, `scheduled_jobs`, `public_rate_limits`, `meeting_notes`, `reminders`, `notifications`, `linked_accounts`, `linked_account_secrets`, `workspaces`, `workspace_members`, `workspace_invitations`, `workspace_cards`.
- **`linked_account_secrets` & `public_rate_limits`:** Zero `anon`/`authenticated` policies; accessible strictly via `service_role` / `SECURITY DEFINER`.
- **All `SECURITY DEFINER` functions:** Verified `set search_path = ''` across every function; `submit_public_lead` and `respond_to_connection` locked to `service_role` in `20261213071043`; `get_public_card` and `match_public_profile_from_card` return strictly allowlisted public fields (`is_public = true`, caller excluded on card match).
- **Storage Buckets (`resumes`, `card-scans`, `profile-media`):**
  - `resumes` (`public = false`, 10 MB, PDF/DOCX/TXT): strict own-folder RLS (`(storage.foldername(name))[1] = auth.uid()::text`).
  - `card-scans` (`public = false`, 8 MB, JPEG/PNG/WebP): strict own-folder RLS.
  - `profile-media` (`public = true`, 5 MB, JPEG/PNG/WebP/GIF): direct public object URLs work for public cards; `20261213071043` narrows `SELECT` policy to own folder to stop anonymous UUID listing.

---

## 7. Authentication Audit

Inspected `src/lib/supabase/{client,server,proxy,session-persistence}.ts`, `src/proxy.ts`, `src/features/auth/{auth.actions,auth.queries,auth.schemas}.ts`, `src/app/(auth)/auth/callback/route.ts`, and `src/app/api/auth/forgot-password/route.ts`.

| Flow | Code Readiness | Verification Status | Notes |
| --- | --- | --- | --- |
| 1. Registration & duplicate email handling | Ready | Verified (Vitest + E2E) | Normalizes email, prevents account enumeration, handles obfuscated empty `identities`. |
| 2–3. 6-digit OTP verification & resend | Ready | Verified (Vitest) | Requires Supabase **Confirm signup** template to emit `{{ .Token }}` and custom SMTP for production volume. |
| 4–6. Login, invalid password, unverified account | Ready | Verified (Vitest + E2E) | `Keep me logged in` now properly switches between session-only and persistent auth cookies across browser, server, and proxy. |
| 7–8. Google Sign-In & OAuth PKCE callback | Code Ready; Dashboard Verification Required | Verified (Vitest) | `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` is set in Vercel, but Google Cloud Console redirect URI (`https://qjcrakuoeuwczqklinba.supabase.co/auth/v1/callback`) and Supabase Google provider must be verified manually by owner. |
| 9–11. Forgot password, reset callback, update password | Ready | Verified (Vitest + E2E) | Non-enumerating `/api/auth/forgot-password`; requires `https://app.avtive.app/auth/callback` & `/update-password` in Supabase Redirect URLs. |
| 12–14. Logout, session refresh, expired session | Ready | Verified (Vitest) | `proxy.ts` refreshes via `getClaims()`, respects `avtive_session_mode=session`, and forwards `@supabase/ssr` `Cache-Control: private, no-store` headers. |
| 15–18. Invalid callback params, open redirect, route guards, public routes | Ready | Verified (Vitest + E2E) | `resolveRequestOrigin()` validates `x-forwarded-host` against `NEXT_PUBLIC_SITE_URL`; `sanitizeRedirectPath()` blocks control chars, protocol-relative URLs, `/api/*`, and `/auth/callback`. All 5 tested workspace routes redirect unauthenticated visitors to `/login`. |

---

## 8. Cron Audit

Inspected `src/app/api/cron/process-jobs/route.ts` and verified live Vercel billing plan (`hobby`).

- **Authentication:** Requires `CRON_SECRET`; returns HTTP `503` if unset, HTTP `401` on mismatch; uses constant-time `crypto.timingSafeEqual` on `Authorization: Bearer <secret>`.
- **Privileged Access:** Uses server-only `createAdminClient()` (`SUPABASE_SECRET_KEY`); fails closed with `503` if missing.
- **Concurrency & Reliability:**
  - Atomically claims each row via `UPDATE scheduled_jobs SET status = 'processing', attempts = attempts + 1 WHERE id = $1 AND status = 'pending'`.
  - Reclaims stale `processing` rows older than 10 minutes (`attempts < 3` → `pending`; `attempts >= 3` → `failed`).
  - Re-checks `connections` existence, `status`, `follow_up_status`, and `lead_submissions.communication_consent` / `opted_out_at` before sending.
  - Marks unconfigured email/WhatsApp jobs as `provider_unconfigured` (never simulates delivery).
  - Exported `maxDuration = 60`, sanitized DB errors (no raw Postgres strings in 500 JSON), and redacts `Bearer` tokens / key prefixes in `last_error` & `error_message`.
- **Vercel Plan & Schedule Configuration ([`vercel.json`](../../vercel.json)):**
  - Live `get_auth_user` confirmed billing plan **`hobby`**.
  - Legacy `crons` only allows 1 execution per day on Hobby. Configured **Vercel Schedules** (`schedules["process-scheduled-jobs"]`): `schedule: "*/15 * * * *"`, `path: "/api/cron/process-jobs"`, `requestMethod: "POST"` (supported on Hobby with 15-minute jitter; automatically sends `Authorization: Bearer $CRON_SECRET`).

---

## 9. Provider Configuration Audit

### 9.1 Integration Status Matrix

| Integration | Classification | Server-Only Credentials | Notes |
| --- | --- | --- | --- |
| **Supabase Auth Emails** | **1. Code implemented & provider active** *(custom SMTP recommended)* | Managed in Supabase Dashboard | Default Supabase mailer has strict hourly rate limits; configure Resend SMTP before launch. |
| **Resend (Follow-Up Emails)** | **1. Code implemented & Vercel env configured** *(pending domain DNS + `CRON_SECRET`/`SUPABASE_SECRET_KEY`)* | `RESEND_API_KEY`, `EMAIL_FROM` / `RESEND_FROM_EMAIL` | Confirmed set in Vercel Production; verify DNS SPF/DKIM/DMARC in Resend Dashboard. |
| **Gemini AI (Smart Notes & Assistant)** | **1. Code implemented & Vercel env configured** | `GEMINI_API_KEY`, `AI_PROVIDER`, `GEMINI_MODEL` | Confirmed set in Vercel Production. Note: code default fallback `gemini-3.5-flash-lite` falls back cleanly to `gemini-flash-lite-latest` on 404/503 if `GEMINI_MODEL` is unset. |
| **Google Sign-In (Supabase Auth)** | **2 / 5. Code implemented & flag enabled; verify Supabase + Google Cloud Console** | Configured in Supabase Dashboard | `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` in Vercel; verify OAuth consent screen is "In production" and callback URI matches `qjcrakuoeuwczqklinba.supabase.co`. |
| **Meta WhatsApp Cloud API** | **2. Code implemented; provider not configured** | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Missing in Vercel; jobs safely mark `provider_unconfigured`. |
| **LinkedIn OAuth (Linked Accounts)** | **2. Code implemented; provider not configured** | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY`, `SUPABASE_SECRET_KEY` | Missing in Vercel; UI honestly shows `OAuth Not Configured`. |
| **Meta Facebook OAuth (Linked Accounts)** | **2. Code implemented; provider not configured** | `META_APP_ID`, `META_APP_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY`, `SUPABASE_SECRET_KEY` | Missing in Vercel; token exchange & Graph `/me` hardened to POST + Bearer header. |
| **X OAuth 2.0 PKCE (Linked Accounts)** | **2. Code implemented; provider not configured** | `X_CLIENT_ID`, `X_CLIENT_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY`, `SUPABASE_SECRET_KEY` | Missing in Vercel; UI honestly shows `OAuth Not Configured`. |
| **Instagram OAuth (Linked Accounts)** | **4 / 5. Not implemented; requires Meta Instagram Business Login app approval** | Requires dedicated Instagram Business API flow | Explicitly disabled in UI and `/connect`/`/callback`; never pretends to be configured when Facebook credentials exist. |
| **Otter.ai Manual `.txt` Import** | **1. Code implemented & operational** | None required | Local parser handles Otter TXT exports directly. |
| **Otter.ai Enterprise API & Webhook** | **2 / 5. Code implemented; requires Otter Enterprise workspace** | `OTTER_API_KEY`, `OTTER_WEBHOOK_SECRET`, `OTTER_ALLOWED_USER_IDS`, `SUPABASE_SECRET_KEY` | Missing in Vercel; now protected by explicit user UUID allowlist (`OTTER_ALLOWED_USER_IDS`) and hardened HTTPS SSRF validation. |

### 9.2 Server-Only Secret Isolation & AES-256-GCM Format

- Verified via automated test (`tests/unit/production-qa-security.test.ts`): **zero** Client Components (`"use client"`) import `@/lib/supabase/admin` or `@/lib/security/token-crypto`, and zero server secrets use `NEXT_PUBLIC_*`.
- **`OAUTH_TOKEN_ENCRYPTION_KEY` exact specification (`src/lib/security/token-crypto.ts`):**
  - **Expected format:** UTF-8 string of **at least 32 characters** (recommended: 64 hex characters generated via `openssl rand -hex 32`).
  - **Key derivation:** `crypto.createHash("sha256").update(raw, "utf8").digest()` → exact 32-byte (256-bit) key.
  - **Ciphertext envelope:** `v1:<base64url(12-byte random IV)>:<base64url(16-byte GCM authTag)>:<base64url(ciphertext)>` using `aes-256-gcm`.

---

## 10. Vercel Deployment Configuration

> **Honesty Separation:** Clearly distinguishes **Repository Configuration** (on `fix/avtive-production-qa-hardening`) from **Live Authenticated Vercel Project Settings** queried read-only via Vercel MCP.

### 10.1 Repository Configuration (Added on QA Branch)
- **[`.vercelignore`](../../.vercelignore):** Root-anchored exclusions (`/node_modules`, `/.next`, `/out`, `/coverage`, `*.tsbuildinfo`, `/.env*`, `/docs`, `/tests`, `/.agents`, `/supabase`, `/.git`, `/.vercel`, `/playwright.config.ts`, `/playwright-report`, `/test-results`). Verified by unit test: `/supabase` is root-anchored so `src/lib/supabase/` is NEVER excluded, while the 147 MB `docs/design-reference/Avtive.pdf` IS excluded.
- **[`vercel.json`](../../vercel.json):** Configures Vercel Schedule `process-scheduled-jobs` (`*/15 * * * *` → `POST /api/cron/process-jobs`), compatible with Hobby plan.

### 10.2 Live Vercel Project Inspection (`aleenaknawab-9272s-projects/avtive`, Read-Only)
- **Project ID:** `prj_A3jCgerS7AG0OftSGkhFlMmmvneX` | **Plan:** `hobby`
- **Production Domain:** `avtive-chi.vercel.app` (verified)
- **Deployment Protection (`ssoProtection`):** **Enabled** (`deploymentType: "all_except_custom_domains"`). Public visitors on `.vercel.app` hit a Vercel login wall; attaching custom domain `app.avtive.app` exposes production publicly while keeping Preview deployments protected.
- **GitHub Integration:** Authorized namespaces currently `aleenanawab` and `Linqbyavtive` — **`avtive1/AVTIVE` is not linked yet**.
- **Live Production Env Vars Present (13):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`, `NEXT_PUBLIC_AUTH_APPLE_ENABLED`, `NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_ENV`, `AI_PROVIDER`, `GEMINI_MODEL`, `EMAIL_FROM`, `RESEND_FROM_EMAIL`, `GEMINI_API_KEY` *(sensitive)*, `RESEND_API_KEY` *(sensitive)*.
- **Live Production Env Vars Missing (Blocking):** `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY`, plus optional provider credentials.

---

## 11. Responsive Testing Results

Executed real headless Chromium rendering via Playwright (`npm run test:e2e`) against the built Next.js production server (`npm run start`) across all **9 required viewports**:

| Viewport | `/` (Entry) | `/register` | `/login` | `/forgot-password` | Horizontal Overflow | Broken Images | Runtime Page Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **320 × 640** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **360 × 800** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **375 × 812** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **390 × 844** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **430 × 932** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **768 × 1024** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **1024 × 768** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **1366 × 768** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |
| **1440 × 900** | PASS | PASS | PASS | PASS | 0 px | 0 | 0 |

**Not Executed in Automated E2E (Honest Disclosure):** Authenticated workspace screens (`/dashboard`, `/profile`, `/settings`, `/sharing/qr-code`, `/leads/capture`) were NOT executed live in Playwright during this run because no dedicated non-production `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` test account was supplied (per Section 13: never invent credentials or use production customer accounts). The Playwright authenticated responsive test is ready in `tests/e2e/smoke.spec.ts` once staging test credentials are provided.

---

## 12. Test Results

All verification commands below were actually executed against the final code on `fix/avtive-production-qa-hardening`:

| Command | Status | Outcome |
| --- | --- | --- |
| `npm ci` | **PASS** | Exit 0 (`874` packages installed cleanly from `package-lock.json`) |
| `npm run lint` (`NODE_OPTIONS="--v8-pool-size=1"`) | **PASS** | Exit 0 (0 errors, 0 warnings) |
| `npm run typecheck` | **PASS** | Exit 0 (`tsc --noEmit`, 0 errors) |
| `npm test` | **PASS** | Exit 0 (**29/29 test files**, **156/156 tests passed**) |
| `npm run build` | **PASS** | Exit 0 (Next.js 16.2.7 webpack, 49 routes compiled, 16 static pages prerendered) |
| `npm run test:e2e` | **PASS (15 passed, 1 skipped)** | Exit 0 (15/15 public/auth + 9-viewport responsive tests passed; 1 env-gated authenticated test skipped) |

---

## 13. GitHub Actions Configuration

Created [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml):
- **Triggers:** `push` to `main` and `pull_request` targeting `main` (with `concurrency` cancel-in-progress).
- **Runtime:** `ubuntu-latest`, Node.js `24`, npm cache enabled, 20-minute timeout.
- **Checks Executed:** `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` → `npm run build`.
- **Secrets Policy:** Uses strictly non-production placeholder `NEXT_PUBLIC_*` values; **zero** production credentials and **zero** automatic production deployment.

---

## 14. E2E Testing Status

- **Framework Added:** `@playwright/test` (`devDependency`), configured in [`playwright.config.ts`](../../playwright.config.ts) with `npm run test:e2e`, completely isolated from Vitest (`vitest.config.ts` already excludes `tests/e2e/**`).
- **Implemented & Passing Tests ([`tests/e2e/smoke.spec.ts`](../../tests/e2e/smoke.spec.ts)):**
  1. Home page entry choices + navigation to `/login`
  2. `/register` local field validation
  3. `/login` `Keep me logged in` checkbox toggle + empty & invalid email validation
  4. `/forgot-password` public accessibility + email validation
  5. Unauthenticated redirect to `/login` across 5 protected routes (`/dashboard`, `/profile`, `/settings`, `/sharing/qr-code`, `/leads/capture`)
  6. Unknown public card `/p/nonexistent-card-qa-check-9999` returns HTTP `404`
  7–15. Zero horizontal overflow, zero broken images, and zero runtime errors across all 9 viewports (`320px`–`1440px`)
- **Skipped (By Design):** Test #16 (Authenticated Workspace Smoke across `/dashboard`, `/profile`, `/settings`, `/sharing/qr-code`, `/leads/capture` at `390px` & `1440px`) — activates automatically when non-production `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD` env vars are provided.

---

## 15. Files Created

1. `.github/workflows/ci.yml`
2. `.vercelignore`
3. `docs/qa/avtive-manual-production-setup.md`
4. `docs/qa/avtive-production-qa-report.md`
5. `playwright.config.ts`
6. `src/lib/security/client-ip.ts`
7. `src/lib/supabase/session-persistence.ts`
8. `supabase/migrations/20261213071043_production_qa_security_hardening.sql`
9. `tests/e2e/smoke.spec.ts`
10. `tests/unit/production-qa-security.test.ts`
11. `tests/unit/session-persistence.test.ts`
12. `vercel.json`

---

## 16. Files Modified

1. `.env.example`
2. `.gitignore`
3. `eslint.config.mjs`
4. `package-lock.json`
5. `package.json`
6. `src/app/(workspace)/dashboard/linked-accounts/page.tsx`
7. `src/app/api/cron/process-jobs/route.ts`
8. `src/app/api/dashboard/assistant/route.ts`
9. `src/app/api/dashboard/smart-notes/otter/route.ts`
10. `src/app/api/linked-accounts/[provider]/callback/route.ts`
11. `src/app/api/linked-accounts/[provider]/connect/route.ts`
12. `src/app/api/onboarding/resume/route.ts`
13. `src/app/api/profile/media/route.ts`
14. `src/app/api/public/connections/respond/route.ts`
15. `src/app/api/public/leads/route.ts`
16. `src/app/api/webhooks/otter/route.ts`
17. `src/features/auth/auth.actions.ts`
18. `src/features/auth/auth.schemas.ts`
19. `src/features/cards/cards.queries.ts`
20. `src/features/dashboard/integrations.queries.ts`
21. `src/features/leads/leads.schemas.ts`
22. `src/lib/providers/otter.ts`
23. `src/lib/security/token-crypto.ts`
24. `src/lib/supabase/admin.ts`
25. `src/lib/supabase/client.ts`
26. `src/lib/supabase/proxy.ts`
27. `src/lib/supabase/server.ts`
28. `src/types/database.types.ts`
29. `tests/integration/public-leads-route.test.ts`
30. `tests/unit/database-migrations.test.ts`

---

## 17. Remaining Risks & External Error Monitoring Recommendation

### 17.1 Unresolved Blockers & Operational Risks
1. **3 Pending Supabase Migrations Not Applied Remotely:** Production Supabase (`qjcrakuoeuwczqklinba`) still lacks `20261212074436`, `20261212150000`, and `20261213071043`. Deploying the updated app before pushing `20261213071043` or before setting `SUPABASE_SECRET_KEY` will cause `/api/public/leads`, `/api/public/connections/respond`, and `/api/cron/process-jobs` to return `503`.
2. **Vercel Authentication Gate on `.vercel.app`:** Public digital cards on `avtive-chi.vercel.app` remain blocked to non-Vercel visitors until `app.avtive.app` is attached.
3. **Hobby Plan Schedule Jitter:** Vercel Schedules on Hobby run every 15 minutes with up to 15-minute jitter; time-critical 30-minute pending-connection reminders may fire 15–45 minutes after creation unless upgraded to Vercel Pro or paired with Supabase `pg_cron`.
4. **Dependency Security Advisories (`npm audit`):** Read-only `npm audit` reported **10 advisories** (`4 moderate`, `3 high`, `3 critical`) across `next`, `vitest`, `tinypool`, `postcss`, `sharp`, `zod`, `@vitest/mocker`, `css-select`, `css-what`, and `svgo`. Most require semver-major bumps or coordinated upstream patches (`fixAvailable: false` without `--force`); schedule a dedicated dependency maintenance PR after production cutover.
5. **Defense-in-Depth SQL Policies (Deferred):**
   - `scheduled_jobs` and `linked_accounts` still allow direct `authenticated` own-row RLS writes; moving all writes behind server-only RPCs is recommended in a follow-up migration.
   - `workspace_invitations_select_authorized` exposes `token_hash` to matching JWT email without checking `email_confirmed_at`; `workspace_members_insert_authorized` lets owner/admin insert a `user_id` directly.
6. **Workspace Invite Post-Login UX:** Logged-out visitors opening `/workspaces/invite/[token]` redirect to `/login` without carrying `?next=/workspaces/invite/[token]`.
7. **Stray Local File `.envl.ocal`:** Ignored by `.gitignore` (never tracked), but should be deleted locally by the developer.
8. **Authenticated E2E Coverage:** Not yet executed against a staging test user account; wire a staging E2E job once a dedicated staging Supabase project exists.

### 17.2 External Error Monitoring Recommendation (Not Installed — Documented for Approval)

**Recommended Provider:** **Sentry (`@sentry/nextjs`)** (or **Vercel Log Drains** → Better Stack / Datadog if already standardized on log aggregation).

- **Benefits:** Captures unhandled server route exceptions, React Server Component errors, Edge/Proxy crashes, and client rendering failures with source-mapped stack traces, release commit tracking, and alert routing to Slack/email.
- **Cost:** Sentry Developer plan is **\$0/month** (5,000 errors/month, 1 user); Team plan starts at **\$26/month** (50,000 errors/month, multi-seat, alerts).
- **PII Scrubbing & Privacy Requirements (Mandatory for Avtive):**
  - Set `sendDefaultPii: false` in `sentry.server.config.ts`, `sentry.edge.config.ts`, and `sentry.client.config.ts`.
  - Add a `beforeSend` scrubber stripping `authorization`, `cookie`, `x-otter-signature`, email addresses, phone numbers, resume text, and OCR card scan text from request bodies, breadcrumbs, and exception values.
  - Disable Session Replay (`replaysSessionSampleRate: 0`) on auth, profile, card scanner, and lead capture routes so visitor PII is never recorded.
- **Required Configuration (when approved):** `SENTRY_DSN` (server/client DSN), `SENTRY_AUTH_TOKEN` (CI build-time source maps only), `SENTRY_ORG`, `SENTRY_PROJECT`.

---

## 18. Manual Tasks for the User

See the complete step-by-step owner runbook in **[`docs/qa/avtive-manual-production-setup.md`](./avtive-manual-production-setup.md)** covering exact dashboard locations, variable formats, verification steps, and redeploy requirements across:
1. Supabase CLI (`db push --dry-run` → `db push`) & Supabase Dashboard (Auth URLs, 6-digit OTP email template + custom SMTP, Google OAuth + manual linking).
2. Vercel Dashboard (`SUPABASE_SECRET_KEY`, `CRON_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY`, `app.avtive.app` domain + `all_except_custom_domains` protection, `NEXT_PUBLIC_SITE_URL`, GitHub App link to `avtive1/AVTIVE`, Vercel Schedules verification).
3. Google Cloud Console (Authorized JS origins, Supabase OAuth redirect URI, publishing consent screen).
4. Resend Dashboard (SPF/DKIM/DMARC domain verification matching `EMAIL_FROM`).
5. Domain DNS Provider (`app.avtive.app` CNAME + Resend records).
6. Optional external providers (WhatsApp Cloud API, LinkedIn/Meta Facebook/X OAuth, Otter.ai Enterprise + `OTTER_ALLOWED_USER_IDS`).
