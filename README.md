# Avtive Web Application (V1 Production Implementation)

Modular Next.js App Router + TypeScript + Supabase application implementing **AVTIVE V1 (Product Definition and Development Blueprint, Version 1.0)** following the approved Avtive System Architecture, folder structure, and `docs/design-reference/Avtive.pdf`.

## Project Scope Status

- **Foundation, Auth & Onboarding:** Next.js App Router (`16.2.7`), React (`19.2.4`), TypeScript, Tailwind CSS v4, `@supabase/ssr`, `@supabase/supabase-js`, Zod, Vitest, Playwright, original brand assets (`public/images/brand/`), email/password auth, 6-digit email OTP verification, password recovery, Google OAuth, suspension enforcement (`/suspended`), and onboarding with local offline resume OCR (`unpdf`, `mammoth`, `tesseract.js` + `@tesseract.js-data/eng`).
- **Multi-Workspace Architecture, 5 Predefined Roles & Lifecycle (`/workspaces`):** Personal, Business/Company, Team/Department, and Freelance workspaces; atomic 3-workspace-per-user limit enforced via Postgres advisory lock & trigger (`create_workspace_enforced`); 5 predefined roles (`Owner`, `Admin`, `Manager`, `Member`, `Viewer`); per-member module permission checklists; Manager department scoping; Viewer explicit item/module sharing with immediate revocation; Owner-only ownership transfer, deactivation, reactivation, and 30-day deletion recovery; Owner-only re-invitation of removed members with prior-data cutoff controls.
- **Digital Business Card, Visibility & Sharing (`/profile`, `/settings`, `/dashboard/nfc`, `/sharing/*`, `/p/[slug]`):** General Settings (searchable language selector, server-enforced Basic/Standard/Premium/Platinum tier locks), Profile Settings (User Info + avatar/cover uploads, Contact Info with contact-change notifications to connected Avtive users, Social Links, Expertise & Skills), Public Card Field Visibility & Section Ordering with live unsaved preview, Verified Badge display (only when approved), Published Recommendations display, Larger View Card modal, Public Profile reporting, Custom QR Code, Event Badge, Virtual Background, Email Signature, Web NFC writing + QR/link fallback, and `.vcf` vCard download.
- **Workspace-Scoped Lead Capture, Follow-Up Automation & Connections (`/leads/*`, `/c/[token]`, `/dashboard`):** Workspace-isolated Lead Capture configs, channel-dependent required field sync, Follow-Up Message & Email templates with private attachments (`follow-up-attachments`), online + offline queued Lead Capture modal, recipient `/c/[token]` Accept/Decline confirmation, real-time Dashboard Connection History with linked Smart Notes & future scheduled reminders, and Bearer-secured `/api/cron/process-jobs` worker.
- **Contact Management & Card Scanner (`/contacts`, `/dashboard/scanner`):** Full workspace-scoped Contacts CRM distinguishing `Confirmed Avtive Connection` vs `Captured Contact`, categories, custom colored tags, search/filtering, disconnect without data loss, linked Smart Notes & reminders, and local OCR Business Card Scanner with exact platform user matching and automatic contact syncing.
- **Smart Notes, In-App AI Notetaker Recorder & Auto-Reminders (`/dashboard/notes`, `/dashboard/reminders`, `/dashboard/assistant`):** Mandatory participant consent confirmation before in-app audio recording, live recording indicator + timer, Start/Pause/Resume/Stop, private 90-day audio storage (`meeting-recordings`), AI transcription & expanded structured extraction (summary, key points, action items, decisions, people, opportunities, follow-up suggestions, commitments), commitment responsibility assignment rules (never misassigning non-Avtive counterparty tasks to workspace owner), Otter.ai Enterprise API / `.txt` import, and permission-gated Networking AI Assistant.
- **Recommendations, Identity Verification & Notifications (`/recommendations`, `/r/[token]`, `/verification`, `/settings/notifications`):** Private SHA-256 recommendation invites, rated public submission (`/r/[token]`) entering `pending_approval`, owner approve/publish/reject controls, private Identity Verification document upload (`identity-documents`) for Platform Admin review, and independent In-App & Email notification channel preferences.
- **Data Export, Support Experience, Account Settings & Platform Admin (`/exports`, `/support`, `/account`, `/admin`):** Workspace-scoped CSV (formula-injection protected), PDF, and ZIP exports stored in private expiring `data-exports` bucket (raw audio excluded by default); privacy-isolated Customer Support Assistant + Customer Care details; Change Password & Temporary Deactivation / Permanent Deletion requests; and dedicated server-verified Platform Admin panel (`public.platform_admins`) for User Suspensions, Verification Reviews (60-second signed document links), Profile Moderation, and Admin Governance Logs.
- **Explicit V1 Exclusions (Not Implemented per Blueprint):** Native mobile app, paid subscription billing, custom workspace roles, workspace activity logs, Logout from All Devices, Private Profile mode, advanced AI Assistant config, native hardware/voice-wake AI Notetaker triggers, standalone HR modules (`Time Off`, `Projects`, `Teams`, `Benefits`, `Documents`), and full recurring calendar event creation/sync.

