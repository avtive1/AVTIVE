# Avtive Database Schema, RLS & Storage Architecture

Verified schema specification aligning `docs/architecture/Avtive_System_Architecture_Document.pdf` (`AVT-ARCH-001`), existing queries in `src/features/`, and all versioned SQL migrations under `supabase/migrations/` for the connected Supabase project (`https://qjcrakuoeuwczqklinba.supabase.co`).

## 1. Versioned Migration Inventory

| # | Migration File | Remote Status | Summary |
|---|---|---|---|
| 1 | `202612090001_core_application_tables.sql` | **Applied & Verified Remotely** | 8 core tables (`profiles`, `contact_information`, `social_links`, `profile_expertise_skills`, `user_settings`, `company_profiles`, `company_contacts`, `company_social_links`) + owner RLS |
| 2 | `202612090002_private_resumes_storage.sql` | **Applied & Verified Remotely** | Private `resumes` Storage bucket (10 MB, PDF/DOCX/TXT) + `<auth.uid()>/...` RLS |
| 3 | `20261210083524_individual_profile_and_entitlements.sql` | **Applied & Verified Remotely** | Additive columns on `profiles`, `contact_information`, `user_settings`; server-managed `user_entitlements`; DB trigger `enforce_subscription_entitlement()`; column-allowlisted `get_public_card(p_slug)` RPC |
| 4 | `20261210083722_individual_media_storage.sql` | **Applied & Verified Remotely** | `profile-media` bucket (5 MB, JPEG/PNG/WebP only — no SVG, public read / owner write) and private `card-scans` bucket (10 MB, owner-only RLS) |
| 5 | `20261210091749_individual_sharing_configs.sql` | **Applied & Verified Remotely** | `sharing_configs` (1:1 per user) for QR code, Event Badge, Virtual Background, and Email Signature presets |
| 6 | `20261210093507_individual_leads_connections_scheduler.sql` | **Applied & Verified Remotely** | `connections`, `lead_capture_configs`, `lead_submissions`, `follow_up_configs`, `reminders`, `scheduled_jobs`, `notifications`, server-only `public_rate_limits`; cancellation triggers; `submit_public_lead`, `get_connection_invite_summary`, `respond_to_connection`, and updated `get_public_card` RPCs |
| 7 | `20261210102522_individual_dashboard_integrations.sql` | **Applied & Verified Remotely** | `meeting_notes`, `linked_accounts`, and server-only `linked_account_secrets` (zero client grants) |
| 8 | `20261212074436_card_scan_matching_and_handle.sql` | **Authored & Dry-Run Verified (Pending Approval)** | Additive `connections.contact_handle`, `normalize_phone_for_match` helper + functional indexes on `contact_information`, and authenticated rate-limited `match_public_profile_from_card` RPC |

### Verified Supabase CLI Commands (Dry-Run First)

```bash
.\node_modules\.bin\supabase.cmd migration list --remote
"" | .\node_modules\.bin\supabase.cmd db push --remote --dry-run
# Run only after explicit owner review & approval:
"" | .\node_modules\.bin\supabase.cmd db push --remote
```

## 2. Database Tables, Ownership & RLS Matrix

Every table enables `ROW LEVEL SECURITY` (`alter table ... enable row level security`). Direct `public` and `anon` privileges are revoked across all tables.

