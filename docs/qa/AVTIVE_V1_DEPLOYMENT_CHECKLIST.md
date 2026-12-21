# AVTIVE V1 — Deployment & Operations Checklist

- **Target Repository:** `https://github.com/avtive1/AVTIVE.git`
- **Feature Branch Ready for PR:** `feat/v1-simplification-hardening-qa`
- **Production Branch:** `main` *(do NOT merge or deploy without explicit owner sign-off)*
- **Production URL:** `https://avtive-rho.vercel.app` (or intended custom domain `https://app.avtive.app`)
- **Supabase Project:** `Avtive` (`qjcrakuoeuwczqklinba`)

> **Security Rule:** Never paste, commit, or log secret key values, SMTP passwords, or OAuth client secrets into repository files, PR comments, or terminal output.

---

## 1. Required Vercel Environment Variables (Names Only)

Verify these variable names exist in **Vercel Project Settings → Environment Variables** for **Production** (and **Preview** where appropriate):

### Core Supabase & Application URL
- `NEXT_PUBLIC_SUPABASE_URL` — `https://qjcrakuoeuwczqklinba.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable/anon key
- `SUPABASE_SECRET_KEY` — **Server-only** Supabase service-role/secret key *(required for `/api/public/leads`, public workspace invite previews, and admin operations)*
- `NEXT_PUBLIC_SITE_URL` — `https://avtive-rho.vercel.app` (must start with `https://` in Production so CSP enables `upgrade-insecure-requests` and OAuth/invite links resolve accurately)
- `NEXT_PUBLIC_APP_ENV` — `production` (or `preview`)

### Authentication Providers
- `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` — `true` (when Google OAuth is enabled in Supabase Auth)
- `NEXT_PUBLIC_AUTH_APPLE_ENABLED` — `false` (until Apple OAuth credentials are configured)
- `NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED` — `false` (until LinkedIn OIDC credentials are configured)

### Email Delivery & Automated Jobs
- `RESEND_API_KEY` — Server-only Resend API key for workspace invitations & automated V1 email follow-ups
- `EMAIL_FROM` and/or `RESEND_FROM_EMAIL` — Verified sender address on an authenticated domain
- `CRON_SECRET` — Strong random bearer token protecting `GET /api/cron/process-jobs`

### AI Assistant & Optional V1 Integrations
- `AI_PROVIDER` — `gemini`
- `GEMINI_MODEL` — e.g. `gemini-2.5-flash`
- `GEMINI_API_KEY` — Server-only Gemini API key
- `OAUTH_TOKEN_ENCRYPTION_KEY` — 32-byte base64/hex key *(required before enabling Linked Accounts OAuth token storage)*
- Optional future/provider-specific keys (only if enabled): `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `META_APP_ID`, `META_APP_SECRET`, `X_CLIENT_ID`, `X_CLIENT_SECRET`, `OTTER_API_KEY`, `OTTER_WEBHOOK_SECRET`

### CI / Automated E2E (GitHub Actions Secrets — Optional)
- `E2E_TEST_EMAIL` & `E2E_TEST_PASSWORD` — Dedicated non-admin QA test account to run Test #34 in CI

---

## 2. Supabase Authentication, Google OAuth & SMTP Verification

Before promoting to Production, verify in the **Supabase Dashboard (`qjcrakuoeuwczqklinba`)**:

1. **Auth → URL Configuration:**
   - **Site URL:** `https://avtive-rho.vercel.app` (or `https://app.avtive.app` when switched)
   - **Additional Redirect URLs:**
     - `https://avtive-rho.vercel.app/auth/callback`
     - `https://avtive-rho.vercel.app/reset-password`
     - `https://avtive-rho.vercel.app/update-password`
     - `https://*-aleenaknawab-9272s-projects.vercel.app/auth/callback` (if using Vercel preview URLs)
     - `http://localhost:3000/auth/callback` (local dev)
2. **Auth → Providers → Google:**
   - Confirm Google provider is enabled and Google Cloud OAuth authorized redirect URI includes `https://qjcrakuoeuwczqklinba.supabase.co/auth/v1/callback`.
