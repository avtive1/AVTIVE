# Avtive — Manual Production Setup & Cutover Runbook

> **Scope:** Exact owner-only actions required across Supabase, Vercel, Google Cloud Console, Resend, Domain DNS, and optional external providers before routing live public traffic to Avtive Production.
> **Security Rule:** This runbook contains **zero real secrets**. Paste real credentials only into the respective provider dashboards or your untracked local `.env.local`. Never commit secrets into Git or share them in chat.

---

## Verified Target Environment Reference

| Component | Verified Identifier | Notes |
| --- | --- | --- |
| **GitHub Repository** | `https://github.com/avtive1/AVTIVE.git` (`main`) | QA branch: `fix/avtive-production-qa-hardening` |
| **Vercel Project** | `aleenaknawab-9272s-projects/avtive` (`prj_A3jCgerS7AG0OftSGkhFlMmmvneX`) | Billing plan verified live: **Hobby** |
| **Current Vercel URL** | `https://avtive-chi.vercel.app` | Protected by Vercel Authentication (`all_except_custom_domains`) |
| **Recommended Public URL** | `https://app.avtive.app` | Custom domain bypasses `.vercel.app` Vercel Auth gate while keeping Preview URLs protected |
| **Supabase Project** | `Avtive` (`qjcrakuoeuwczqklinba`) | `https://qjcrakuoeuwczqklinba.supabase.co` |

---

## Recommended Controlled Cutover Order

Execute the steps in this order so public endpoints never return HTTP 503 during cutover:

1. **Apply the 3 pending Supabase migrations** (Section 1.1) — safe and additive; existing deployed code keeps working while new security functions and workspace tables are created.
2. **Add required server secrets in Vercel Dashboard** (`SUPABASE_SECRET_KEY`, `CRON_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY`) (Section 2.1).
3. **Configure Supabase Auth URLs, Email OTP template, and Google OAuth** (Sections 1.2–1.4 & Section 3).
4. **Verify Resend sender domain DNS** (Section 4).
5. **Review, merge `fix/avtive-production-qa-hardening` into `main`, and deploy to Vercel Production** (Section 2.3–2.4).
6. **Attach `app.avtive.app` custom domain and update `NEXT_PUBLIC_SITE_URL`** (Sections 2.2, 5, and redeploy).
7. **Configure optional external providers** (WhatsApp, LinkedIn/Meta/X OAuth, Otter.ai Enterprise) only as needed (Section 6).
8. **Run post-cutover verification checks** (Section 8).

---

## 1. Supabase CLI & Supabase Dashboard

### 1.1 Apply the 3 Pending Forward-Only SQL Migrations

Live read-only verification via `npx supabase migration list --linked` confirmed **7 migrations are applied remotely** on `qjcrakuoeuwczqklinba` and **3 local migrations are NOT yet applied remotely**:

1. `20261212074436_card_scan_matching_and_handle.sql` (card scan handle column + platform user matching RPC)
2. `20261212150000_individual_workspaces_and_otter.sql` (individual workspaces, workspace cards, invitations, Otter metadata)
3. `20261213071043_production_qa_security_hardening.sql` (new QA hardening: restricts `submit_public_lead` and `respond_to_connection` to `service_role`, adds `check_public_rate_limit`, fixes cross-tenant trigger scoping, prevents workspace admin-to-owner escalation, narrows `profile-media` bucket listing, enforces cross-table slug uniqueness & workspace card theme entitlement, adds 9 indexes)

- **Exact Location:** Local terminal linked to Supabase project `qjcrakuoeuwczqklinba` (or Supabase Dashboard → **Database → Migrations** after pushing via CLI; do not hand-edit tables in Dashboard Table Editor).
- **Setting / Command:**
  ```powershell
  # 1. Confirm you are linked ONLY to the official Avtive project (qjcrakuoeuwczqklinba)
  npx supabase migration list --remote

  # 2. Preview exact SQL operations without modifying the remote database
  npx supabase db push --remote --dry-run

  # 3. After reviewing dry-run output, apply the 3 pending migrations to production
  npx supabase db push --remote
  ```