| Table | Ownership Scope | Client Grants | Security Notes |
|---|---|---|---|
| `profiles` | `id = auth.uid()` | `authenticated` CRUD | Public card reads only via `get_public_card(p_slug)` RPC when `is_public = true` |
| `contact_information` | `user_id = auth.uid()` | `authenticated` CRUD | Extended with `website`, `additional_emails`, `additional_phones` |
| `social_links` | `user_id = auth.uid()` | `authenticated` CRUD | Unique `(user_id, platform)` |
| `profile_expertise_skills` | `user_id = auth.uid()` | `authenticated` CRUD | Services, skills, portfolio links, cover letter |
| `user_settings` | `user_id = auth.uid()` | `authenticated` CRUD | DB trigger `enforce_subscription_entitlement()` blocks locked tiers (`42501`) |
| `user_entitlements` | `user_id = auth.uid()` | `authenticated` **SELECT ONLY** | Server-managed (`service_role` writes only) |
| `company_profiles`, `company_contacts`, `company_social_links` | `user_id = auth.uid()` | `authenticated` CRUD | Preserved untouched per Individual User scope |
| `sharing_configs` | `user_id = auth.uid()` | `authenticated` CRUD | Checked hex colors, QR/badge enums, 1:1 per user |
| `connections` | `user_id = auth.uid()` | `authenticated` CRUD | Partial unique `(user_id, dedupe_key)` for card scan dedup; additive nullable `contact_handle` (migration #8); trigger cancels pending reminders on status change |
| `lead_capture_configs` | `user_id = auth.uid()` | `authenticated` CRUD | Public visitor form fields exposed selectively via `get_public_card` |
| `lead_submissions` | `owner_user_id = auth.uid()` | `authenticated` CRUD | Unique `(owner_user_id, client_submission_id)` for offline sync dedup; opt-out trigger cancels pending follow-ups |
| `follow_up_configs` | `user_id = auth.uid()` | `authenticated` CRUD | Private message & email templates, delays, and toggles |
| `reminders` | `user_id = auth.uid()` | `authenticated` CRUD | Unique active pending-connection reminder partial index prevents duplicates |
| `scheduled_jobs` | `user_id = auth.uid()` | `authenticated` CRUD | Unique `idempotency_key`; partial index on due `pending` jobs for `/api/cron/process-jobs` |
| `notifications` | `user_id = auth.uid()` | `authenticated` CRUD | In-app notification bell records |
| `public_rate_limits` | Server-only | **NONE** (`service_role` only) | Used strictly inside `SECURITY DEFINER` `submit_public_lead` RPC |
| `meeting_notes` | `user_id = auth.uid()` | `authenticated` CRUD | Private Smart Notes tied optionally to `connections(id)` |
| `linked_accounts` | `user_id = auth.uid()` | `authenticated` CRUD | Verified OAuth accounts (`unique (user_id, provider)`) |
| `linked_account_secrets` | Server-only | **NONE** (`service_role` only) | AES-256-GCM encrypted OAuth access/refresh tokens; cascade delete on disconnect |

## 3. Storage Buckets & Policies

| Bucket | Public Read | Size Limit | Allowed MIME Types | RLS Path Isolation |
|---|---|---|---|---|
| `resumes` | `false` (Private) | 10 MB | `application/pdf`, DOCX, `text/plain` | `array_length(storage.foldername(name), 1) = 1` and `(storage.foldername(name))[1] = auth.uid()::text` |
| `profile-media` | `true` (Public card assets) | 5 MB | `image/jpeg`, `image/png`, `image/webp` *(SVG disallowed)* | Public `SELECT`; owner-only `INSERT`/`UPDATE`/`DELETE` under `<auth.uid()>/...` |
| `card-scans` | `false` (Private) | 10 MB | `image/jpeg`, `image/png`, `image/webp` | Strict owner-only `SELECT`/`INSERT`/`UPDATE`/`DELETE` under `<auth.uid()>/...` |

## 4. Security-Definer Public RPCs (`set search_path = ''`)

- `public.get_public_card(p_slug text)`: Returns only whitelisted public card + `lead_capture` fields when `profiles.is_public = true`. Never returns `user_id`, private settings, follow-up templates, or connections.
- `public.submit_public_lead(...)`: Enforces sliding-window IP+slug rate limiting (`10 / 15 min`), offline idempotency deduplication, pending connection creation, owner notification, and conditional follow-up + pending-reminder scheduling atomically.
- `public.get_connection_invite_summary(p_token_hash text)` & `public.respond_to_connection(p_token_hash text, p_decision text)`: Allows a visitor holding the unhashed `/c/[token]` link to explicitly Accept or Reject a connection without granting anonymous table access.
- `public.match_public_profile_from_card(p_avtive_slug text, p_email text, p_phone text)` *(migration #8, pending approval)*: Granted strictly to `authenticated, service_role` (revoked from `public, anon`). Enforces `auth.uid()` check, per-user anti-enumeration sliding-window rate limiting (`30 / 15 min` via `public_rate_limits`), caller exclusion (`p.id <> auth.uid()`), `profiles.is_public = true`, exact identifier priority (explicit Avtive slug -> normalized email -> normalized phone+country_code), and returns only allowlisted public profile fields (`name`, `title`, `organization`, `usernameSlug`, `profileUrl`, `avatarUrl`).