3. **Auth → SMTP Settings & Email Templates:**
   - Confirm Custom SMTP (e.g., Resend SMTP) is enabled with a **verified sender domain** so 6-digit signup OTPs deliver reliably to arbitrary domains (not limited to sandbox recipients).
   - Confirm **Confirm Signup** email template displays `{{ .Token }}` for the 6-digit verification code.
   - Confirm **Email Confirmation** remains enabled (never disabled).

---

## 3. Supabase Database Migration Status & Approval Step

- **Migrations 1–15:** Already applied & synchronized on `Avtive (qjcrakuoeuwczqklinba)`.
- **Pending Migration #16 (Additive & Forward-Only):**
  - File: `supabase/migrations/20261221120000_v1_public_invite_preview_and_indexes.sql`
  - Dry-run status: **Verified (`exit 0`, `dryRun: true`)** — adds 6 performance indexes (`workspace_invitations`, `scheduled_jobs`, `connections`, `contacts`) and enriches `get_workspace_invitation_preview(p_token_hash)` with `invited_email` and `department_name` under `security definer` + `search_path = ''` revoked from `public`/`anon`.
- **Execution Commands (Run ONLY after explicit owner approval):**
  ```powershell
  # 1. Confirm dry-run again right before push
  npx supabase db push --remote --dry-run

  # 2. Apply Migration #16 to production Supabase
  npx supabase db push --remote

  # 3. Verify 16/16 migrations are synced
  npx supabase migration list --remote
  ```

---

## 4. Pull Request, Vercel Preview & Production Deployment Steps

1. **Open & Review Pull Request:**
   - Compare URL: `https://github.com/avtive1/AVTIVE/compare/main...feat/v1-simplification-hardening-qa`
   - Wait for GitHub Actions CI (`ci.yml` — 12 stages) and Vercel Preview deployment to report green.
2. **Verify Vercel Preview Deployment:**
   - Visit `/` → confirm single-account Welcome entry (no Team/Self radios), Avtive branding, and searchable ISO language selector.
   - Visit `/workspaces/invite/sample-audit-token-12345678` while logged out → confirm graceful public preview card (no forced `/login` redirect).
   - Test Google login & email registration with a real inbox → verify 6-digit OTP arrives and redirects to onboarding.
   - Test Workspace creation (max 3), member invitation email + copy-link fallback + Resend button, public invite preview, Personal Profile Setup redirect, and workspace switching.
   - Verify SkillsPicker (12 categories + custom skills + star up to 5) in onboarding and `/profile/expertise`.
   - Inspect response headers in DevTools → verify `Content-Security-Policy` includes `upgrade-insecure-requests` on HTTPS.
3. **Apply Migration #16** (Section 3) right before or alongside merging the PR.
4. **Merge PR into `main` & Deploy to Production:**
   - Merge `feat/v1-simplification-hardening-qa` into `main` via GitHub PR.
   - Allow Vercel Production auto-deploy (or run `vercel --prod` after confirmation).
5. **Post-Deploy Production Smoke Checks:**
   - Check `GET https://avtive-rho.vercel.app/` (`HTTP 200`, CSP + HSTS headers present).
   - Check `GET https://avtive-rho.vercel.app/p/<your-slug>` and submit a test lead → verify Connection History + in-app notification + scheduled follow-up job.
   - Verify Vercel Cron execution on `/api/cron/process-jobs` returns `HTTP 200` (and returns `HTTP 401` without `Authorization: Bearer $CRON_SECRET`).

---

## 5. Rollback & Recovery Instructions

1. **Application Rollback (Zero-Downtime):**
   - In **Vercel Dashboard → Deployments**, select the previous known-good Production deployment (`main` commit `12a321f`) and click **Promote to Production** (or `vercel rollback`).
2. **Database Compatibility & Rollback Safety:**
   - Migration #16 is **strictly additive and backward-compatible**: adding indexes and two optional return fields (`invited_email`, `department_name`) to `get_workspace_invitation_preview` does not break commit `12a321f`.
   - Therefore, rolling back the Vercel app to `12a321f` requires **no destructive database rollback**.
   - If the indexes or RPC ever need reverting later, issue a new forward-only migration dropping the 6 `idx_*` indexes by name (`DROP INDEX IF EXISTS ...`) rather than rewriting migration history.