- **Why Required:** Without these 3 migrations, Card Scanner platform matching (`match_scanned_card_profile`), Individual Workspaces (`/workspaces`), and all critical security hardening (`submit_public_lead` `service_role`-only lockdown, `check_public_rate_limit`, single-use `respond_to_connection`, cross-tenant trigger fixes, `profile-media` listing lock) are not live in production PostgreSQL.
- **How to Verify Success:**
  1. Run `npx supabase migration list --remote` — all 10 migrations (`202612090001` through `20261213071043`) must appear in both **Local** and **Remote** columns.
  2. In Supabase Dashboard → **SQL Editor**, verify RPC grants:
     ```sql
     select routine_name, grantee, privilege_type
     from information_schema.routine_privileges
     where routine_schema = 'public'
       and routine_name in ('submit_public_lead', 'check_public_rate_limit', 'respond_to_connection')
     order by routine_name, grantee;
     ```
     Expected: Only `service_role` (and table/function owner `postgres`) holds `EXECUTE`; neither `anon`, `authenticated`, nor `PUBLIC` appears.
- **Redeployment Required:** **Yes** — deploy the hardened `fix/avtive-production-qa-hardening` code immediately after applying migration `20261213071043` (and after setting `SUPABASE_SECRET_KEY` on Vercel), because revoking `anon`/`authenticated` from `submit_public_lead` and `respond_to_connection` requires the updated server API routes using `createAdminClient()`.

---

### 1.2 Configure Authentication Site URL & Redirect Allowlist

- **Exact Dashboard Location:** Supabase Dashboard → Project `Avtive` (`qjcrakuoeuwczqklinba`) → **Authentication → URL Configuration**.
- **Setting Names & Expected Values:**
  - **Site URL:** `https://app.avtive.app` (or `https://avtive-chi.vercel.app` temporarily before custom domain cutover)
  - **Redirect URLs** (add all applicable entries):
    - `https://app.avtive.app/auth/callback`
    - `https://app.avtive.app/update-password`
    - `https://avtive-chi.vercel.app/auth/callback`
    - `https://avtive-chi.vercel.app/update-password`
    - `http://localhost:3000/auth/callback` *(keep only if local dev shares this project; remove once a dedicated staging Supabase project is used)*
- **Why Required:** Supabase Auth rejects OAuth callbacks, email verification redirects, and password reset redirects (`/auth/callback?next=/update-password`) unless the target URL is explicitly allowlisted.
- **How to Verify Success:** Trigger **Forgot Password** from the deployed `/forgot-password` page with a test account and confirm the emailed reset link redirects through `/auth/callback?next=/update-password` to the New Password form without error.
- **Redeployment Required:** **No.**

---

### 1.3 Configure Auth Email Verification (6-Digit OTP) & Custom SMTP

- **Exact Dashboard Location:**
  - Supabase Dashboard → **Authentication → Email Templates → Confirm signup**
  - Supabase Dashboard → **Authentication → SMTP Settings** (or Project Settings → Authentication → SMTP)
- **Setting Names & Expected Values:**
  - **Confirm signup template:** Must include `{{ .Token }}` (the 6-digit OTP code expected by `/verify-email`).
  - **Custom SMTP (strongly recommended for production):** Configure Resend SMTP (`smtp.resend.com`, port `465` SSL/TLS, username `resend`, password `<RESEND_API_KEY>`, sender matching your verified Resend domain such as `no-reply@avtive.app`).
- **Why Required:** Supabase's default built-in mailer is strictly rate-limited (low hourly cap) and intended for development only; production signups and password resets will hit HTTP 429 quickly without custom SMTP.
- **How to Verify Success:** Register a fresh test address on `/register`, confirm a 6-digit OTP email arrives from your verified domain, and complete `/verify-email`.
- **Redeployment Required:** **No.**

