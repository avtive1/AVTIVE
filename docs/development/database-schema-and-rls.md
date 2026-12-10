# Avtive Database Schema, RLS & Storage Architecture

Verified schema specification aligning `docs/architecture/Avtive_System_Architecture_Document.pdf` (`AVT-ARCH-001`), existing queries in `src/features/`, reusable starter queries (`AVTIVE_STARTER_BACKUP`), and the SQL migrations under `supabase/migrations/`.

## 1. Migration Files (Pending Owner Approval & Application)

1. `supabase/migrations/202612090001_core_application_tables.sql`
2. `supabase/migrations/202612090002_private_resumes_storage.sql`

> **Execution Status:** Migrations have been authored, audited, and validated in unit tests, **not applied** automatically to the live Supabase project (`https://qjcrakuoeuwczqklinba.supabase.co`). Apply them via the verified Supabase CLI workflow below once reviewed.

### Verified Supabase CLI v3.5.0 Migration Commands

In Supabase CLI v3.5.0 (`npx supabase@latest`), `db push` targets local Docker unless `--remote` is explicitly passed:

```bash
npx supabase@latest login
npx supabase@latest link --project-ref qjcrakuoeuwczqklinba
npx supabase@latest migration list --remote
npx supabase@latest db push --remote --dry-run
npx supabase@latest db push --remote
```

## 2. Core Application Tables (8 Verified Tables)

| Table | Primary Key | Owner FK (`auth.users(id)`) | Unique Constraints | Key Columns |
|---|---|---|---|---|
| `public.profiles` | `id uuid` (`references auth.users(id)`) | `id` (`on delete cascade`) | PK on `id` | `name`, `title`, `about`, `avatar_url`, `cover_url`, `created_at`, `updated_at` |
| `public.contact_information` | `id uuid` | `user_id` (`on delete cascade`) | `unique (user_id)` | `email`, `country_code`, `phone`, `address`, `created_at`, `updated_at` |
| `public.social_links` | `id uuid` | `user_id` (`on delete cascade`) | `unique (user_id, platform)` | `platform`, `username`, `created_at`, `updated_at` |
| `public.profile_expertise_skills` | `id uuid` | `user_id` (`on delete cascade`) | `unique (user_id)` | `services` (`jsonb`), `portfolio_links` (`jsonb`), `cover_letter`, `skills` (`jsonb`), `created_at`, `updated_at` |
| `public.user_settings` | `id uuid` | `user_id` (`on delete cascade`) | `unique (user_id)` | `language`, `subscription_theme`, `vcard_theme`, `created_at`, `updated_at` |
| `public.company_profiles` | `id uuid` | `user_id` (`on delete cascade`) | `unique (user_id)` | `company_name`, `website_url`, `title`, `description`, `logo_url`, `created_at`, `updated_at` |
| `public.company_contacts` | `id uuid` | `user_id` (`on delete cascade`) | `unique (user_id)` | `email`, `country_code`, `phone`, `address`, `created_at`, `updated_at` |
| `public.company_social_links` | `id uuid` | `user_id` (`on delete cascade`) | `unique (user_id, platform)` | `platform`, `username`, `created_at`, `updated_at` |

### Indexes & Triggers

- `public.social_links (user_id, created_at)` and `public.company_social_links (user_id, created_at)` optimize ordered fetches, RLS checks, and cascade deletes.
- Unique constraints on `user_id` in the five 1:1 tables provide index coverage for queries, upserts (`onConflict: "user_id"`), and RLS policies.
- `public.set_updated_at()` (`security invoker`, `set search_path = ''`) keeps `updated_at` current on every `UPDATE`.

### Security & Row-Level Security (RLS)

- `ROW LEVEL SECURITY` is enabled on all eight tables.
- Privileges for `public` and `anon` are revoked (`grant usage on schema public to authenticated, service_role;`); only `authenticated` (plus `service_role` server admin) holds `SELECT, INSERT, UPDATE, DELETE` grants.
- Every table defines separate `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies for `to authenticated`, evaluating `(select auth.uid()) = id` (for `profiles`) or `(select auth.uid()) = user_id` (for the remaining seven tables) with both `USING` and `WITH CHECK` clauses on `UPDATE`.
- Deleting an auth user in `auth.users` cascades automatically across all eight user-owned tables via `on delete cascade`. *(Storage objects under `resumes/<user_id>/...` require explicit Storage API deletion on account removal in a future deletion endpoint.)*

## 3. Private Storage (`resumes` Bucket)

- **Bucket:** `resumes` (`public = false`, `file_size_limit = 10485760` [10 MB]).
- **Allowed MIME types:** `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`.
- **Object Path Convention:** `<auth.uid()>/<timestamp>-<sanitized-filename>`
- **Storage Policies:** `SELECT`, `INSERT`, `UPDATE`, `DELETE` for `to authenticated` only when `bucket_id = 'resumes'`, `array_length(storage.foldername(name), 1) = 1`, and `(storage.foldername(name))[1] = ((select auth.uid())::text)`. Public URLs are never generated.

## 4. Resume Extraction Field Mapping Coverage

| Extracted Resume Field | Mapped Database Destination | Notes |
|---|---|---|
| Full Name | `profiles.name` (+ `auth.user_metadata.full_name`) | Confirmed by user before save |
| Job Title / Headline | `profiles.title` & `company_profiles.title` | Synced cleanly across user & company card |
| Organization | `company_profiles.company_name` | Verified in Step 3 (`Where do you work?`) |
| Email | `contact_information.email` | Saved only when reviewed & confirmed |
| Phone (+ Country Code) | `contact_information.phone` / `country_code` | Splits explicit `+<code>` prefix conservatively |
| Website | `company_profiles.website_url` | Verified non-social HTTP/HTTPS URL |
| About / Summary | `profiles.about` | Extracted only from explicit summary section |
| Skills | `profile_expertise_skills.skills` | Stored as `[{ id, name, featured }]` |
| Services | `profile_expertise_skills.services` | Stored as `string[]` |
| Social Links | `social_links` (`platform`, `username`) | `upsert` on `(user_id, platform)` |
| Portfolio Links | `profile_expertise_skills.portfolio_links` | Stored as `[{ id, platform, username }]` |

### Out-of-Scope Schema Gaps

No tables exist yet in the approved 8-table baseline for referral codes, connection/meeting analytics, leads, or public card visibility/slug settings (including future `public` card read policies). Those remain deferred to subsequent approved milestones.
