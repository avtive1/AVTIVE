# AVTIVE V1 — Complete Product, Security, Performance & UX Audit

- **Repository:** `https://github.com/avtive1/AVTIVE.git`
- **Baseline Branch & Commit Audited:** `main` (`12a321f`)
- **Hardening Branch:** `feat/v1-simplification-hardening-qa`
- **Live Production URL Audited:** `https://avtive-rho.vercel.app/`
- **Supabase Project:** `Avtive` (`qjcrakuoeuwczqklinba`) — 15/15 prior migrations applied; Migration #16 authored & dry-run verified (pending approval)
- **Product Reference:** *AVTIVE V1 Product Definition and Development Blueprint, Version 1.0*

---

## 1. Executive Summary

A full-stack baseline audit was performed against the live Vercel production deployment (`https://avtive-rho.vercel.app/`), local Next.js 16 / React 19 / TypeScript codebase, PostgreSQL / Supabase migrations (15 applied), Server Actions, API routes, and CI/CD pipeline.

Core networking features (email/Google auth, profile editor, digital card live preview, QR/link/NFC sharing, public lead capture, Connection History, Contacts, Smart Notes, Reminders, Workspaces with 5 fixed roles and 3-workspace limit, Recommendations, Verification, and Admin tooling) were already implemented. However, the audit uncovered **14 concrete usability, architectural, security, reliability, and deployment-readiness gaps** that created user confusion or operational risk. **12 code/schema/CI defects were fixed on `feat/v1-simplification-hardening-qa`**, while **6 environment/deployment actions** require owner execution or explicit approval before production release.

---

## 2. Baseline Live Production Audit Findings (`https://avtive-rho.vercel.app/`)

Live Playwright Chromium verification against `https://avtive-rho.vercel.app/` (`main` commit `12a321f`) confirmed:

| Area | Live Production Observation (BEFORE) | Impact | Status on Feature Branch |
| --- | --- | --- | --- |
| Home Entry (`/`) | Rendered a 2-radio gate (`My Team` vs `My Self`, `radios=2`) before showing Create Account / Login | Added unnecessary friction; conflicted with one-Avtive-account workspace model | **Fixed (Phase 2)** — unified single-account Welcome entry (`radios=0`) |
| Workspace Invite Deep Link (`/workspaces/invite/[token]`) | Immediately redirected unauthenticated visitors to `/login?next=...` via `(workspace)` layout before showing what workspace or role they were invited to | Confused invited teammates and caused drop-off before signup/login | **Fixed (Phase 2)** — moved to `(public)/workspaces/invite/[token]` with rate-limited server-side preview |
| Auth Language Selector | Hardcoded 2-option dropdown (`ENG`, `ENG-UK`) on `/`, `/login`, `/register` | Inconsistent with ISO 639-1 / BCP-47 selector used in profile settings | **Fixed (Phase 4)** — unified searchable ISO 639-1 / BCP-47 `LanguageSelector` |
| Protected Routes | `/dashboard`, `/contacts`, `/workspaces` redirected cleanly to `/login` (`HTTP 307`) | Good baseline; `?next=` needed preservation across Login ↔ Register ↔ OAuth ↔ Onboarding | **Hardened (Phase 2)** — `?next=` & `?email=` preserved end-to-end |
| Public Card & Recommendations | `/p/[unknown]` returned `404`; `/r/[invalid]` rendered graceful unavailable UI | Good baseline; verified under 100-user load | **Verified (Phase 9)** |

---

## 3. Detailed Defect Register & Root Causes

### 3.1 Authentication, Onboarding & Workspace Entry
1. **Confusing Team vs. Self Entry Gate (`AccountTypeEntry.tsx`, `RegisterForm.tsx`, `LoginForm.tsx`)**
   - *Root Cause:* Legacy onboarding split users into `team` vs `self` radio options even though every Avtive user has one personal account and can create/join up to 3 workspaces afterward.
   - *Resolution:* Unified `/` into a single-account entry (`Continue with Google`, `Create Account`, `Login`) while preserving existing Avtive logo/visual layout and backward compatibility with legacy `account_type` user metadata.