---

### 1.4 Verify Google OAuth Provider & Manual Identity Linking

- **Exact Dashboard Location:**
  - Supabase Dashboard → **Authentication → Sign In / Providers → Google**
  - Supabase Dashboard → **Authentication → Settings → User Signups**
- **Setting Names & Expected Values:**
  - **Google Enabled:** `ON` (matches `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` currently set in Vercel Production).
  - **Client ID (for OAuth)** & **Client Secret (for OAuth):** Values from Google Cloud Console (Section 3).
  - **Allow manual linking:** `ON` (required for `supabase.auth.linkIdentity({ provider: "google" })` inside Dashboard → Linked Accounts).
- **Why Required:** `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` renders the "Continue with Google" button on `/login` and `/register`; if Google is disabled or missing credentials in Supabase Auth, clicking Google Sign-In will fail.
- **How to Verify Success:** Click **Continue with Google** on `/login` in an incognito window, complete Google consent, and verify redirect to `/auth/callback` → `/dashboard` (or `/onboarding/photo` for a brand-new user).
- **Redeployment Required:** **No** (unless toggling `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` in Vercel).

---

## 2. Vercel Dashboard

All Vercel environment settings below are under:
**Vercel Dashboard → Team `aleenaknawab-9272s-projects` → Project `avtive` → Settings → Environment Variables** (scope: **Production**).

### 2.1 Add Required Missing Server Secrets

| Env Variable | Type | Expected Value / Format | Why Required | Redeploy Required |
| --- | --- | --- | --- | --- |
| `SUPABASE_SECRET_KEY` | **Secret** (Server-only; NEVER `NEXT_PUBLIC_*`) | Secret key (`sb_secret_...`) from Supabase Dashboard → **Project Settings → API Keys → Secret keys** | **CRITICAL:** Required by hardened `POST /api/public/leads`, `POST /api/public/connections/respond`, `POST /api/cron/process-jobs`, Linked Accounts token vault, and Otter webhook. Without it these server routes safely fail closed with HTTP `503`. | **Yes** |
| `CRON_SECRET` | **Secret** (Server-only) | High-entropy random string, minimum 32 chars (generate with `openssl rand -hex 32`) | Authorizes Vercel Schedules (`Authorization: Bearer <CRON_SECRET>`) calling `/api/cron/process-jobs`. Without it the scheduler worker returns HTTP `503`. | **Yes** |
| `OAUTH_TOKEN_ENCRYPTION_KEY` | **Secret** (Server-only) | High-entropy random string, **minimum 32 characters** (recommended: 64 lowercase hex chars via `openssl rand -hex 32`). Server derives a 256-bit key via `SHA-256(utf8(key))` for AES-256-GCM (`v1:<12B-iv>:<16B-tag>:<ciphertext>`). | Required to encrypt/decrypt external OAuth access & refresh tokens stored in `public.linked_account_secrets`. Store a backup in your password manager — rotating it invalidates existing stored external OAuth tokens. | **Yes** |

- **How to Verify Success:**
  1. Confirm all 3 variables show under **Production** with sensitive/secret masking enabled.
  2. Redeploy Production.
  3. Test `/api/cron/process-jobs` without auth header: must return HTTP `401` (proving `CRON_SECRET` is loaded; previously `503`).
  4. Test `/api/cron/process-jobs` with `Authorization: Bearer <CRON_SECRET>`: must return HTTP `200` JSON `{ "ok": true, "summary": { ... } }` (proving both `CRON_SECRET` and `SUPABASE_SECRET_KEY` work).
  5. Submit a test lead on a public `/p/<slug>` card: must return HTTP `201` (proving `SUPABASE_SECRET_KEY` + `submit_public_lead` `service_role` grant work).

---

