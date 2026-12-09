# Avtive - Proposed Folder Structure

**Status:** Proposed baseline 0.1  
**Repository:** `avtive1/Linq-avtive-frontend`  
**Product scope:** Avtive web application only. No other product lines, future product modules or AI-generated features are added.

This structure is designed for the existing Next.js App Router + TypeScript application and the current Supabase integration. It is a target structure, not a claim that all folders already exist. Do not move every file in one large change; migrate feature by feature after the architecture and database schema are approved.

## 1. Target tree

```text
.
├── public/
│   ├── images/
│   ├── icons/
│   └── fonts/
│
├── src/
│   ├── app/                          # Routing and page composition only
│   │   ├── (public)/
│   │   │   ├── page.tsx              # Avtive landing page from Figma
│   │   │   └── p/
│   │   │       └── [slug]/
│   │   │           └── page.tsx      # Public digital profile/card
│   │   │
│   │   ├── (auth)/
│   │   │   ├── signup/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   ├── login/page.tsx
│   │   │   ├── verify-email/page.tsx
│   │   │   ├── forgot-password/page.tsx
│   │   │   ├── reset-password/page.tsx
│   │   │   └── auth/callback/route.ts
│   │   │
│   │   ├── (workspace)/
│   │   │   ├── layout.tsx            # Authenticated workspace shell
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── onboarding/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── resume/page.tsx
│   │   │   │   └── profile/page.tsx
│   │   │   ├── profile/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── contact/page.tsx
│   │   │   │   ├── social-links/page.tsx
│   │   │   │   └── expertise/page.tsx
│   │   │   ├── company/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── contact/page.tsx
│   │   │   │   └── social-links/page.tsx
│   │   │   ├── cards/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── new/page.tsx
│   │   │   │   ├── [cardId]/page.tsx
│   │   │   │   └── events/
│   │   │   │       ├── new/page.tsx
│   │   │   │       └── [eventCardId]/page.tsx
│   │   │   ├── sharing/
│   │   │   │   ├── qr-code/page.tsx
│   │   │   │   ├── badge/page.tsx
│   │   │   │   ├── email-signature/page.tsx
│   │   │   │   └── virtual-background/page.tsx
│   │   │   ├── leads/
│   │   │   │   └── follow-up/page.tsx
│   │   │   └── settings/page.tsx
│   │   │
│   │   ├── api/
│   │   │   └── auth/
│   │   │       └── forgot-password/route.ts
│   │   ├── globals.css
│   │   └── layout.tsx
│   │
│   ├── components/                   # Truly shared UI only
│   │   ├── ui/                       # shadcn/Radix primitives
│   │   └── layout/                   # Header, sidebar, shell, navigation
│   │
│   ├── features/                    # Feature-owned business and data logic
│   │   ├── auth/
│   │   │   ├── components/
│   │   │   ├── auth.queries.ts
│   │   │   ├── auth.actions.ts
│   │   │   ├── auth.schemas.ts
│   │   │   └── auth.types.ts
│   │   ├── onboarding/
│   │   │   ├── components/
│   │   │   ├── onboarding.actions.ts
│   │   │   └── onboarding.types.ts
│   │   ├── dashboard/
│   │   │   ├── components/
│   │   │   └── dashboard.queries.ts
│   │   ├── profile/
│   │   │   ├── components/
│   │   │   ├── profile.queries.ts
│   │   │   ├── profile.actions.ts
│   │   │   ├── profile.schemas.ts
│   │   │   └── profile.types.ts
│   │   ├── company/
│   │   │   ├── components/
│   │   │   ├── company.queries.ts
│   │   │   ├── company.actions.ts
│   │   │   ├── company.schemas.ts
│   │   │   └── company.types.ts
│   │   ├── cards/
│   │   │   ├── components/
│   │   │   │   ├── BasicCard.tsx
│   │   │   │   ├── StandardCard.tsx
│   │   │   │   └── CardPreview.tsx
│   │   │   ├── cards.queries.ts
│   │   │   ├── cards.actions.ts
│   │   │   ├── cards.schemas.ts
│   │   │   └── cards.types.ts
│   │   ├── sharing/
│   │   │   ├── components/
│   │   │   ├── sharing.actions.ts
│   │   │   ├── sharing.schemas.ts
│   │   │   └── sharing.types.ts
│   │   └── leads/
│   │       ├── components/
│   │       ├── leads.queries.ts
│   │       ├── leads.actions.ts
│   │       └── leads.types.ts
│   │
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts             # Browser client
│   │   │   ├── server.ts             # SSR/server client with cookies
│   │   │   └── admin.ts              # Server-only admin client
│   │   ├── env.ts                    # Environment validation/access
│   │   ├── errors.ts                 # Shared error mapping
│   │   └── utils.ts
│   │
│   └── types/
│       └── database.types.ts         # Generated from approved Supabase schema
│
├── supabase/
│   ├── config.toml
│   ├── migrations/                   # Version-controlled SQL changes
│   └── seed.sql                      # Non-production test data only
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── docs/
│   ├── architecture/
│   │   └── Avtive_System_Architecture_Document.docx
│   └── development/
│       └── folder-structure.md
│
├── .env.example
├── .gitignore
├── components.json
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── package-lock.json
└── tsconfig.json
```

