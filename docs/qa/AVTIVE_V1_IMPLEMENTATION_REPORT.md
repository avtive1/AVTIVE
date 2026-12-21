# AVTIVE V1 — Implementation Report

- **Branch:** `feat/v1-simplification-hardening-qa` (branched from `main` at `12a321f`)
- **Total Scope:** 40+ files refined across 8 implementation phases + Phase 9 regression tests and QA documentation
- **Design Identity Preserved:** `#335CFF` brand primary, Inter typography, Avtive logo and split branding layouts, light theme, all 4 workspace types (`personal`, `business`, `team`, `freelance`), all 5 fixed roles (`owner`, `admin`, `manager`, `member`, `viewer`), Connection History, and existing user data preserved without destructive changes.

---

## 1. Commit History by Phase

| Phase | Commit | Summary |
| --- | --- | --- |
| Phase 2 | `bd9e3bf` | Unify one Avtive account entry and public workspace invite deep-link flow |
| Phase 3 | `96154fd` | Simplify workspaces into 5 sections, add invite resend/rate-limit, fail-closed atomic RPC |
| Phase 4 | `012ceea` | Unify ISO language selector and add searchable 12-category skills catalogue |
| Phase 5 | `35df2b4` | Add bounded cron retry backoff and align V1 email-only automated follow-ups |
| Phase 6 | `b5e60a8` | Align dashboard card heights, feature tiles, and responsive zoom layouts |
| Phase 7 | `854d4d1` | Add CSP security headers, user-safe DB error sanitization, and Migration #16 indexes |
| Phase 8 | `1ed94f0` | Expand GitHub Actions pipeline and add 100-user load test harness |
| Phase 9 | *(head commit)* | Fix `WorkspacesManager` purity/action payload bugs, remove stale invite route, add regression/zoom tests & 4 QA docs |

---

## 2. Detailed Changes by Engineering Area

### 2.1 Authentication & One-Account Entry (`Phase 2`)
- **`src/features/auth/components/AccountTypeEntry.tsx`**: Replaced the 2-radio `My Team` / `My Self` gate with a clean single-account Welcome screen offering `Continue with Google`, `Create Account`, and `Login`, plus explicit workspace-invitation continuity copy.
- **`src/features/auth/components/RegisterForm.tsx` & `LoginForm.tsx`**: Removed user-facing `accountType` selector while keeping backward-compatible account metadata handling; added `?email=` pre-fill and contextual workspace-invitation banner when entering from an invitation link; preserved `?next=` across Login ↔ Register ↔ Google OAuth.
- **`src/app/(auth)/login/page.tsx` & `src/app/(auth)/auth/callback/route.ts`**: Threaded `?email=` and preserved `?next=` across OAuth callbacks and error redirects.
- **`src/app/(workspace)/onboarding/details/page.tsx` & `src/features/onboarding/components/AddDetailsForm.tsx`**: Threaded safe relative `nextPath` so invitees completing required Personal Profile Setup automatically return to `/workspaces/invite/[token]`, with `sessionStorage` (`avtive_pending_invite_next`) recovery across refreshes.
- **`src/features/onboarding/onboarding.actions.ts`**: Sanitized missing-table errors so `PGRST205` and internal migration filenames are never returned to clients.

### 2.2 Public Workspace Invite Deep-Link & Workspace Simplification (`Phases 2 & 3`)
- **Moved Route:** Deleted `src/app/(workspace)/workspaces/invite/[token]/page.tsx` and created `src/app/(public)/workspaces/invite/[token]/page.tsx`.
- **`src/features/workspaces/workspaces.queries.ts` & `workspaces.types.ts`**: Added server-only, IP-rate-limited `getPublicWorkspaceInvitePreviewByToken()` returning workspace name, logo, workspace type, role, optional department, and invited email without leaking sensitive workspace records.
- **`src/features/workspaces/components/WorkspaceInviteAcceptCard.tsx`**:
  - Unauthenticated state: shows workspace branding, role + plain-English description, invited email, and Google/Login/Register buttons preserving `?next=` and `?email=`.
  - Authenticated wrong-email state: provides a one-click **Switch Account / Sign Out** recovery path returning cleanly to the invite URL.
  - Incomplete profile state: prompts mandatory Personal Profile Setup (`/onboarding/details?next=...`) before accepting.
  - Ready state: one-click Accept or Decline with instant workspace context switch.
- **`src/features/workspaces/permissions.ts`**: Added `PERMISSION_ACTION_LABELS` and `WORKSPACE_ROLE_DETAILS` so zero raw technical permission keys appear in the UI.
- **`src/features/workspaces/workspaces.actions.ts`**:
  - Removed unsafe non-atomic count-then-insert fallback in `createWorkspaceAction` (now fails closed if atomic RPC `create_workspace_enforced` is missing).
  - Enforced server-side hourly rate cap (max 20 invitations/workspace/hour) in `inviteWorkspaceMemberAction`.
  - Added `resendWorkspaceInvitationAction()` rotating a fresh 24-byte random token, resetting 7-day expiry, re-emailing via Resend, and returning a copyable manual link fallback.
