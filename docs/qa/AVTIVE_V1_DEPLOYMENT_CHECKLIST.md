# AVTIVE V1 — Deployment & Operations Checklist

- **Target Repository:** `https://github.com/avtive1/AVTIVE.git`
- **Feature Branch Ready for PR:** `fix/v1-final-figma-onboarding-workspace-beta`
- **Production Branch:** `main` (currently live at commit `1ca3239` — **do NOT merge or deploy without explicit owner sign-off**)
- **Company Vercel Project:** `avtives-projects/avtive` (`prj_11UFelVUuYmqoJ5S22F04ugIkbb2`, account `avtiveai-9581`)
- **Current Production Deployment:** `dpl_D6RGpfoxETtvTusuTZWEKSu8hbAd` (`https://avtive-rho.vercel.app/`, intended custom domain `https://app.avtive.app`)
- **Supabase Project:** `Avtive` (`qjcrakuoeuwczqklinba`)

> **Security Rule:** Never paste, commit, or log secret key values, SMTP passwords, or OAuth client secrets into repository files, PR comments, or terminal output.

---

## 1. Verified Vercel Environment Variables (Names Only)

All **14 core Production environment variables** were verified present on `avtives-projects/avtive` (`prj_11UFelVUuYmqoJ5S22F04ugIkbb2`):

### Core Supabase & Application URL (Verified Present)
- `NEXT_PUBLIC_SUPABASE_URL` (`https://qjcrakuoeuwczqklinba.supabase.co`)
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` *(server-only — required for `/api/public/leads`, public workspace invite previews, and admin operations)*
- `NEXT_PUBLIC_SITE_URL` (`https://avtive-rho.vercel.app` — starts with `https://`, enabling CSP `upgrade-insecure-requests`)
- `NEXT_PUBLIC_APP_ENV` (`production`)

### Authentication Providers (Verified Present)
- `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`
- `NEXT_PUBLIC_AUTH_APPLE_ENABLED`
- `NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED`

### Email Delivery, Cron & AI (Verified Present)
- `RESEND_API_KEY`
- `EMAIL_FROM` / `RESEND_FROM_EMAIL`
- `CRON_SECRET` *(protects `GET /api/cron/process-jobs`)*
- `AI_PROVIDER` (`gemini`)
- `GEMINI_MODEL`
- `GEMINI_API_KEY`

### Optional / Conditional Variables (Verify Only If Feature Enabled)
- `OAUTH_TOKEN_ENCRYPTION_KEY` — 32-byte base64/hex key *(required before enabling Linked Accounts OAuth token persistence)*
- Optional external provider keys (only if activated): `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `META_APP_ID`, `META_APP_SECRET`, `X_CLIENT_ID`, `X_CLIENT_SECRET`, `OTTER_API_KEY`, `OTTER_WEBHOOK_SECRET`

### CI / Authenticated Playwright E2E (GitHub Actions Secrets)
- `E2E_TEST_EMAIL` & `E2E_TEST_PASSWORD` — Provision a dedicated non-admin QA test account in GitHub Actions Secrets so CI executes Test #35 (`Authenticated Workspace, Onboarding, Free-Beta & Zoom E2E`).

---

## 2. Verified Supabase Auth, Google OAuth & Resend SMTP Configuration

Verified on `Avtive` (`qjcrakuoeuwczqklinba`) and `avtive.app`:
- **Custom SMTP:** Configured via Resend (`smtp.resend.com:465`, sender `hello@avtive.app`), with DNS **DKIM, SPF, MX, and DMARC** records verified active on `avtive.app`.
- **Auth Policies:** Email confirmation remains enabled with 6-digit OTP (`{{ .Token }}`).
- **Redirect URLs:** Confirm the following remain allowlisted in **Supabase Dashboard → Auth → URL Configuration** (especially when switching to `https://app.avtive.app`):
  - `https://avtive-rho.vercel.app/auth/callback`
  - `https://avtive-rho.vercel.app/reset-password`
  - `https://avtive-rho.vercel.app/update-password`
  - `https://app.avtive.app/auth/callback` *(when custom domain is promoted)*
  - `http://localhost:3000/auth/callback` *(local dev)*
- **Google OAuth:** Confirm authorized redirect URI in Google Cloud Console includes `https://qjcrakuoeuwczqklinba.supabase.co/auth/v1/callback`.

---

## 3. Supabase Database Migration Status & Owner Approval Step