## Route Map

### Entry & Authentication (`src/app/page.tsx`, `src/app/(auth)/`)

| Route | Purpose |
| --- | --- |
| `/` and `/signup` | Account type entry (`My Team` / `My Self`) with Avtive branding |
| `/register` | Registration with Full Name, Email, live 3-rule Password strength checklist |
| `/login` | Email/password login, Google OAuth (when enabled), Forgot Password link |
| `/verify-email` | 6-digit email OTP verification and resend via Supabase Auth |
| `/referral-code` | 4-digit referral code entry UI |
| `/forgot-password` (`/reset-password`) | Non-enumerating password reset request via `POST /api/auth/forgot-password` |
| `/update-password` | Set a new password after Supabase recovery callback |
| `/suspended` | Enforced suspension landing screen for suspended accounts |
| `/auth/callback` | Server OAuth PKCE & email OTP callback with open-redirect sanitization |

### Public Card, Invitations & Recommendations (`src/app/(public)/`)

| Route | Purpose |
| --- | --- |
| `/p/[slug]` | Visibility-filtered public digital card, Verified Badge, published recommendations, View Card modal, `.vcf` save contact, Report Profile, and workspace-scoped Lead Capture |
| `/c/[token]` | Recipient Accept / Decline connection confirmation using SHA-256 hashed tokens |
| `/r/[token]` | External recommender 1–5 star rated recommendation form entering `pending_approval` |

### Authenticated Workspace (`src/app/(workspace)/`)

Protected server-side by `src/app/(workspace)/layout.tsx` (`requireAuthenticatedUser()`), enforcing both authentication and active suspension checks.