- **`src/features/workspaces/components/WorkspacesManager.tsx`**:
  - Refactored into 5 focused tabs: **Overview**, **Members**, **Invitations**, **Permissions**, and **Advanced Settings**.
  - Streamlined Create Workspace modal (auto-generated slug) and Invite Member modal (role cards, conditional Department input for Manager/Member only, collapsed-by-default `"Customize Permissions"` checklist).
  - Fixed React 19 `react-hooks/purity` (`renderedAtMs` initialized in `useState`) and corrected action payloads for member update (`memberId`), member removal (`memberId`), viewer share revocation (object input), and ownership transfer (`targetAdminUserId`).

### 2.3 Language Selector, 12-Category Skills Catalogue & Sharing (`Phase 4`)
- **`src/features/auth/components/LanguageSelector.tsx`**: Replaced hardcoded 2-item list with searchable combobox powered by the unified ISO 639-1 / BCP-47 registry (`getAllLanguageOptions()`).
- **`src/lib/validation/skills-catalog.ts` & `src/components/ui/skills-picker.tsx`**: Added 12 standardized categories (*Technology, Software Development, Design, Business, Sales, Marketing, Communication, Management, Finance, Education, Healthcare, Operations*; 120+ skills) with search, category filter, one-click add, custom skill support, duplicate prevention, and starring up to 5 featured skills.
- **`src/features/profile/components/ExpertiseSkillsFormSection.tsx` & `AddDetailsForm.tsx`**: Integrated `SkillsPicker` consistently across both onboarding and profile editing.
- **`src/app/(workspace)/dashboard/nfc/page.tsx`**: Removed redundant `getUserNotifications()` database query; verified NFC sticker URL writing and QR/link fallback UX.

### 2.4 Email-Only V1 Follow-Ups & Bounded Cron Retries (`Phase 5`)
- **`src/app/api/cron/process-jobs/route.ts`**: Added bounded exponential-backoff retry (`MAX_JOB_ATTEMPTS = 3`: attempt 1 fails → retry in 5 min; attempt 2 fails → retry in 15 min; attempt 3 fails → terminal `failed`) covering transient provider errors and unexpected runtime exceptions.
- **`src/features/leads/components/LeadsWorkspaceShell.tsx` & `FollowUpMessageSection.tsx`**: Reordered tabs to prioritize `Lead Capture` → `Follow Up Email` → `Message Templates` and added an explicit V1 notice clarifying Email is the sole automated follow-up channel in V1 (WhatsApp/SMS/LinkedIn remain manual copy templates).

### 2.5 Responsive Dashboard Alignment & Browser Zoom Hardening (`Phase 6`)
- **`DashboardShell.tsx`, `MyCardsWidget.tsx`, `VCardWidget.tsx`, `FeatureGrid.tsx`, `ConnectionHistoryWidget.tsx`, `DashboardSidebar.tsx`, `DashboardHeader.tsx`, `DashboardToolShell.tsx`**:
  - Enforced `max-w-[1600px]` fluid caps, `items-stretch`, `h-full min-w-0` flex/grid guards, uniform `min-h-[146px]` V-Card tab body, uniform `min-h-[120px]` feature tiles, and `min-w-0 truncate whitespace-nowrap` connection history tab buttons.

### 2.6 Security Headers, Error Sanitization & Additive Migration #16 (`Phase 7`)
- **`next.config.ts`**: Added comprehensive `Content-Security-Policy` (conditionally including `upgrade-insecure-requests` only when `NEXT_PUBLIC_SITE_URL` uses `https://`, keeping local HTTP E2E tests functional) plus `X-DNS-Prefetch-Control: on`.
- **`src/lib/security/safe-error.ts` & `src/features/contacts/contacts.actions.ts`**: Created centralized `formatUserSafeDbError()` utility mapping Postgres error codes (`23505`, `22P02`, `42501`, `PGRST205`, etc.) to plain-English messages; sanitized all 11 raw `error.message` returns in `contacts.actions.ts`.
- **`supabase/migrations/20261221120000_v1_public_invite_preview_and_indexes.sql` (Migration #16)**:
  - Additive, forward-only migration adding 6 composite/partial performance indexes on `workspace_invitations`, `scheduled_jobs`, `connections`, and `contacts`.
  - Updates `get_workspace_invitation_preview(p_token_hash)` (`security definer`, `set search_path = ''`, revoked from `public`/`anon`) to include `invited_email` and `department_name` for verified preview parity.

### 2.7 Expanded CI/CD & 100-User Load Test Harness (`Phase 8`)
- **`.github/workflows/ci.yml`**: Expanded into a 12-stage quality gate covering deterministic lockfile install, ESLint, TypeScript, migration static checks, RBAC/security integration tests, full Vitest run, Next.js production build, Chromium E2E + 11-viewport responsive + 8-level browser zoom tests, and failure trace artifact upload.
- **`scripts/load-test.mjs`**: Added reusable concurrent HTTP load-test runner supporting configurable virtual user concurrency, rounds, per-scenario p50/p95/p99 latency breakdown, RPS, and status-code validation.