### 2.2 Attach Custom Public Domain (`app.avtive.app`) & Deployment Protection Strategy

Live Vercel audit confirmed:
- Current domain: `avtive-chi.vercel.app`
- `ssoProtection` (**Vercel Authentication**) is **Enabled** with scope **`all_except_custom_domains`**.
- **Consequence:** Public visitors scanning a QR code or opening `/p/[slug]` on `https://avtive-chi.vercel.app` are currently blocked by a Vercel login wall!

**Recommended Production Arrangement (Do NOT globally disable Preview Deployment Protection):**

- **Exact Dashboard Location:**
  1. Vercel Dashboard → Project `avtive` → **Settings → Domains** → **Add Domain**
  2. Vercel Dashboard → Project `avtive` → **Settings → Deployment Protection**
  3. Vercel Dashboard → Project `avtive` → **Settings → Environment Variables**
- **Settings & Expected Values:**
  1. **Add Domain:** `app.avtive.app` assigned to **Production** branch (`main`). Copy the DNS `CNAME` record Vercel displays and add it at your DNS provider (Section 5).
  2. **Deployment Protection → Vercel Authentication:** Keep **Enabled** with scope **Standard Protection / All Except Custom Domains** (`all_except_custom_domains`). This keeps preview deployments private while making `https://app.avtive.app` publicly accessible to visitors without a Vercel account.
  3. **Environment Variable `NEXT_PUBLIC_SITE_URL` (Production):** Update from `https://avtive-chi.vercel.app` to `https://app.avtive.app` once SSL is issued.
- **Why Required:** Public digital business cards (`/p/[slug]`), vCard downloads (`/api/public/vcard/[slug]`), Lead Capture (`/api/public/leads`), and connection invite responses (`/c/[token]`) must work for unauthenticated visitors on any phone or browser.
- **How to Verify Success:** Open `https://app.avtive.app/login` and `https://app.avtive.app/p/<your-public-slug>` in an **incognito browser** (logged out of Vercel) and confirm HTTP `200` with zero Vercel login redirect.
- **Redeployment Required:** **Yes** — after changing `NEXT_PUBLIC_SITE_URL` so server-rendered canonical URLs, QR codes, and OAuth callbacks use `https://app.avtive.app`.

---

### 2.3 Connect Vercel Git Integration to `avtive1/AVTIVE`

Live Vercel audit showed Git namespaces currently authorized only for `aleenanawab` and `Linqbyavtive`, not `avtive1`.

- **Exact Dashboard Location:** Vercel Dashboard → Project `avtive` → **Settings → Git** (and GitHub → **Settings → Applications → Vercel** for organization `avtive1`).
- **Expected Configuration:** Grant the Vercel GitHub App read/webhook access to `avtive1/AVTIVE` and link `avtive` Production branch to `main`.
- **Why Required:** Enables automatic Preview Deployments on Pull Requests and atomic Production deploys when `main` merges after GitHub Actions CI passes.
- **How to Verify Success:** Push a non-breaking PR branch and verify a Vercel Preview Deployment status check appears alongside the GitHub Actions `CI` check.
- **Redeployment Required:** **No** (applies to subsequent pushes).

---

### 2.4 Verify Vercel Schedules (Background Scheduler on Hobby Plan)

Live Vercel audit confirmed your team billing plan is **Hobby**:
- Legacy `crons` in `vercel.json` is capped at **once per day** on Hobby (unsuitable for 30-minute pending-connection reminders and timely lead follow-ups).
- This QA branch added [`vercel.json`](../../vercel.json) using **Vercel Schedules** (`schedules["process-scheduled-jobs"]`):
  - `schedule`: `"*/15 * * * *"` (every 15 minutes — supported on Hobby with up to 15-minute jitter)
  - `path`: `"/api/cron/process-jobs"`
  - `requestMethod`: `"POST"`
