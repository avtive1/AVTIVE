# Avtive Web Application (Individual User Product)

Modular Next.js App Router + TypeScript + Supabase application implementing the complete **Avtive Individual User** experience following the approved Avtive System Architecture, folder structure, and `docs/design-reference/Avtive.pdf`.

## Project Scope Status

- **Stage 1 (Foundation & Audit):** Next.js App Router (`16.2.7`), React (`19.2.4`), TypeScript, Tailwind CSS v4, `@supabase/ssr`, `@supabase/supabase-js`, Zod, Vitest, shared UI primitives (`src/components/ui/`), original brand assets (`public/images/brand/`), authentication, email OTP verification, password recovery, Google OAuth, and onboarding with local offline resume OCR (`unpdf`, `mammoth`, `tesseract.js` + `@tesseract.js-data/eng`).
- **Stage 2 (Dashboard & Profile — Pages 10, 11, 24, 12, 25, 35, 40):** General Settings with searchable language registry and server-enforced Basic/Standard/Premium/Platinum subscription tier locks, Profile Settings (User Info + avatar/cover uploads, Contact Information, Social Links, Expertise & Skills), Live Card Preview, and public digital card (`/p/[slug]` + `.vcf` vCard download).
- **Stage 3 (Sharing — Pages 14–15, 27, 29, 37, 43, 46, 50):** Custom QR Code generator (color/style/center logo + PNG export), Share modal, Event Badge builder, Virtual Background exporter (`1920×1080` PNG), and HTML Email Signature generator.
- **Stage 4 (Leads Follow Up, Lead Capture, Connections & Persistent Scheduling — Pages 16, 30, 44, 48, 53, 10):** Follow Up Message, Lead Capture form builder, Follow Up Email, public visitor Lead Capture modal with online submission + offline localStorage queue & automatic single-flight reconnect sync, recipient `/c/[token]` Accept/Decline confirmation, live Dashboard Daily/Weekly/Monthly metrics & calendar-filtered Connection History, and Bearer-secured `/api/cron/process-jobs` persistent job worker.
- **Stage 5 (Dashboard Integrations — Page 10):** All six interactive Dashboard modules wired and implemented: **Effortless Sharing** (Web NFC + QR/link fallback), **Smart Notes** (AI-structured & manual meeting notes), **Card Scanner** (camera/upload + local offline `tesseract.js` OCR + duplicate protection), **Avtive AI Chatbot**, **Auto-Reminder** (personal + pending connection reminders + header notification bell), and **Linked Accounts** (verified OAuth status + AES-256-GCM server-side token encryption).
- **Explicitly Excluded from Current Scope:** Company Settings (PDF Page 13), company workspaces/administration, HR modules (`Time Off`, `Projects`, `Teams`, `Integrations`, `Benefits`, `Documents`), event-attendee platform, and marketing landing page.

## Route Map (Individual User Application)

### Entry & Authentication (`src/app/page.tsx`, `src/app/(auth)/`)

| Route | PDF Reference | Purpose |
| --- | --- | --- |
| `/` and `/signup` | Page 18 | Account type entry (`My Team` / `My Self`) with Avtive branding |
| `/register` | Pages 2, 19, 31 | Registration with Full Name, Email, live 3-rule Password strength checklist |
| `/login` | Pages 3, 20, 32 | Email/password login, Google OAuth (when enabled), Forgot Password link |
| `/verify-email` | Pages 45, 55 | 6-digit email OTP verification and resend via Supabase Auth |
| `/referral-code` | Pages 4, 21 | 4-digit referral code entry UI |
| `/forgot-password` (`/reset-password`) | Pages 5, 22 | Non-enumerating password reset request via `POST /api/auth/forgot-password` |
| `/update-password` | Recovery | Set a new password after Supabase recovery callback |
| `/auth/callback` | — | Server OAuth PKCE & email OTP callback with open-redirect sanitization |

### Public Individual Card & Recipient Confirmation (`src/app/(public)/`)

| Route | PDF Reference | Purpose |
| --- | --- | --- |
| `/p/[slug]` | Pages 56–57 | Column-allowlisted public digital card, `.vcf` save contact, and visitor Lead Capture (online + offline sync) |
| `/c/[token]` | — | Recipient Accept / Decline connection confirmation using SHA-256 hashed tokens |