- **Migrations #1–#16:** Applied & synchronized on `Avtive` (`qjcrakuoeuwczqklinba`).
- **Pending Migration #17 (Additive, Forward-Only, Non-Destructive):**
  - File: `supabase/migrations/20261221160000_v1_final_personal_bootstrap_scoping_free_beta.sql`
  - Dry-run status: **Verified (`exit 0`, `dryRun: true`)** — ONLY Migration #17 is pending.
  - Scope summary:
    1. Exempts `is_personal = true` from `enforce_workspace_limit()` (preserves 3-workspace cap for non-personal workspaces).
    2. Adds advisory-locked `public._bootstrap_personal_workspace_for_user` + authenticated `public.ensure_personal_workspace` RPC (`SECURITY DEFINER`, `set search_path = ''`, revoked from `public`/`anon`).
    3. Updates `respond_to_workspace_invitation()` to bootstrap invitees' own Personal Workspace inside the acceptance transaction.
    4. Runs an idempotent additive backfill repairing any existing user missing a Personal Workspace, Owner membership row, or valid `active_workspace_id`.
    5. Creates `public.onboarding_resume_drafts` with `auth.uid() = user_id` RLS.
    6. Adds `workspace_id` + partial unique indexes + scoped RLS to `public.sharing_configs`.
    7. Tightens RLS on `lead_submissions`, `reminders`, `ai_action_items`, `recommendations`, `contact_tags`; fixes `get_recommendation_request_preview`; unlocks V1 Free-Beta card themes in DB triggers (preserving `22023` allowlist); drops 3 duplicate indexes.
- **Execution Commands (Run ONLY after explicit owner approval):**
  ```powershell
  # 1. Confirm dry-run immediately before pushing
  npx supabase db push --remote --dry-run

  # 2. Apply Migration #17 to Supabase
  npx supabase db push --remote

  # 3. Confirm 17/17 migrations are synchronized
  npx supabase migration list --remote
  ```

---

## 4. Pull Request, Preview & Controlled Beta Production Rollout Sequence

1. **Open & Review Pull Request:**
   - PR creation link: `https://github.com/avtive1/AVTIVE/pull/new/fix/v1-final-figma-onboarding-workspace-beta`
   - Wait for GitHub Actions CI (`.github/workflows/ci.yml`, 12 stages) and Vercel Preview build to report green.
2. **Apply Migration #17** (Section 3) right before or alongside merging the PR *(Note: Migration #17 is backward-compatible with commit `1ca3239`, so applying it immediately before the app cutover causes zero downtime).*
3. **Merge PR into `main` & Deploy to Production (`avtives-projects/avtive`):**
   - Merge `fix/v1-final-figma-onboarding-workspace-beta` → `main` via GitHub PR.
   - Confirm Vercel Production deployment builds and goes `READY`.
4. **Post-Deploy Live Controlled-Beta Smoke Verification (Mandatory Before Opening to Beta Users):**
   - **Welcome Back (`/`):** Verify original left/right hand artwork loads, `0` radios, no `< Back` button, and CSP/HSTS headers active.
   - **New User Signup → 4-Step Onboarding:** Register a real test inbox → verify 6-digit OTP → Step 1 Upload CV (confirm no auto-skip timer, extracted vs missing badges, manual Continue) → Step 2 Pick Style (all 4 Free-Beta themes unlocked) → Step 3 Profile Details (confirm persisted draft survives reload) → Step 4 Digital Card Preview → Dashboard.
   - **Profile Completion & Verification:** Confirm incomplete profile shows `< 100%`; complete all required personal fields → confirm `100% Profile Completed` + `"Verify Identity"` CTA (and NO `"Verified"` badge until identity approval).
   - **Owner & Invitee Personal Workspaces:** Create a Team workspace, invite a second real test account, open `/workspaces/invite/[token]` logged out, sign up/accept → confirm BOTH Owner and Invitee have their own persisted Personal Workspace (`Owner`) AND the shared Team Workspace, with zero cross-workspace bleed across Sharing, Leads, Notes, Reminders, and Recordings.
   - **Authenticated E2E Test #35:** Run `E2E_TEST_EMAIL=... E2E_TEST_PASSWORD=... npm run test:e2e` against a dedicated QA account to close the last `BLOCKED` gate.

---

## 5. Zero-Downtime Rollback Plan

1. **Application Rollback:**
   - In **Vercel Dashboard → `avtives-projects/avtive` → Deployments**, promote deployment `dpl_D6RGpfoxETtvTusuTZWEKSu8hbAd` (`main` commit `1ca3239`) back to Production (or run `vercel rollback`).
2. **Database Compatibility:**
   - Migration #17 is **strictly additive and backward-compatible** with `1ca3239`: `sharing_configs.workspace_id` is nullable (preserving legacy personal rows where `workspace_id IS NULL`), `onboarding_resume_drafts` and `ensure_personal_workspace` are unused by `1ca3239`, and existing Personal Workspaces created by the backfill are safely readable by `1ca3239`.
   - **No destructive database rollback** is required if the application is rolled back to `1ca3239`.