- **Exact Dashboard Location:** Vercel Dashboard → Project `avtive` → **Settings → Cron Jobs / Schedules** (after deploying the updated `vercel.json`).
- **Expected Configuration:** Verify `process-scheduled-jobs` (`*/15 * * * *` → `POST /api/cron/process-jobs`) is registered and executing with HTTP `200`.
- **Optional Upgrade for 1–5 Minute Precision:**
  - Upgrade Vercel to **Pro** and tighten `schedule` to `"*/5 * * * *"` or `"* * * * *"`, **OR**
  - Configure Supabase `pg_cron` + `pg_net` in the Supabase SQL Editor to `POST https://app.avtive.app/api/cron/process-jobs` every 5 minutes with header `Authorization: Bearer <CRON_SECRET>`.
- **How to Verify Success:** Check Vercel **Logs / Observability** filtered by `/api/cron/process-jobs` and confirm periodic HTTP `200` invocations.
- **Redeployment Required:** **Yes** (deploy commit containing `vercel.json` + `CRON_SECRET` + `SUPABASE_SECRET_KEY`).

---

## 3. Google Cloud Console (Google OAuth Sign-In & Account Linking)

- **Exact Dashboard Location:** Google Cloud Console → **APIs & Services → Credentials → OAuth 2.0 Client IDs → [Your Avtive Web Client]**, and **OAuth consent screen**.
- **Setting Names & Expected Values:**
  - **Authorized JavaScript origins:**
    - `https://app.avtive.app`
    - `https://avtive-chi.vercel.app`
    - `http://localhost:3000` *(dev only)*
  - **Authorized redirect URIs:**
    - `https://qjcrakuoeuwczqklinba.supabase.co/auth/v1/callback` *(CRITICAL — Supabase Auth receives the Google callback, NOT `/auth/callback` directly)*
  - **OAuth Consent Screen Publishing Status:** **In production** (if left in "Testing", only manually listed test emails can sign in with Google).
- **Why Required:** Google rejects OAuth sign-ins with `redirect_uri_mismatch` or `access_denied` if the Supabase callback URI or consent status is incomplete.
- **How to Verify Success:** Sign in via **Continue with Google** using a non-developer Google account on `https://app.avtive.app/login`.
- **Redeployment Required:** **No.**

---

## 4. Resend Dashboard (Transactional Follow-Up Emails)

Live Vercel audit confirmed `RESEND_API_KEY`, `EMAIL_FROM`, and `RESEND_FROM_EMAIL` are set in Production.