### Authenticated Individual Workspace (`src/app/(workspace)/`)

Protected server-side by `src/app/(workspace)/layout.tsx` (`requireAuthenticatedUser()`), redirecting unauthenticated requests to `/login`.

| Route | PDF Reference | Purpose |
| --- | --- | --- |
| `/onboarding/*` | Pages 6, 7, 9, 23, 33, 34 | Welcome, Import hub, Resume upload + offline OCR, LinkedIn import, Details review |
| `/dashboard` | Page 10 | Live My Cards metrics (Daily/Weekly/Monthly), V-Card panel, 6 interactive feature tiles, notification bell, and calendar-filtered Connection History |
| `/dashboard/nfc` | Page 10 | Effortless Sharing (Web NFC tag writer + QR/link fallbacks) |
| `/dashboard/notes` | Page 10 | Smart Notes (AI-structured & editable private meeting notes) |
| `/dashboard/scanner` | Page 10 | Card Scanner (camera/upload + offline OCR + duplicate-checked `card_scan` connection save) |
| `/dashboard/assistant` | Page 10 | Avtive AI Assistant scoped strictly to authenticated user context |
| `/dashboard/reminders` | Page 10 | Auto-Reminder (personal meeting reminders + pending connection auto-reminder rules) |
| `/dashboard/linked-accounts` | Page 10 | Linked Accounts (verified OAuth status, external links, disconnect controls) |
| `/settings` | Pages 11, 24 | General Settings (searchable language selector, server-locked subscription tiers, Basic card themes, live preview) |
| `/profile`, `/profile/contact`, `/profile/social-links`, `/profile/expertise` | Pages 12, 25, 35, 40 | Full Profile Settings with avatar/cover uploads and real-time Card Live Preview |
| `/sharing/qr-code`, `/sharing/badge`, `/sharing/virtual-background`, `/sharing/email-signature` | Pages 14–15, 27, 29, 37, 43, 46, 50 | QR Code, Event Badge, Virtual Background, Email Signature, and Share modal |
| `/leads/follow-up`, `/leads/capture`, `/leads/follow-up-email` | Pages 16, 30, 44, 48, 53 | Follow Up Message, Lead Capture form builder, and Follow Up Email automation |

## Environment Variables

See [`.env.example`](.env.example) for the complete list of core and optional integration variables. Never commit `.env.local` or secrets.

- **Core Required:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_ENV`
- **Optional Auth Providers:** `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`, `NEXT_PUBLIC_AUTH_APPLE_ENABLED`, `NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED`
- **Background Scheduler & Server Admin:** `SUPABASE_SECRET_KEY`, `CRON_SECRET`
- **Optional External Integrations:**
  - Email follow-ups: `RESEND_API_KEY`, `EMAIL_FROM`
  - WhatsApp follow-ups: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`
  - Smart Notes & Chatbot AI: `AI_PROVIDER` (`gemini` | `openai`), `GEMINI_API_KEY` or `OPENAI_API_KEY`
  - External Social OAuth (`Linked Accounts`): `OAUTH_TOKEN_ENCRYPTION_KEY`, `LINKEDIN_CLIENT_ID`/`SECRET`, `META_APP_ID`/`SECRET`, `X_CLIENT_ID`/`SECRET`

## Verification Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Design & Architecture Documentation

- Screen categorization (all 91 PDF pages): [`docs/design-reference/avtive-screen-inventory.md`](docs/design-reference/avtive-screen-inventory.md)
- Database schema, RLS, RPCs & storage spec: [`docs/development/database-schema-and-rls.md`](docs/development/database-schema-and-rls.md)
- Milestone 1 architecture validation: [`docs/development/milestone-1-architecture-validation.md`](docs/development/milestone-1-architecture-validation.md)
- Product workflow: [`docs/development/Avtive_Product_Workflow_v0.2.md`](docs/development/Avtive_Product_Workflow_v0.2.md)
- Approved folder structure: [`docs/development/folder-structure.md`](docs/development/folder-structure.md)