> `cards/events` is included because event/attendee-card screens appear in the Figma file. Its data model and exact workflow must be confirmed before implementation. The `leads` module is present in the starter code but its data and delivery behavior also need confirmation.

## 2. What belongs where

| Location | Responsibility | Must not contain |
|---|---|---|
| `src/app` | Route definitions, layouts, loading/error boundaries and page composition. | Large forms, repeated database queries or business rules. |
| `src/components/ui` | Reusable buttons, inputs, dialogs, labels and primitives. | Avtive-specific business workflows. |
| `src/components/layout` | Shared header, sidebar, navigation and workspace shell. | Database schema or feature-specific business rules. |
| `src/features/<feature>` | Feature components, types, validation and data operations for that feature. | Cross-feature copies of the same logic. |
| `src/lib/supabase` | Shared browser, server and admin clients. | Feature-specific queries. |
| `src/types` | Generated/shared types that cross feature boundaries. | Unverified hand-written copies of the database schema. |
| `supabase/migrations` | SQL migrations, RLS, indexes and constraints. | Manual production-only changes that are not committed. |
| `tests` | Unit, integration and browser-level tests. | Production source code. |

## 3. Rules for clean code

1. **Keep pages thin.** A `page.tsx` should load the route, compose feature components and pass data. Move complex UI and logic into the relevant feature.
2. **One source of truth for Supabase clients.** Import the browser client in client code, the SSR client in server code and the admin client only in server-only code.
3. **No raw database calls inside presentational components.** Queries and mutations belong in the feature that owns the data.
4. **Server-only secrets stay on the server.** Never import `admin.ts` into a Client Component and never expose the service-role key through `NEXT_PUBLIC_*` variables.
5. **RLS is mandatory.** Every user-owned table must have tested policies. Hiding a button is not authorization.
6. **Validate at the boundary.** Validate form and API input before writing to the database. Keep client and server rules aligned.
7. **Do not overbuild.** Do not add Redux, microservices, queues, a second API server or extra UI libraries unless a real requirement needs them.
8. **Reuse the approved design.** Do not add copy, AI content, screens or behavior that is not in the approved Figma/product requirements.
9. **Use clear names.** Prefer `profile.actions.ts`, `profile.queries.ts`, `profile.schemas.ts` and `profile.types.ts`; avoid vague names such as `helpers2.ts`.
10. **Test critical journeys.** Registration/login, profile save, company save, card selection, public sharing and event-card download require tests before release.

## 4. Proposed route ownership

| Route group | Feature owner | Access |
|---|---|---|
| `(public)` | Public website and public card view | Anonymous; only explicitly public data |
| `(auth)` | Authentication and recovery | Anonymous, with redirect for an existing session where appropriate |
| `(workspace)` | Dashboard, onboarding, profile, company, cards, sharing and leads | Authenticated user; user/organization authorization required |
| `api` | Server-only operations and callbacks | Per-route authentication and validation |

Route groups are organizational; their names in parentheses do not appear in the URL.

## 5. Existing code migration order

1. Confirm the live Supabase schema, storage buckets, auth settings and RLS policies. Add migrations and generated database types.
2. Centralize environment access and Supabase browser/server/admin clients. Remove the separate hard-coded project configuration in the registration page.
3. Make the public/auth/workspace route groups and a single protected workspace layout. Keep URL changes deliberate and add redirects where current links must remain compatible.
4. Move profile and company queries/mutations from large page components into their feature modules. Preserve UI behavior while moving code.
5. Move card templates and preview into `features/cards`; make preview and saved data use the same card model.
6. Connect QR/NFC destinations to a real public profile route and persisted visibility rules.
7. Confirm the event-attendee-card workflow and lead follow-up behavior, then implement persistence/provider calls only for approved requirements.
8. Add tests and deployment environments before calling the feature set production-ready.

## 6. Items that must not be treated as complete yet

- Public landing page: Figma shows it; the current root route redirects to `/signup`.
- Public profile URL and visibility controls: not verified in the repository.
- Event/attendee card database and download workflow: design evidence exists; backend evidence does not.
- QR code: the current page uses a sample/fixed profile URL and local visual options.
- Badge, email signature and virtual background: screens exist, but end-to-end persistence/export has not been established.
- Leads/follow-up: form state exists; lead storage and message delivery provider are not established.
- Team roles and invitations: “My Team” selection exists, but membership and permissions are not defined.
- Automated tests and SQL migrations: not found in the inspected repository tree.