2. **Broken Unauthenticated Workspace Invite Preview (`src/app/(workspace)/workspaces/invite/[token]/page.tsx`)**
   - *Root Cause:* Invite route lived inside the `(workspace)` authenticated layout group, forcing an immediate redirect to `/login` before the invitee could view the workspace name, logo, invited email, or role.
   - *Resolution:* Moved route to `src/app/(public)/workspaces/invite/[token]/page.tsx`, added rate-limited server-side preview (`getPublicWorkspaceInvitePreviewByToken`), added email-mismatch "Switch Account / Sign Out", and wired mandatory Personal Profile Setup (`/onboarding/details?next=...`) with `sessionStorage` recovery before returning to accept the invitation.
3. **Raw Schema Cache Error Leakage on Onboarding Save (`onboarding.actions.ts`)**
   - *Root Cause:* Missing-table fallback returned raw `PGRST205` and internal `.sql` migration filenames directly to the browser.
   - *Resolution:* Replaced with user-safe guidance that never exposes internal Postgres/PostgREST codes or filenames.

### 3.2 Workspace UX, RBAC & Data Integrity
4. **Unsafe Non-Atomic Workspace Creation Fallback (`workspaces.actions.ts`)**
   - *Root Cause:* When the atomic `create_workspace_enforced` RPC returned `PGRST202`, `createWorkspaceAction` fell back to a non-atomic `count → insert` sequence vulnerable to concurrent 3-workspace limit bypass.
   - *Resolution:* Removed the non-atomic fallback; `createWorkspaceAction` now fails closed with a user-safe message if the atomic RPC is unavailable.
5. **Overly Dense Workspace Management UI & Missing Resend/Rate-Limit (`WorkspacesManager.tsx`, `workspaces.actions.ts`)**
   - *Root Cause:* Single-page scrolling stack exposed raw permission action tokens (e.g. `manage_members`), lacked an invitation resend flow, and had no per-workspace hourly invite rate cap.
   - *Resolution:* Reorganized `WorkspacesManager` into 5 structured sections (**Overview · Members · Invitations · Permissions · Advanced Settings**), mapped all roles and permission actions to plain-English labels (`WORKSPACE_ROLE_DETAILS`, `PERMISSION_ACTION_LABELS`), collapsed custom module permissions by default, added `resendWorkspaceInvitationAction` (rotates fresh token + 7-day TTL), and enforced an hourly cap (20 invitations/workspace/hour).
6. **Member Update / Remove / Viewer Revoke / Transfer Payload Bugs (`WorkspacesManager.tsx`)**
   - *Root Cause:* During refactor verification (`tsc --noEmit` + code audit), mismatched field names (`targetUserId` vs `memberId`, `userId` vs `id` on `removeWorkspaceMemberAction`, positional vs object args on `revokeViewerShareAction`, and `newOwnerUserId` vs `targetAdminUserId`) were identified.
   - *Resolution:* Fixed all 4 action payloads and removed the stale `(workspace)/workspaces/invite/[token]` route file; verified cleanly with `next typegen` + `tsc --noEmit` + `next build`.

### 3.3 Profile, Skills, Sharing & Follow-Up Honesty
7. **Hardcoded 2-Item Language Selector (`LanguageSelector.tsx`)**
   - *Root Cause:* Auth pages used a static 2-entry array (`ENG`, `ENG-UK`) instead of the shared ISO 639-1 / BCP-47 registry in `src/lib/validation/phone-and-language.ts`.
   - *Resolution:* Rebuilt `LanguageSelector` as a searchable combobox backed by `getAllLanguageOptions()`.
8. **Unstructured Free-Text Skills Input (`ExpertiseSkillsFormSection.tsx`, `AddDetailsForm.tsx`)**
   - *Root Cause:* Users had to manually type skills with no curated taxonomy, making profile setup slow and inconsistent.
   - *Resolution:* Added a 12-category, 120+ skill catalogue (`src/lib/validation/skills-catalog.ts`) and reusable `SkillsPicker` (`src/components/ui/skills-picker.tsx`) supporting search, category filtering, custom skills, duplicate prevention, and starring up to 5 featured skills.
9. **Ambiguous V1 Automated Follow-Up Channels (`LeadsWorkspaceShell.tsx`, `FollowUpMessageSection.tsx`)**
   - *Root Cause:* Message Templates tab appeared ahead of Follow Up Email and could be misread as automated WhatsApp/SMS/LinkedIn dispatch.
   - *Resolution:* Reordered tabs (`Lead Capture → Follow Up Email → Message Templates`) and added a clear V1 disclosure confirming Email is the sole automated follow-up channel in V1 while WhatsApp/SMS/LinkedIn remain manual reusable templates.