- **Exact Dashboard Location:** Resend Dashboard → **Domains** and **API Keys**.
- **Expected Configuration:**
  - Verify the sender domain used in `EMAIL_FROM` / `RESEND_FROM_EMAIL` (e.g., `avtive.app` or `mail.avtive.app`) displays status **Verified** (green checkmarks for **SPF**, **DKIM**, and **DMARC** DNS records).
  - Ensure `EMAIL_FROM` uses a clean address on that verified domain (e.g., `Avtive <hello@avtive.app>`), NOT `onboarding@resend.dev` (which only delivers to the Resend account owner's email).
  - Verify `RESEND_API_KEY` has **Sending access** scoped to the verified domain.
- **Why Required:** Unverified domains or sandbox `onboarding@resend.dev` senders fail when `/api/cron/process-jobs` attempts to send automated follow-up emails to real leads.
- **How to Verify Success:** Schedule a test follow-up email to an authorized test inbox you control, trigger `/api/cron/process-jobs`, and confirm `scheduled_jobs.status = 'sent'` and email delivery in Resend **Logs** with SPF/DKIM PASS.
- **Redeployment Required:** **Yes** only if `EMAIL_FROM`, `RESEND_FROM_EMAIL`, or `RESEND_API_KEY` is changed in Vercel.

---

## 5. Domain DNS Provider (`avtive.app`)

- **Exact Dashboard Location:** Your DNS provider for `avtive.app` (e.g., Cloudflare, Namecheap, Route53, GoDaddy) → **DNS Records**.
- **Expected Records:**
  1. **App Subdomain (`app.avtive.app`):**
     - **Type:** `CNAME`
     - **Host / Name:** `app`
     - **Value / Target:** Exact target shown by Vercel when adding `app.avtive.app` (typically `cname.vercel-dns.com.` or a project-specific `*.vercel-dns-017.com` target).
     - **Proxy (if Cloudflare):** Set to **DNS Only (Grey Cloud)** during initial SSL verification (or Full Strict once verified).
  2. **Resend Email Authentication Records:** Add the exact `TXT` (DKIM, SPF/DMARC) and `MX` records issued by Resend Dashboard → **Domains** (note: do NOT duplicate conflicting `CNAME`/`MX` records on the same subdomain).
- **Why Required:** Routes `https://app.avtive.app` to Vercel with automatic TLS certificates and enables high-deliverability transactional emails.
- **How to Verify Success:**
  - Vercel Dashboard → **Settings → Domains** shows **Valid Configuration** for `app.avtive.app`.
  - Resend Dashboard → **Domains** shows **Verified**.
- **Redeployment Required:** **No** (TLS provisions automatically; redeploy only after updating `NEXT_PUBLIC_SITE_URL` in Vercel).

---

## 6. Optional External Providers (Configure Only If Enabling These Features)

All credentials below are **server-only** (NEVER prefix with `NEXT_PUBLIC_`). All require **Vercel Production redeployment** after adding.

### 6.1 Meta WhatsApp Cloud API (Automated Follow-Up Messages)
- **Dashboard Location:** Meta for Developers → Your App → **WhatsApp → API Setup** (and Business Manager → System Users for permanent token).
- **Vercel Env Variables:**
  - `WHATSAPP_ACCESS_TOKEN` *(Secret — permanent System User token, not 24-hour temporary token)*
  - `WHATSAPP_PHONE_NUMBER_ID` *(Phone Number ID string)*
- **Why Required:** Without these, `follow_up_message` jobs on WhatsApp stay honestly marked `provider_unconfigured`.
- **Verification:** Trigger a test WhatsApp follow-up to an allowlisted test phone number and inspect `scheduled_jobs.status = 'sent'`.

### 6.2 LinkedIn OAuth (Dashboard → Linked Accounts)
- **Dashboard Location:** LinkedIn Developer Portal → Your App → **Auth** (enable **Sign In with LinkedIn using OpenID Connect** product).
- **Authorized Redirect URL:** `https://app.avtive.app/api/linked-accounts/linkedin/callback`
- **Vercel Env Variables:** `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` *(Secret)*, plus `OAUTH_TOKEN_ENCRYPTION_KEY` & `SUPABASE_SECRET_KEY`.
- **Verification:** Open `/dashboard/linked-accounts`, click **Connect LinkedIn**, complete OAuth, verify status badge changes to **Connected**.

### 6.3 Meta Facebook OAuth (Dashboard → Linked Accounts)
- **Dashboard Location:** Meta for Developers → Your App → **Facebook Login → Settings → Valid OAuth Redirect URIs**.
- **Authorized Redirect URL:** `https://app.avtive.app/api/linked-accounts/facebook/callback`
- **Vercel Env Variables:** `META_APP_ID`, `META_APP_SECRET` *(Secret)*, plus `OAUTH_TOKEN_ENCRYPTION_KEY` & `SUPABASE_SECRET_KEY`.
- **Important Note on Instagram:** Instagram linking is intentionally disabled in code (`Meta Instagram Business Login app approval` required) because Facebook `public_profile` OAuth does not authorize Instagram accounts. Do not attempt to reuse Facebook login for Instagram.

### 6.4 X (Twitter) OAuth 2.0 PKCE (Dashboard → Linked Accounts)
- **Dashboard Location:** X Developer Portal → Your App → **User authentication settings** (OAuth 2.0, Web App, Read permissions).
- **Callback URI:** `https://app.avtive.app/api/linked-accounts/x/callback`
- **Vercel Env Variables:** `X_CLIENT_ID`, `X_CLIENT_SECRET` *(Secret)*, plus `OAUTH_TOKEN_ENCRYPTION_KEY` & `SUPABASE_SECRET_KEY`.

### 6.5 Otter.ai Enterprise Public API & Webhook (Smart Notes Automatic Sync)
- **Note:** Manual Otter `.txt` transcript import already works out of the box with zero Otter credentials. Direct API/webhook sync requires an **Otter Enterprise** workspace and admin API key.
- **Webhook Endpoint URL (configure in Otter Enterprise Admin):** `https://app.avtive.app/api/webhooks/otter`
- **Vercel Env Variables:**
  - `OTTER_API_KEY` *(Secret)*
  - `OTTER_API_BASE_URL` *(default: `https://api.otter.ai/v1`)*
  - `OTTER_WEBHOOK_SECRET` *(Secret — used for HMAC-SHA256 verification)*
  - `OTTER_ALLOWED_USER_IDS` *(REQUIRED for security — comma-separated Supabase user UUIDs explicitly permitted to access the shared Otter Enterprise API workspace; prevents cross-tenant transcript disclosure)*
  - `OTTER_DEFAULT_USER_ID` *(optional fallback Supabase user UUID for webhook payloads that omit `user_id`)*

---

## 7. Local Workspace Housekeeping & Optional E2E Secrets

1. **Delete stray typo file `.envl.ocal`:** A local untracked file named `.envl.ocal` exists in `D:\Office\AVTIVE PROJECT` (ignored by `.gitignore` via `.env*`, never committed). Inspect and delete it locally once you verify all needed dev values are in `.env.local`.
2. **Optional Authenticated E2E Smoke Testing:** To execute the authenticated workspace Playwright test (`tests/e2e/smoke.spec.ts`), create a dedicated **non-production** test account (never a real customer account) and run locally or in a staging CI job with:
   ```powershell
   $env:E2E_TEST_EMAIL="your-staging-test@example.com"
   $env:E2E_TEST_PASSWORD="<staging-test-password>"
   npm run test:e2e
   ```

---

## 8. Post-Cutover Verification Checklist

After applying the 3 migrations, setting the Vercel secrets, deploying to Production, and attaching `app.avtive.app`, verify each item:

- [ ] `https://app.avtive.app/` loads publicly in incognito (HTTP `200`, no Vercel login wall).
- [ ] `https://app.avtive.app/login` with **Keep me logged in** unchecked signs in and issues session-only auth cookies (no `Max-Age`/`Expires`); checking it issues persistent cookies.
- [ ] `https://app.avtive.app/forgot-password` sends a recovery email and `/auth/callback?next=/update-password` opens the password update form.
- [ ] `https://app.avtive.app/p/<public-slug>` loads publicly, downloads `.vcf`, and submits Lead Capture (`POST /api/public/leads` → HTTP `201`).
- [ ] Direct anonymous call to `POST https://qjcrakuoeuwczqklinba.supabase.co/rest/v1/rpc/submit_public_lead` with the publishable key returns HTTP `401`/`403` permission denied.
- [ ] `/c/<response-token>` accepts/rejects once (`200`), and a second attempt returns `409` (`already_responded`).
- [ ] `POST https://app.avtive.app/api/cron/process-jobs` returns `401` without header and `200` with `Authorization: Bearer <CRON_SECRET>`.
- [ ] Vercel Schedules tab shows `process-scheduled-jobs` (`*/15 * * * *`) succeeding with `200`.
- [ ] Card Scanner, Smart Notes, AI Assistant, Auto-Reminder, and Workspaces (`/workspaces`) operate without PGRST205/404 schema errors.
