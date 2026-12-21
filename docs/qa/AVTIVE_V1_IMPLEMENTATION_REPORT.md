# AVTIVE V1 — Implementation Report

- **Branch:** `fix/v1-final-figma-onboarding-workspace-beta` (branched from `main` at `1ca3239`)
- **Total Scope:** 56 files (49 modified + 7 created, including additive forward-only **Migration #17** and new regression tests)
- **Design Identity Preserved:** `#335CFF` brand primary, Inter typography, original Avtive hand artwork (`lefthand.png` & `righthand.png`), Avtive logo, light theme, 4 workspace types (`personal`, `business`, `team`, `freelance`), 5 fixed roles (`owner`, `admin`, `manager`, `member`, `viewer`), Connection History, and all existing user data preserved with zero destructive schema operations.

---

## 1. Summary of Completed Workstreams

| # | Workstream | Key Outcome |
| --- | --- | --- |
| 1 | **Welcome Back & Brand Artwork Alignment** | Restored original Avtive hand artwork (`lefthand.png` & `righthand.png`) flanking `AvtiveLogo` on desktop & compact mobile banner; removed redundant `< Back` link on `/`; retained one-account entry (`radios=0`). |
| 2 | **Connected 4-Step Onboarding & Timer-Free OCR** | Connected Step 1 (Get Started) → Step 2 (`/onboarding/style`) → Step 3 (`/onboarding/details`) → Step 4 (`/onboarding/card`) → Dashboard; removed 350ms OCR auto-navigation; added explicit OCR lifecycle stages, missing-field badges, manual Continue CTA, and RLS-backed persistent DB drafts (`/api/onboarding/draft`). |
| 3 | **Strict Persisted Profile Completion & Verification Separation** | Eliminated false `100%` completion from auth-email fallback and unsaved keystrokes; separated Personal vs. Team card completion; decoupled `activeCardReady` from `onboardingCompleted`; rendered `<BadgeCheck> Verified` strictly on approved verification + `"Verify Identity"` CTA at 100% unverified. |
| 4 | **Personal Workspace Bootstrap & Cross-Workspace Isolation (CRITICAL)** | Authored advisory-locked `ensure_personal_workspace` RPC, transactional invitee bootstrap in `respond_to_workspace_invitation`, idempotent existing-user backfill, `sharing_configs.workspace_id` + RLS, tightened RLS/scoping across Leads, Reminders, AI Action Items, Recommendations, Recordings, Contact Tags, and Otter webhooks. |
| 5 | **V1 Free-Beta Card Theme Unlock** | Unlocked all 4 approved V1 card themes across UI, Server Actions, AI Assistant copy, and PostgreSQL triggers while retaining strict allowlist validation (`22023`). |
| 6 | **Figma Dashboard Pixel Geometry Alignment** | Aligned desktop (`xl:`) Dashboard dimensions to exact Avtive Figma `Sign_in Dashboard (936:32785)` measurements (`272px` sidebar, `88px` header, `352×380` My Cards & V-Card, `229×158` 2×3 feature tiles, `351×746` Connection History) while keeping `320px–1920px` and `80%–200%` zoom overflow-free. |
| 7 | **Regression Tests, Real Zoom Verification & CI** | Added `tests/unit/v1-final-corrections.test.ts`, expanded E2E to 12 viewports (`320px–1920px`) + 8 verified browser zoom levels (`80%–200%`) asserting exact `window.innerWidth` & `devicePixelRatio`, marked credential-gated Test #35 explicitly `BLOCKED`, and updated `.github/workflows/ci.yml`. |

---

## 2. Detailed File-by-File Changes

### 2.1 Welcome Back & Auth Layout
- **`src/features/auth/components/AuthSplitLayout.tsx`**: Added `showBackButton` (default `true`) and `showHandArtwork` (default `false`) props; renders original `public/images/brand/lefthand.png` and `public/images/brand/righthand.png` flanking the centered Avtive logo card on desktop and a crisp compact hand-composition banner on mobile/narrow viewports.
- **`src/features/auth/components/AccountTypeEntry.tsx`**: Enabled `showHandArtwork`, disabled redundant `< Back` (`showBackButton={false}`), updated eyebrow to `Welcome Back · One Avtive Account`, and preserved Google OAuth, Create Account, Login, invitation continuity copy, and ISO `LanguageSelector`.

### 2.2 Connected 4-Step Onboarding, Timer-Free OCR & Persistent DB Drafts
- **`src/app/(workspace)/onboarding/style/page.tsx`** *(NEW)* & **`src/features/onboarding/components/PickStyleStep.tsx`** *(NEW)*: Implements Step 2 (`currentStep={2}`) matching Figma `936:33774` with a 2×2 card theme selector (all 4 Free-Beta themes unlocked), live `CardLivePreview`, and `?source=` / `?next=` preservation.
- **`src/app/(workspace)/onboarding/card/page.tsx`** *(NEW)* & **`src/features/onboarding/components/DigitalCardStep.tsx`** *(NEW)*: Implements Step 4 (`currentStep={4}`) matching Figma `1301:22046` & `1301:23555` with live `CardLivePreview`, instant Free-Beta theme switcher, Edit Details link, Preview Public View (`/p/[slug]`), Copy Public Card Link, honest persisted completion bar, and `completeOnboardingCard()` action.
- **`src/app/api/onboarding/draft/route.ts`** *(NEW)*: Authenticated `GET`, `PATCH`, and `DELETE` endpoints persisting reviewed/extracted onboarding drafts in `public.onboarding_resume_drafts` (7-day TTL, RLS-scoped to `auth.uid()`, graceful pre-Migration #17 fallback).
- **`src/app/api/onboarding/resume/route.ts`**: Computes explicit `missingFields` array (`fullName`, `email`, `phone`, `jobTitle`, `companyName`, `bio`, `skills`, `website`, etc.) and writes extracted draft to `public.onboarding_resume_drafts` on parse completion.
- **`src/features/onboarding/components/ResumeUploadModal.tsx`**: Removed `350ms` `setTimeout` auto-navigation completely; implemented explicit lifecycle states (`idle` → `file_selected` → `uploading` → `reading` → `extracting` → `completed` / `missing_info` / `error`), visible extracted vs. missing field chips, warnings, private storage confirmation, cancel, retryable-only Retry button, and explicit **"Continue to Pick Your Style"** button.
- **`src/features/onboarding/components/GetStartedView.tsx`** & **`LinkedInImportModal.tsx`**: Connected Upload CV, LinkedIn URL, and Enter Manually to `/onboarding/style?source=...` preserving `?next=`.
- **`src/app/(workspace)/onboarding/details/page.tsx`** & **`src/features/onboarding/components/AddDetailsForm.tsx`**: Upgraded to Step 3 (`currentStep={3}`); hydrates from server DB draft or user-scoped `sessionStorage`, debounces edits to `PATCH /api/onboarding/draft`, highlights `Extracted` vs. `Manual input needed` fields, provides full manual entry, cleanly discards DB + `sessionStorage` + React state, and advances to `/onboarding/card`.
- **`src/features/onboarding/resume-draft.ts`**: Namespaced `sessionStorage` per user (`avtive_onboarding_resume_draft_v2:<userId>`), cleared legacy v1 key and stale caches on corrupt JSON, and exported `clearAllOnboardingResumeDrafts()` wired into `DashboardSidebar.tsx` sign-out alongside `avtive_pending_invite_next`.
- **`src/features/onboarding/onboarding.types.ts`**, **`onboarding.queries.ts`**, **`onboarding.actions.ts`**: Added `"FORBIDDEN"`, `missingFields`, `selectedTheme`, `edited`, `source`, `serverDraft` loading, `saveOnboardingStyle()`, and `completeOnboardingCard()`; wired `ensure_personal_workspace` RPC on onboarding saves & completion.

### 2.3 Honest Profile Completion & Verification Separation
- **`src/features/dashboard/dashboard.utils.ts`**: Enforced strict persisted checklist (`0%` empty; `<100%` whenever any required field is absent).
- **`src/features/profile/profile.types.ts`** & **`profile.queries.ts`**: Removed `auth.user.email` fallback from completion calculation, exposed `personalProfileCompletionPercent`, `personalUserName`, `personalAvatarUrl`, and `activeCardReady` separately from `onboardingCompleted`, and isolated Team workspace cards (`isVerified = false`, default Team theme without leaking personal profile data).
- **`src/features/dashboard/dashboard.types.ts`**, **`dashboard.queries.ts`**, **`DashboardHeader.tsx`**: Displays `"Profile Completed"` (Personal) vs. `"Card Completed"` (Team), renders `<BadgeCheck> Verified` pill exclusively when identity verification is approved, and displays a `"Verify Identity"` link when Personal completion reaches `100%` unverified.
- **`src/features/profile/components/ProfileSettingsEditor.tsx`**: Computes header completion solely from persisted saved snapshots (`savedUserInfo`, `savedContact`, `savedSocialLinks`, `savedExpertise`) rather than unsaved keystrokes.
- **`src/features/verification/components/VerificationWorkspace.tsx`**: Uses `personalProfileCompletionPercent` so switching to a Team workspace never alters personal identity verification eligibility.

### 2.4 Personal Workspace Bootstrap, Scoping Fixes & Migration #17
- **`supabase/migrations/20261221160000_v1_final_personal_bootstrap_scoping_free_beta.sql`** *(NEW — Migration #17, Additive & Forward-Only)*:
  - Exempts `is_personal = true` in `enforce_workspace_limit()` while keeping the atomic 3-workspace limit for non-personal workspaces.
  - Creates advisory-locked `public._bootstrap_personal_workspace_for_user(p_user_id, p_default_name)` and authenticated RPC `public.ensure_personal_workspace(p_default_name)` (`SECURITY DEFINER`, `set search_path = ''`, revoked from `public`/`anon`, granted to `authenticated`/`service_role`).
  - Updates `respond_to_workspace_invitation()` to bootstrap the invitee's own Personal Workspace + Owner `workspace_members` row inside the acceptance transaction.
  - Runs an idempotent additive repair block ensuring every existing user has a Personal Workspace, Owner membership row, and valid `active_workspace_id`.
  - Creates `public.onboarding_resume_drafts` with `auth.uid() = user_id` RLS and automatic expiry support.
  - Adds `workspace_id` to `public.sharing_configs` with partial unique indexes `(user_id) WHERE workspace_id IS NULL` and `(workspace_id) WHERE workspace_id IS NOT NULL` + workspace-scoped RLS.
  - Adds `contact_tags_update_scoped`, updates `lead_submissions_select_own`, tightens RLS on `reminders`, `ai_action_items`, and `recommendations`, fixes `get_recommendation_request_preview` to stop leaking personal details onto Team recommendation links, unlocks V1 Free-Beta themes in `enforce_subscription_entitlement()` and `enforce_workspace_card_entitlement()` (preserving `22023` allowlist), and drops 3 duplicate indexes flagged by Supabase Advisor.
- **Application Scoping & RBAC Alignment:**
  - `src/features/workspaces/workspaces.queries.ts` & `workspaces.actions.ts`: Calls `ensure_personal_workspace` RPC, filters workspace lists strictly to verified `workspace_members`, resolves `"personal-default"` cleanly during workspace switching, and expands `revalidateWorkspaceViews()` to `/sharing/*`, `/recommendations`, and `/exports`.
  - `src/app/(workspace)/workspaces/page.tsx`: Passes `${profile.firstName}'s Workspace` as default Personal Workspace label.
  - `src/features/sharing/sharing.queries.ts` & `sharing.actions.ts`: Scopes `sharing_configs` reads/writes to active workspace + enforces RBAC (`cards:edit`).
  - `src/features/profile/profile.actions.ts`: Scopes `saveContactInfoAction` (`.is("workspace_id", null)`) and upserts `workspace_cards` in `saveCardVisibilityAction`.
  - `src/features/leads/leads.actions.ts`: Inherits `connection.workspace_id` in `schedulePendingReminderAction` and scopes `cancelScheduledJobAction` to active workspace.
  - `src/features/dashboard/integrations.actions.ts`: Enforces personal note scoping, `follow_ups:create` RBAC on reminders, and workspace filtering on cancel/complete actions.
  - `src/app/api/dashboard/smart-notes/recordings/route.ts`: Enforces strict `wsCtx.workspaceId === row.workspace_id` ownership/membership + RBAC on `GET` and `DELETE`.
  - `src/app/api/dashboard/assistant/route.ts`: Persists `department_name` on created reminders.
  - `src/app/api/webhooks/otter/route.ts`: Normalizes Personal Workspace UUID to `null` for personal scope parity.
  - `src/features/recommendations/recommendations.actions.ts`: Uses active Team card name in recommendation request emails.
  - `src/features/dashboard/components/EffortlessSharingWorkspace.tsx` & `src/features/recommendations/components/RecommendationsWorkspace.tsx`: Resets local client state cleanly on workspace switches.
  - `src/types/database.types.ts`: Updated with `onboarding_resume_drafts`, `sharing_configs.workspace_id`, `reminders.department_name`, and `ensure_personal_workspace` RPC signature.

### 2.5 Free-Beta Card Theme Unlock & Figma Dashboard Geometry
- **`src/features/cards/cards.types.ts`**, **`cards.actions.ts`**, **`GeneralSettingsEditor.tsx`**, **`MyCardsWidget.tsx`**, **`src/lib/providers/ai.ts`**: Enabled `V1_FREE_BETA_ENABLED = true`, removed commercial `<Lock />` / `"upgrade required"` labels, added `"Free Beta"` badge & `activeCardReady` indicator, aligned Server Action validation + `formatUserSafeDbError`, and updated AI Assistant/Support copy.
- **`DashboardSidebar.tsx`**, **`DashboardHeader.tsx`**, **`DashboardShell.tsx`**, **`MyCardsWidget.tsx`**, **`VCardWidget.tsx`**, **`FeatureGrid.tsx`**: Matched exact Figma `936:32785` desktop dimensions (`xl:w-[272px]`, `min-h-[88px]`, `xl:grid-cols-[minmax(0,1fr)_351px] xl:gap-[28px]`, `xl:px-[29px] xl:pt-[18px]`, `xl:min-h-[380px]`, `xl:h-[188px]`, `xl:min-h-[158px]` tiles with `22px`/`25px` gaps, `xl:min-h-[746px]` Connection History) and kept sidebar footer bound to `overview.personalUserName` / `personalAvatarUrl`.

### 2.6 Tests & CI Pipeline
- **`tests/unit/v1-final-corrections.test.ts`** *(NEW — 6 regression tests)*, **`tests/unit/cards-and-profile.test.ts`**, **`tests/unit/onboarding-save.test.ts`**, **`tests/unit/sharing.test.ts`**: Verified Free-Beta theme unlock, strict completion scoring, Migration #17 security/RLS/bootstrap SQL, timer-free OCR modal, user-scoped resume draft storage, workspace-scoped sharing actions & Viewer RBAC rejection.
- **`tests/e2e/smoke.spec.ts`**: Added hand artwork verification on `/`, expanded responsive matrix to 12 viewports (`320px–1920px` incl. `1600px`), strengthened 8-level desktop browser zoom (`80%–200%`) with dedicated scaled contexts asserting exact `window.innerWidth` & `devicePixelRatio`, and annotated Test #35 explicitly `BLOCKED` when `E2E_TEST_EMAIL`/`E2E_TEST_PASSWORD` are unset.
- **`.github/workflows/ci.yml`**: Added new V1 final unit test suites into security/integrity stage and passed `${{ secrets.E2E_TEST_EMAIL }}` / `${{ secrets.E2E_TEST_PASSWORD }}` through to the Playwright E2E stage.