| Route | Purpose |
| --- | --- |
| `/onboarding/*` | Welcome, Import hub, Resume upload + offline OCR, LinkedIn import, Details review |
| `/dashboard` | Live metrics (Daily/Weekly/Monthly), V-Card panel, 6 feature tiles, notification bell, and real-time Connection History with linked Smart Notes & future scheduled reminders |
| `/dashboard/nfc` | Effortless Sharing (Web NFC + QR/link fallback) and Public Card Visibility & Section Ordering with live preview |
| `/dashboard/notes` | Smart Notes, In-App AI Notetaker Recorder (mandatory consent + private 90-day retention), Otter.ai import, and AI Commitment Reminder confirmation |
| `/dashboard/scanner` | Business Card Scanner (camera/upload + offline OCR + platform match + automatic contact sync) |
| `/dashboard/assistant` | Permission-gated Networking AI Assistant scoped strictly to active workspace context |
| `/dashboard/reminders` | Auto-Reminder (personal, pending connection, and AI commitment reminders with Mark Complete) |
| `/dashboard/linked-accounts` | Linked Accounts (verified OAuth status, AES-256-GCM token storage, disconnect controls) |
| `/contacts` | Workspace-scoped Contacts Directory (Confirmed Avtive vs Captured, categories, colored tags, disconnect, linked notes & reminders) |
| `/workspaces` & `/workspaces/invite/[token]` | Multi-workspace creation (atomic 3-workspace cap), 5 predefined roles, module checklists, Viewer shares, ownership transfer, deactivation, and 30-day recovery |
| `/recommendations` | Ask for recommendations, share `/r/[token]` links, and approve/publish/reject submissions |
| `/verification` | Submit private identity verification documents and track approval / Verified Badge status |
| `/exports` | Generate workspace-scoped CSV, PDF, and ZIP data exports with private expiring downloads |
| `/support` | Privacy-isolated Customer Support Assistant and direct Customer Care contact details |
| `/account` | Change Password, session policy info, temporary account deactivation, and permanent deletion requests |
| `/settings` & `/settings/notifications` | General Settings (language, card themes) and independent In-App & Email Notification Preferences |
| `/profile`, `/profile/contact`, `/profile/social-links`, `/profile/expertise` | Full Profile Settings with avatar/cover uploads and real-time Card Live Preview |
| `/sharing/qr-code`, `/sharing/badge`, `/sharing/virtual-background`, `/sharing/email-signature` | QR Code, Event Badge, Virtual Background, Email Signature, and Share modal |
| `/leads/follow-up`, `/leads/capture`, `/leads/follow-up-email` | Workspace-scoped Follow-Up Message, channel-synced Lead Capture builder, and Follow-Up Email with private attachments |
| `/admin` | Dedicated server-verified Platform Admin panel (`public.platform_admins`): Users/Suspensions, Verification Reviews, Profile Moderation, Governance Log |

## Environment Variables

See [`.env.example`](.env.example) for the complete list of core and optional integration variables. Never commit `.env.local` or secrets.

- **Core Required:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_ENV`
- **Server Admin & Scheduler (Required for Public Leads, Recommendations, Reports, Admin & Cron):** `SUPABASE_SECRET_KEY`, `CRON_SECRET`
- **Optional Auth Providers:** `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`, `NEXT_PUBLIC_AUTH_APPLE_ENABLED`, `NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED`
- **Optional External Integrations:**
  - Transactional & Follow-Up Email: `RESEND_API_KEY`, `EMAIL_FROM`
  - WhatsApp follow-ups: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`
  - AI (Smart Notes, Transcription, Networking Assistant, Support Assistant): `AI_PROVIDER` (`gemini` | `openai`), `GEMINI_API_KEY` or `OPENAI_API_KEY`, `GEMINI_MODEL` / `OPENAI_MODEL`
  - External Social OAuth (`Linked Accounts`): `OAUTH_TOKEN_ENCRYPTION_KEY`, `LINKEDIN_CLIENT_ID`/`SECRET`, `META_APP_ID`/`SECRET`, `X_CLIENT_ID`/`SECRET`
  - Otter.ai Enterprise API: `OTTER_API_KEY`, `OTTER_API_BASE_URL`, `OTTER_WEBHOOK_SECRET`, `OTTER_DEFAULT_USER_ID`, `OTTER_ALLOWED_USER_IDS`

## Verification Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Design & Architecture Documentation

- V1 Implementation Gap Matrix & Acceptance Mapping: [`docs/development/v1-implementation-gap-matrix.md`](docs/development/v1-implementation-gap-matrix.md)
- Database schema, RLS, RPCs & storage spec: [`docs/development/database-schema-and-rls.md`](docs/development/database-schema-and-rls.md)
- Screen categorization (all 91 PDF pages): [`docs/design-reference/avtive-screen-inventory.md`](docs/design-reference/avtive-screen-inventory.md)
- Product workflow: [`docs/development/Avtive_Product_Workflow_v0.2.md`](docs/development/Avtive_Product_Workflow_v0.2.md)
- Approved folder structure: [`docs/development/folder-structure.md`](docs/development/folder-structure.md)
