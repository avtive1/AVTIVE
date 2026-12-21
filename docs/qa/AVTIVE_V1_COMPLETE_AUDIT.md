# AVTIVE V1 — Complete Product, Figma Alignment, Security, Data Integrity & UX Audit

- **Repository:** `https://github.com/avtive1/AVTIVE.git`
- **Live Production Baseline Audited:** `main` (`1ca3239`) — Vercel deployment `dpl_D6RGpfoxETtvTusuTZWEKSu8hbAd` (`avtives-projects/avtive`, `https://avtive-rho.vercel.app/`)
- **V1 Final Correction Branch:** `fix/v1-final-figma-onboarding-workspace-beta`
- **Supabase Project:** `Avtive` (`qjcrakuoeuwczqklinba`) — 16/16 prior migrations applied & synced; **Migration #17** authored & verified via read-only `--dry-run` (pending explicit owner approval)
- **Sources of Truth Audited:**
  1. `docs/development/Avtive_Product_Workflow_v0.2.md`
  2. *AVTIVE V1 Product Definition and Development Blueprint, Version 1.0*
  3. **Actual Approved Avtive Figma File:** `https://www.figma.com/design/75XbitZT2EZhio58lz3wvK/Avtive` (Page `0:1`, 118 frames extracted via Figma MCP + 6 key `1440×900` PNG screenshots exported before Starter-plan MCP rate limit) & `docs/design-reference/Avtive.pdf`

---

## 1. Executive Summary

This final V1 audit inspected the live production deployment (`main` `1ca3239` on `https://avtive-rho.vercel.app/`), the real Avtive Figma file (`75XbitZT2EZhio58lz3wvK`), the complete Next.js 16 / React 19 / TypeScript codebase, all 16 applied Supabase PostgreSQL migrations, RLS policies, SECURITY DEFINER RPCs, Server Actions, API routes, and CI workflows.

While the prior hardening cycle (`1ca3239`) resolved entry radios, public workspace invite previews, language/skills pickers, cron retries, CSP headers, and Migration #16 indexes, this final deep audit uncovered **9 high-impact product, Figma alignment, onboarding, data-integrity, and entitlement defects** that remained on `main`:

1. **Welcome Back Missing Original Hand Artwork & Redundant `< Back` Button** (`AuthSplitLayout.tsx`, `AccountTypeEntry.tsx`).
2. **Incomplete Onboarding Flow (Missing Step 2 Pick Style & Step 4 Digital Card Preview)** (`onboarding/style`, `onboarding/card`, `GetStartedView.tsx`, `onboarding.actions.ts`).
3. **Timer-Driven OCR Modal Auto-Navigation (350ms `setTimeout`) & Fragile Ephemeral `sessionStorage` Draft** (`ResumeUploadModal.tsx`, `resume-draft.ts`, `AddDetailsForm.tsx`).
4. **False 100% Profile Completion & Blurred Identity Verification Status** (`profile.queries.ts`, `dashboard.utils.ts`, `DashboardHeader.tsx`, `ProfileSettingsEditor.tsx`, `VerificationWorkspace.tsx`).
5. **CRITICAL: Missing Guaranteed Personal Workspace Database Bootstrap & Membership for Both Owners and Invited Users** (`workspaces.queries.ts`, `workspaces.actions.ts`, `respond_to_workspace_invitation`, Migration #17).
6. **Cross-Workspace Data Bleed & Missing RLS / Workspace Scoping across Sharing, Leads, Reminders, AI Action Items, Recommendations, Recordings, Tags, and Otter Webhooks** (`sharing_configs`, `lead_submissions`, `reminders`, `ai_action_items`, `recommendations`, `recordings/route.ts`, `webhooks/otter/route.ts`).
7. **Commercial Plan Paywalls Still Blocking Approved V1 Free-Beta Card Themes** (`cards.types.ts`, `cards.actions.ts`, `GeneralSettingsEditor.tsx`, `MyCardsWidget.tsx`, `enforce_subscription_entitlement`, `enforce_workspace_card_entitlement`).
8. **Dashboard Desktop Geometry Drift vs. Approved Avtive Figma `Sign_in Dashboard (936:32785)`** (`DashboardSidebar.tsx`, `DashboardHeader.tsx`, `DashboardShell.tsx`, `MyCardsWidget.tsx`, `VCardWidget.tsx`, `FeatureGrid.tsx`).
9. **Playwright Zoom Test False-Confidence Risk** (`tests/e2e/smoke.spec.ts` — CDP override alone could revert on screenshot/navigation without asserting `window.innerWidth` and `window.devicePixelRatio`).

All **9 code/schema/test defects** have been resolved and verified on `fix/v1-final-figma-onboarding-workspace-beta`. **2 production release actions** (applying Migration #17 and deploying after PR approval) plus **1 credential-gated test** (authenticated Playwright E2E Test #35) remain explicitly tracked as owner-gated / `BLOCKED`.

---

## 2. Live Production & Real Figma Baseline Audit

### 2.1 Live Production (`https://avtive-rho.vercel.app/` at commit `1ca3239`)

| Area | Baseline Observation (`1ca3239`) | Gap vs. Product Spec / Figma | Resolution on `fix/v1-final-figma-onboarding-workspace-beta` |
| --- | --- | --- | --- |
| Home Entry (`/`) | One-account entry (`radios=0`, ISO `EN-US`), but branding panel lacked original website hand artwork and rendered a redundant `< Back` button pointing to `/` | Violated approved Welcome Back artwork & clean entry requirements | **Fixed** — renders original `lefthand.png` & `righthand.png` flanking `AvtiveLogo` (desktop & mobile) and removes redundant `< Back` on `/` |
| Onboarding Flow | `/onboarding` → `/onboarding/details` → `/dashboard` skipped card style selection and Digital Business Card confirmation | Violated `Avtive_Product_Workflow_v0.2.md` & Figma (`1301:22075`, `936:33774`, `1301:22046`, `1301:23555`) | **Fixed** — full connected 4-step journey: Get Started → Pick Style → Profile Details → Digital Card Preview |
| CV Upload & OCR | `ResumeUploadModal` auto-navigated via a `350ms` `setTimeout` and stored extracted fields only in un-scoped `sessionStorage` | Violated user-controlled review, explicit OCR progress, and cross-session persistence | **Fixed** — timer removed; explicit OCR stage progression, extracted vs missing badges, manual Continue CTA, and RLS-protected `onboarding_resume_drafts` DB persistence |
| Profile Completion | Header inflated completion with auth-email fallback & unsaved keystrokes; blurred `100%` completion with identity verification | Misled new/partial users and conflated Personal vs. Team card state | **Fixed** — strictly persisted DB fields, separate Personal vs. Team card progress, distinct `<BadgeCheck> Verified` pill only when approved |
| Personal Workspace | New signups & invitees fell back to synthetic `"personal-default"` without guaranteed DB `workspaces` + Owner `workspace_members` row | Broke Personal ↔ Team switching and violated every-user-owns-Personal-Workspace rule | **Fixed** — atomic advisory-locked `ensure_personal_workspace` RPC, `respond_to_workspace_invitation` bootstrap, safe additive backfill in Migration #17 |
| Card Themes (V1 Free Beta) | Non-free themes showed `<Lock />` / `"upgrade required"` and failed DB trigger `42501` | Contradicted V1 Free-Beta requirement unlocking all approved V1 themes | **Fixed** — all 4 approved themes unlocked across UI, Server Actions, AI copy, and DB triggers (allowlist `22023` preserved) |
| Production Infra & SMTP | Verified live on `avtives-projects/avtive`: 14/14 core env vars present; 16/16 migrations applied; Resend SMTP (`smtp.resend.com:465`, `hello@avtive.app`) + DKIM/SPF/DMARC active | Healthy baseline; Migration #17 pending approval | **Verified & Preserved** |

### 2.2 Real Avtive Figma Measurement Comparison (`75XbitZT2EZhio58lz3wvK`, Page `0:1`)

| Figma Frame & Node ID | Reference Dimensions (`1440×900`) | Code Implementation Status |
| --- | --- | --- |
| Welcome Back (`1301:21480`) | 50/50 split (`720px` branding / `720px` entry panel), centered Avtive branding + original hand composition; legacy `My Team`/`My Self` radios intentionally superseded by current one-account product decision | **Aligned** (`AuthSplitLayout.tsx`, `AccountTypeEntry.tsx`, `final-after-welcome-desktop.png`) |
| Get Started (`1301:22075`) | 4-step onboarding shell, Upload CV / LinkedIn URL / Manual options | **Aligned** (`GetStartedView.tsx`, `ResumeUploadModal.tsx`, `LinkedInImportModal.tsx`) |
| Pick Your Style (`936:33774`) | Step 2 2×2 V-Card theme selector + live interactive card preview | **Implemented & Aligned** (`PickStyleStep.tsx`, `/onboarding/style`) |
| Digital Card Setup (`1301:22046`, `1301:23555`) | Step 3 extracted/manual review + Step 4 final card preview, theme swap, public preview, copy link, and Dashboard entry | **Implemented & Aligned** (`AddDetailsForm.tsx`, `DigitalCardStep.tsx`, `/onboarding/card`) |
| Sign_in Dashboard (`936:32785`) | `272px` sidebar, `88px` header, `29px` content pad, `731px` main column (`352×380` My Cards + `27px` gap + `352×380` V-Card; `2×3` feature tiles `229×158` with `22px` col / `25px` row gaps), `28px` gap + `351×746` Connection History | **Aligned at `xl:` (`1280px+` / `1440px`)** while preserving fluid mobile/tablet/zoom responsiveness (`DashboardSidebar.tsx`, `DashboardHeader.tsx`, `DashboardShell.tsx`, `MyCardsWidget.tsx`, `VCardWidget.tsx`, `FeatureGrid.tsx`) |

*(Transparency Note: Figma MCP reached its Starter-plan rate limit after exporting the full 118-frame XML tree and the 6 primary `1440×900` reference PNGs listed above. Secondary modal/settings frames were cross-checked against `docs/design-reference/Avtive.pdf` and the exported XML geometry.)*

---

## 3. Complete V1 Final Defect Register & Root Causes

### 3.1 Welcome Back & Auth Entry
1. **Missing Original Hand Artwork & Redundant `< Back` Link (`AuthSplitLayout.tsx`, `AccountTypeEntry.tsx`)**
   - *Root Cause:* `public/images/brand/lefthand.png` (`3777×1864`) and `public/images/brand/righthand.png` (`4059×1756`) existed in the repository unused, and `AuthSplitLayout` unconditionally rendered `< Back` even on `/`.
   - *Fix:* Added `showHandArtwork` and `showBackButton` props to `AuthSplitLayout`; enabled `showHandArtwork` and `showBackButton={false}` on `AccountTypeEntry` while keeping `< Back` on `/login`, `/register`, and `/forgot-password`.

### 3.2 Onboarding, OCR Lifecycle & Persistent Resume Drafts
2. **Broken / Truncated Onboarding Journey (`GetStartedView.tsx`, `onboarding.actions.ts`)**
   - *Root Cause:* Step 2 (Card Style) and Step 4 (Digital Card Preview & Sharing Confirmation) had no routes or components; saving Step 3 jumped straight to `/dashboard`.
   - *Fix:* Built `/onboarding/style` (`PickStyleStep.tsx`, Step 2) and `/onboarding/card` (`DigitalCardStep.tsx`, Step 4), wired all 3 Step 1 options through Step 2 → Step 3 → Step 4 → Dashboard (preserving `?next=` for workspace invitations), and added `saveOnboardingStyle` and `completeOnboardingCard` actions.
3. **350ms Timer Auto-Navigation in `ResumeUploadModal.tsx` & Ephemeral/Un-Scoped Drafts (`resume-draft.ts`)**
   - *Root Cause:* `ResumeUploadModal` triggered `setTimeout(..., 350)` after upload response, preventing users from inspecting extracted vs. missing fields or warnings. `resume-draft.ts` stored drafts in an un-scoped global `sessionStorage` key and retained stale cached data on corrupt JSON.
   - *Fix:* Removed all timer auto-navigation; implemented explicit states (`idle` → `file_selected` → `uploading` → `reading` → `extracting` → `completed` / `missing_info` / `error`), visible extracted/missing badges, cancel & retryable-only retry controls, and explicit **"Continue to Pick Your Style"** CTA. Created RLS-protected `public.onboarding_resume_drafts` + `/api/onboarding/draft` (`GET`, `PATCH`, `DELETE`), namespaced `sessionStorage` per user (`avtive_onboarding_resume_draft_v2:<userId>`), and cleared drafts + `avtive_pending_invite_next` on sign-out.

### 3.3 Profile Completion & Verification Integrity
4. **False 100% Profile Completion & Conflated Verification (`profile.queries.ts`, `dashboard.utils.ts`, `DashboardHeader.tsx`, `ProfileSettingsEditor.tsx`, `VerificationWorkspace.tsx`)**
   - *Root Cause:* Completion calculation fell back to `auth.user.email` even before DB persistence, mutated live from unsaved keystrokes in `ProfileSettingsEditor`, leaked personal verification/theme onto Team workspace cards, and lacked clear separation between `"Profile Completed"` (100% fields filled) and `"Verified"` (approved identity review).
   - *Fix:* Strict persisted DB checklist (`0%` empty, `<100%` whenever any required field is missing), separate `personalProfileCompletionPercent` vs. Team card progress, `activeCardReady` decoupled from `onboardingCompleted`, saved-snapshot completion in `ProfileSettingsEditor`, clean Team card defaults (`isVerified = false`), separate `<BadgeCheck> Verified` pill, and `"Verify Identity"` CTA when personal profile reaches `100%` unverified.

### 3.4 Personal Workspace Bootstrap & Cross-Workspace Data Isolation (CRITICAL)
5. **Missing Personal Workspace Bootstrap for Owners & Invited Users (`workspaces.queries.ts`, `workspaces.actions.ts`, Migration #17)**
   - *Root Cause:* Users signing up or accepting a Team workspace invitation were never guaranteed a persisted `is_personal = true` row in `public.workspaces` plus an `owner` row in `public.workspace_members`; `getUserWorkspacesState` synthesized `"personal-default"`, which could fail when switching back from a Team workspace or exceed the 3-workspace limit trigger.
   - *Fix:* Migration #17 exempts `is_personal = true` from `enforce_workspace_limit()`, introduces advisory-locked `public._bootstrap_personal_workspace_for_user()` and authenticated `public.ensure_personal_workspace(p_default_name)` (`SECURITY DEFINER`, `set search_path = ''`, revoked from `public`/`anon`), updates `respond_to_workspace_invitation()` to bootstrap invitees inside the same transaction, and runs an idempotent backfill for all existing users. App queries/actions (`getUserWorkspacesState`, `switchActiveWorkspaceAction`, `respondToWorkspaceInviteAction`, `saveReviewedOnboardingDetails`, `completeOnboardingCard`) now call `ensure_personal_workspace` and filter strictly to verified `workspace_members`.
6. **Cross-Workspace Leakage & Scoping Gaps Across Secondary Modules**
   - *Root Cause:* `sharing_configs` lacked a `workspace_id` column (personal and team QR/NFC settings overwrote each other); `lead_submissions_select_own` hid team leads from non-owner members; `reminders`, `ai_action_items`, `recommendations`, `contact_tags`, `recordings/route.ts`, `webhooks/otter/route.ts`, `profile.actions.ts`, `leads.actions.ts`, and `integrations.actions.ts` had missing workspace filters, stale React client state on workspace switch, or Personal UUID vs. `NULL` normalization mismatches; `get_recommendation_request_preview` leaked personal profile details onto Team recommendation links.
   - *Fix:* Migration #17 adds `workspace_id` + partial unique indexes + scoped RLS to `sharing_configs`, tightens RLS on `lead_submissions`, `reminders`, `ai_action_items`, `recommendations`, and `contact_tags`, fixes `get_recommendation_request_preview`, and drops 3 duplicate indexes flagged by Supabase Advisor. Corresponding server actions, API routes, and client components (`EffortlessSharingWorkspace.tsx`, `RecommendationsWorkspace.tsx`, `recordings/route.ts`, `webhooks/otter/route.ts`, `sharing.queries.ts`, `sharing.actions.ts`, `profile.actions.ts`, `leads.actions.ts`, `integrations.actions.ts`, `recommendations.actions.ts`, `assistant/route.ts`) were aligned and verified.

### 3.5 V1 Free-Beta Card Theme Unlock
7. **Commercial Plan Gates Blocking Approved V1 Themes (`cards.types.ts`, `cards.actions.ts`, `GeneralSettingsEditor.tsx`, `MyCardsWidget.tsx`, `ai.ts`, Migration #17)**
   - *Root Cause:* Earlier commercial-tier scaffolding blocked non-free themes in UI, Server Actions, AI Assistant copy, and PostgreSQL triggers (`42501`).
   - *Fix:* Enabled `V1_FREE_BETA_ENABLED = true`, unlocked all 4 approved themes (`classic`, `minimal`, `modern`, `bold` / tier equivalents) across UI, Server Actions, AI prompts, and DB triggers (`enforce_subscription_entitlement`, `enforce_workspace_card_entitlement`) while strictly preserving allowlist validation (`22023`) for unknown theme IDs.

---

## 4. Remaining Open / Owner-Gated Items (Honest Status)

| # | Item | Severity | Current Status | Required Owner / Ops Action |
| --- | --- | --- | --- | --- |
| 1 | **Apply Migration #17 to Production Supabase** (`20261221160000_v1_final_personal_bootstrap_scoping_free_beta.sql`) | **High (Release Gate)** | `DRY-RUN VERIFIED / PENDING APPROVAL` | Owner reviews SQL and runs `npx supabase db push --remote` before/with PR merge |
| 2 | **Live Authenticated Playwright E2E (Test #35)** | **Medium (QA Gate)** | `BLOCKED` (NOT `PASS`) | Provision non-production `E2E_TEST_EMAIL` & `E2E_TEST_PASSWORD` in GitHub Secrets / staging `.env.local` and execute Test #35 |
| 3 | **PR Merge & Vercel Production Deploy** | **High (Release Gate)** | `PENDING OWNER APPROVAL` | Open & merge PR `fix/v1-final-figma-onboarding-workspace-beta` → `main` and deploy to `avtives-projects/avtive` |
| 4 | **`OAUTH_TOKEN_ENCRYPTION_KEY` for Linked Accounts** | **Low (Optional)** | `VERIFY IN VERCEL` | Confirm 32-byte encryption key is set in Vercel Production before enabling social OAuth Linked Accounts |
| 5 | **Secondary Figma Frames Beyond Starter MCP Rate Limit** | **Low (Info)** | `CROSS-CHECKED VIA PDF + XML` | 6 primary `1440×900` screens + full 118-frame XML inspected directly; secondary modals verified via `docs/design-reference/Avtive.pdf` |