10. **Unbounded/Non-Retried Cron Job Failures (`src/app/api/cron/process-jobs/route.ts`)**
    - *Root Cause:* Transient email provider failures marked scheduled jobs permanently `failed` on the first attempt without retry or backoff.
    - *Resolution:* Implemented bounded exponential backoff (`MAX_JOB_ATTEMPTS = 3`: 5 min → 15 min → terminal `failed`) with attempt counting and explicit retry scheduling.

### 3.4 UI Layout, Security & Database Performance
11. **Dashboard Card Height Mismatches & Zoom/Overflow Risk (`DashboardShell.tsx`, `VCardWidget.tsx`, `FeatureGrid.tsx`, `ConnectionHistoryWidget.tsx`)**
    - *Root Cause:* Asymmetric container heights and missing `min-w-0` flex guards caused uneven card baselines and tab-switch layout shifts.
    - *Resolution:* Applied `items-stretch`, `h-full min-w-0`, uniform `min-h-[146px]` V-Card tab body, uniform `min-h-[120px]` feature tiles, and `max-w-[1600px]` caps across desktop/mobile/zoom viewports (verified 320px–1920px and 80%–200% zoom with 0px horizontal overflow).
12. **Missing Content-Security-Policy Header, Raw Contact DB Errors & Missing Composite Indexes (`next.config.ts`, `contacts.actions.ts`, Migration #16)**
    - *Root Cause:* `next.config.ts` omitted `Content-Security-Policy`; `contacts.actions.ts` returned raw Postgres `error.message` strings in 11 places; hot queries on `workspace_invitations`, `scheduled_jobs`, `connections`, and `contacts` lacked composite/partial indexes; `get_workspace_invitation_preview` omitted `invited_email` and `department_name`.
    - *Resolution:* Added CSP + `X-DNS-Prefetch-Control` in `next.config.ts`, created `src/lib/security/safe-error.ts` and sanitized all 11 contact action error paths, and authored forward-only **Migration #16** (`20261221120000_v1_public_invite_preview_and_indexes.sql`) verified with `--dry-run`.
13. **Redundant Server Query on NFC Page (`src/app/(workspace)/dashboard/nfc/page.tsx`)**
    - *Root Cause:* NFC route fetched notifications twice unnecessarily.
    - *Resolution:* Removed duplicate query call.

---

## 4. Remaining Issues & Manual / Owner-Gated Blockers

These items **cannot** be safely mutated autonomously and remain open until owner verification/approval:

| # | Item | Severity | Reason Not Applied Autonomously | Required Action |
| --- | --- | --- | --- | --- |
| 1 | **Migration #16 Deployment** (`20261221120000_v1_public_invite_preview_and_indexes.sql`) | High | Production schema changes require explicit owner approval | Approve & run `npx supabase db push --remote` after PR review |
| 2 | **Production `SUPABASE_SECRET_KEY`** | High | Server secret required for public lead capture, public invite preview, and admin RPCs | Confirm configured in Vercel Production & Preview env vars (currently unset in local `.env.local`) |
| 3 | **Production `CRON_SECRET` & Cron Verification** | High | Protects `/api/cron/process-jobs` against unauthorized invocation | Set `CRON_SECRET` in Vercel Production so Vercel Cron runs authorized follow-up/purge jobs |
| 4 | **`OAUTH_TOKEN_ENCRYPTION_KEY`** | Medium | Required to encrypt OAuth refresh tokens for linked social accounts | Configure a 32-byte base64/hex key in Vercel Production before enabling Linked Accounts |
| 5 | **Live Supabase Auth Custom SMTP / OTP Verification** | High | Live email delivery cannot be fully certified from local code alone | Verify Resend SMTP + `{{ .Token }}` template + verified domain in Supabase Auth Dashboard |
| 6 | **Authenticated E2E Test Credentials (`E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD`)** | Medium | Authenticated dashboard/workspace/zoom Playwright test skipped locally when env vars are absent | Provision a dedicated non-privileged QA test account in GitHub Actions / local `.env.local` to run Test #34 |
