# AVTIVE V1 — Deployment & Operations Checklist

- **Target Repository:** `https://github.com/avtive1/AVTIVE.git`
- **Current Production Branch & Commit:** `main` (`bbee033e46ce1c5a54a0cd4eb01ac6ccd46b53a7`)
- **Current Feature Branch for PR Review:** `fix/restore-team-self-selection-screen` *(do NOT merge into `main` or promote to Production without owner review & approval)*
- **Company Vercel Project:** `avtives-projects/avtive` (`prj_11UFelVUuYmqoJ5S22F04ugIkbb2`, account `avtiveai-9581`)
- **Current Live Production Deployment:** `dpl_7iWN6BnWzjGJsW5X94x7HAYXrp16` (`https://avtive-rho.vercel.app/`, verified built from `bbee033e46ce1c5a54a0cd4eb01ac6ccd46b53a7`)
- **Supabase Project:** `Avtive` (`qjcrakuoeuwczqklinba`)

> **Security Rule:** Never paste, commit, or log secret key values, SMTP passwords, or OAuth client secrets into repository files, PR comments, or terminal output.

---

## 1. Verified Vercel Production Environment Variables (Names Only)

Verified present via Vercel Deployment API on `dpl_7iWN6BnWzjGJsW5X94x7HAYXrp16` (`avtives-projects/avtive`):

### Core Supabase & Application URL (Verified Present)
- `NEXT_PUBLIC_SUPABASE_URL` (`https://qjcrakuoeuwczqklinba.supabase.co`)
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` *(server-only — `/api/public/leads`, public invite previews, admin operations)*
- `NEXT_PUBLIC_SITE_URL` (`https://avtive-rho.vercel.app` — HTTPS enables CSP `upgrade-insecure-requests`)
- `NEXT_PUBLIC_APP_ENV` (`production`)

### Authentication Providers (Verified Present)
- `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`
- `NEXT_PUBLIC_AUTH_APPLE_ENABLED`
- `NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED`

### Email Delivery, Scheduler, AI & Encryption (Verified Present)
- `RESEND_API_KEY`
- `EMAIL_FROM` / `RESEND_FROM_EMAIL`
- `CRON_SECRET` *(verified enforcing `HTTP 401` on unauthenticated `/api/cron/process-jobs`; scheduled via `vercel.json` `schedules` every 15 min)*
- `AI_PROVIDER`, `GEMINI_MODEL`, `GEMINI_API_KEY`
- `OAUTH_TOKEN_ENCRYPTION_KEY` *(verified present in Production runtime env)*

### CI / Authenticated Playwright E2E (GitHub Actions Secrets — Required to Unblock Test #36)
- `E2E_TEST_EMAIL` & `E2E_TEST_PASSWORD` — Provision a dedicated non-admin QA test account in GitHub Actions Secrets so CI and release QA can run Test #36 (`Authenticated Workspace, Onboarding, Free-Beta & Zoom E2E`).

---

## 2. Verified Supabase Auth, Google OAuth & Resend SMTP Configuration

Verified on `Avtive` (`qjcrakuoeuwczqklinba`) and `avtive.app`:
- **Custom SMTP:** Resend (`smtp.resend.com:465`, sender `hello@avtive.app`) with active **DKIM, SPF, MX, and DMARC** records on `avtive.app`.
- **Auth Policies:** Email confirmation remains enabled with 6-digit OTP (`{{ .Token }}`).
- **Redirect URLs:** Confirm the following are allowlisted in **Supabase Dashboard → Auth → URL Configuration** (and add preview wildcard if testing OAuth on Vercel Preview URLs):
  - `https://avtive-rho.vercel.app/auth/callback`
  - `https://avtive-rho.vercel.app/reset-password`
  - `https://avtive-rho.vercel.app/update-password`
  - `https://*-avtives-projects.vercel.app/auth/callback` *(recommended for Vercel Preview OAuth verification)*
  - `https://app.avtive.app/auth/callback` *(when custom domain is promoted)*
  - `http://localhost:3000/auth/callback` *(local dev)*
- **Google OAuth:** Confirm authorized redirect URI in Google Cloud Console includes `https://qjcrakuoeuwczqklinba.supabase.co/auth/v1/callback`.

---

## 3. Supabase Database Migration Status

- **Migrations #1–#17:** **ALL 17/17 APPLIED & SYNCHRONIZED** on `Avtive` (`qjcrakuoeuwczqklinba`) — verified via `supabase migration list --remote` (`202612090001` through `20261221160000_v1_final_personal_bootstrap_scoping_free_beta.sql`).
- **New Migrations on `fix/restore-team-self-selection-screen`:** **None (0)** — My Team / My Self onboarding intent reuses existing `user_metadata.account_type`, `ensure_personal_workspace`, and `/workspaces?create=1` without any schema change.

---

## 4. Pull Request, Preview & Production Promotion Steps

1. **Review PR:** `https://github.com/avtive1/AVTIVE/pull/new/fix/restore-team-self-selection-screen`
2. **Verify Preview Deployment:**
   - Confirm `Welcome Back (/)` → `Create Account` → `/signup` (exact Figma PDF Page 18 `My Team` / `My Self` screen, default `My Self`) → `Get Started` → `/register?accountType=...` → `< Back` navigation works on desktop & mobile with `0px` overflow.
   - Confirm `Login` from `/` and `Already have an account? Login` from `/signup` bypass Team/Self selection.
3. **Complete Live Authenticated & OTP Smoke Check (Required Before Production Promotion):**
   - Register a real test mailbox via `My Team` and `My Self`, confirm 6-digit OTP email arrives via Resend SMTP (`hello@avtive.app`), verify OTP, complete 4-step onboarding, confirm BOTH accounts retain their own persisted Personal Workspace (`Owner`), and verify `My Team` hands off to `/workspaces?create=1` without auto-granting roles.
   - Run `E2E_TEST_EMAIL=... E2E_TEST_PASSWORD=... npm run test:e2e` to close `BLOCKED` Test #36.
4. **Merge PR into `main` & Promote to Production** only after Steps 1–3 are signed off.

---

## 5. Zero-Downtime Rollback Plan

- In **Vercel Dashboard → `avtives-projects/avtive` → Deployments**, promote `dpl_7iWN6BnWzjGJsW5X94x7HAYXrp16` (`main` `bbee033`) back to Production. No database rollback is required (`fix/restore-team-self-selection-screen` introduces zero schema changes).
