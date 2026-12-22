# Avtive Marketing Website + Main Application Integration Plan

- **Main App Repository:** `https://github.com/avtive1/AVTIVE.git` (`main` @ `87a718074dd7dd2e594a8f0c8c43d37f6118d2ba`)
- **Marketing Repository Audited:** `https://github.com/devarsl/avtive.git` (`main` @ `942592958b10024751549f16b374a71d55948bd6`)
- **Integration Branch:** `feat/integrate-marketing-website-and-legacy-migration`
- **Current Vercel Production (`avtives-projects/avtive`):** `prj_11UFelVUuYmqoJ5S22F04ugIkbb2` (`avtive-rho.vercel.app` only; `www.avtive.app` currently served separately on Vercel outside `avtives-projects`)

## 1. Key Audit Findings & Conflict Resolution

1. **Framework Parity:** Both projects run Next.js App Router + React 19 + TypeScript + Tailwind CSS v4. Marketing components migrate directly into `src/features/marketing/` inside Next.js 16.2.7 with zero iframes and zero duplicate frontend frameworks.
2. **Minimal Dependencies:** Install only `framer-motion`, `canvas-confetti`, and `@types/canvas-confetti`. Exclude `firebase`, `nodemailer`, `handlebars`, `axios`, `three`, and `@react-three/*` (unused or superseded by Supabase + Resend).
3. **Zero Style / Asset Collisions:**
   - All marketing static assets (`hero/`, `features/`, `howitworks/`, `launching/`, `betaaccess/`, `animate-icons/`, `social/`, `newsletter/`, `earlyaccess/`, `fonts/Lufga*.ttf`, root logos) copy into `public/` with zero collisions against existing `public/images/*`.
   - Marketing heading font (`Lufga`) and palette overrides (`--color-graphite`, `--color-deepblue`, `--color-mintgreen`, `--color-lightgray`, `--breakpoint-3xl`) are scoped to `.avtive-marketing` so the main app's `#335CFF` and `Inter` stay untouched.
   - Add `src/components/ui/accordion.tsx` using the already-installed unified `radix-ui` package.
4. **Hostname-Aware Domain & Route Architecture:**
   - **Marketing Host (`www.avtive.app`, `avtive.app`, or configurable `MARKETING_HOSTNAMES`):**
     - `/` internally rewrites in `src/proxy.ts` to `/marketing` (full original landing page).
     - `/beta-access`, `/unsubscribe`, and `/api/marketing/*` serve directly.
     - Application routes (`/login`, `/signup`, `/register`, `/dashboard`, `/onboarding`, etc.) 307-redirect safely to canonical App Origin (`NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_SITE_URL`) preserving safe query params (`next`, `source`, `utm_*`, `accountType`, `email`).
   - **App & Preview Hosts (`app.avtive.app`, `avtive-rho.vercel.app`, `*.vercel.app`, `localhost`):**
     - `/` continues serving the existing **Welcome Back** screen (`AccountTypeEntry`) unchanged.
     - `/marketing`, `/beta-access`, and `/unsubscribe` remain directly accessible for preview and QA verification.
5. **Central Authentication & Attribution:**
   - Marketing `Create Account` / `Get Started` CTAs route to Main App `/register` (preserving safe `source` & `utm_*` attribution params and keeping `/signup` Team/Self selection accessible).
   - Marketing `Login` routes to Main App `/login` (preserving safe `source` & `utm_*` params).
   - Existing `Join Waitlist` modal and `/beta-access` remain functional and strictly separate from `auth.users` / authenticated accounts.
6. **Hardened Waitlist Backend & Legacy Data Migration Readiness:**
   - Replace browser-side Firestore `Users` access and Gmail SMTP with hardened server-side routes (`/api/marketing/waitlist`, `/api/marketing/unsubscribe`, plus backward-compatible `/api/unsubscribe`) backed by additive **Migration #18** (`public.marketing_waitlist_leads` & `public.legacy_import_runs`, RLS-locked to `service_role`, **not pushed to production without approval**) and existing Resend email delivery (`src/lib/providers/email.ts`).
   - Provide dry-run-first legacy importer (`src/features/marketing/legacy-import.ts` + `scripts/import-legacy-data.mjs`) and mapping/report docs (`docs/migration/LEGACY_DATA_MAPPING.md`, `docs/migration/LEGACY_DATA_IMPORT_REPORT.md`) ready for the developer's real export.
