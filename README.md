# Avtive Web Application

Modular Next.js App Router + TypeScript + Supabase application following the approved Avtive System Architecture, folder structure, and `docs/design-reference/Avtive.pdf`.

## Project Scope Status

- **Stage 1 (Foundation):** Initialized with Next.js App Router (`16.2.7`), React (`19.2.4`), TypeScript, Tailwind CSS v4, `@supabase/ssr`, `@supabase/supabase-js`, Zod, Vitest, shared UI primitives (`src/components/ui/`), and original brand assets (`public/images/brand/`).
- **Milestone 1 (Authentication, Account Selection & Onboarding, Dashboard Foundation):** Implemented against verified `Avtive.pdf` screens without fake auth or out-of-scope modules.
- **Milestone 2A (Database Migrations, Local Resume Parsing + OCR & Google OAuth):** Added versioned SQL + Storage RLS migrations under `supabase/migrations/` (pending owner review/application via `npx supabase@latest db push --remote`), real server-side PDF/DOCX/TXT upload + local text/link extraction (`POST /api/onboarding/resume` with `unpdf` and `mammoth`), self-hosted offline OCR fallback for scanned/image-based PDFs (`tesseract.js` + `@tesseract.js-data/eng`, up to 3 pages and 25s timeout, zero external AI/CDN calls), reviewable onboarding auto-fill with editable links/fields, SSR session refresh (`src/proxy.ts`), and Google OAuth support.
- **Not yet implemented (subsequent milestones):** Profile settings, company settings, digital card customization/builder, sharing & public digital profiles, lead capture/connection analytics, event-attendee card workflow, and marketing landing page integration.

## Route Map (Milestone 1)

### Entry & Authentication (`src/app/page.tsx`, `src/app/(auth)/`)

| Route | PDF Reference | Purpose |
| --- | --- | --- |
| `/` and `/signup` | Page 18 | Account type entry (`My Team` / `My Self`) with Avtive branding |
| `/register` | Pages 2, 19, 31 | Registration with Full Name, Email, live 3-rule Password strength checklist |
| `/login` | Pages 3, 20, 32 | Email/password login, Keep me logged in checkbox, Forgot Password link |
| `/verify-email` | Pages 45, 55 | 6-digit email OTP verification and resend via Supabase Auth |
| `/referral-code` | Pages 4, 21 | 4-digit referral code entry UI (flags backend service not yet configured) |
| `/forgot-password` (`/reset-password`) | Pages 5, 22 | Non-enumerating password reset request via `POST /api/auth/forgot-password` |
| `/update-password` | Recovery | Set a new password after Supabase recovery callback |
| `/auth/callback` | — | Server OAuth PKCE & email OTP callback with open-redirect sanitization |

### Authenticated Workspace (`src/app/(workspace)/`)

Protected server-side by `src/app/(workspace)/layout.tsx` (`requireAuthenticatedUser()`), redirecting unauthenticated requests to `/login`.

| Route | PDF Reference | Purpose |
| --- | --- | --- |
| `/onboarding/welcome` | Page 9 | Post-auth `"Welcome to the Virtual World !"` screen |
| `/onboarding` | Page 6 | Step 1 (`Get Started`) import hub (`Upload Resume`, `Import from LinkedIn`, `Enter Manually`) |
| `/onboarding/resume` | Pages 23, 33 | Opens the Resume Upload modal (`PDF`, `DOCX`, `TXT` <= 10 MB -> `POST /api/onboarding/resume` private storage + local parsing) |
| `/onboarding/linkedin` | Page 34 | Opens the LinkedIn URL validation & import modal |
| `/onboarding/details` | Page 7 | Step 3 (`Where do you work?`) saving `Title` and `Organization` to Supabase |
| `/dashboard` | Page 10 | Workspace sidebar, genuine completion header, My Cards & V-Card panels, empty Connection History, and non-enabled feature tile placeholders |

## Environment Variables

Copy `.env.example` to `.env.local` and configure valid project values (never commit `.env.local` or secrets):

- `NEXT_PUBLIC_APP_ENV`: `development` | `staging` | `production`
- `NEXT_PUBLIC_SITE_URL`: Canonical base URL used for Auth callback redirects
- `NEXT_PUBLIC_SUPABASE_URL`: Official Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`): Supabase client publishable key
- `SUPABASE_SECRET_KEY`: Server-only service role key
- `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`: Set `"true"` only when Google OAuth is configured in Supabase
- `NEXT_PUBLIC_AUTH_APPLE_ENABLED`: Set `"true"` only when Apple OAuth is configured in Supabase
- `NEXT_PUBLIC_AUTH_LINKEDIN_ENABLED`: Set `"true"` only when LinkedIn OIDC is configured in Supabase

## Verification Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Design & Architecture Documentation

- Screen categorization (all 91 PDF pages): [`docs/design-reference/avtive-screen-inventory.md`](docs/design-reference/avtive-screen-inventory.md)
- Database schema, RLS & private storage spec: [`docs/development/database-schema-and-rls.md`](docs/development/database-schema-and-rls.md)
- Milestone 1 architecture validation & discrepancies: [`docs/development/milestone-1-architecture-validation.md`](docs/development/milestone-1-architecture-validation.md)
- Product workflow: [`docs/development/Avtive_Product_Workflow_v0.2.md`](docs/development/Avtive_Product_Workflow_v0.2.md)
- Approved folder structure: [`docs/development/folder-structure.md`](docs/development/folder-structure.md)
