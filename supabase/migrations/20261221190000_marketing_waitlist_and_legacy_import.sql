-- Avtive Marketing Waitlist & Legacy Data Import Audit Tables (Forward-Only Additive Migration #18)
--
-- Security & Data Integrity Design:
--   1. Strictly separates marketing waitlist leads from `auth.users`, `profiles`,
--      `connections`, and workspace `lead_submissions`.
--   2. Never automatically grants authentication or creates application accounts.
--   3. Protects all PII by enabling RLS, revoking ALL privileges from `public`,
--      `anon`, and `authenticated`, and allowing server-only `service_role` access.
--   4. Supports idempotent legacy imports via `(source_system, legacy_source_id)`
--      and normalized `email_normalized` / `phone_normalized` unique indexes while
--      preserving original values, timestamps, and raw legacy payloads.
--   5. Tracks every dry-run / commit import in `public.legacy_import_runs` with
--      `import_run_id` linkage for full auditability and clean rollback.

-- ============================================================================
-- 1. `public.legacy_import_runs` — Audit log for controlled legacy data imports
-- ============================================================================
create table if not exists public.legacy_import_runs (
  id uuid primary key default gen_random_uuid(),
  source_format text not null
    check (source_format in ('csv', 'json', 'ndjson', 'firestore_json', 'sql')),
  source_filename text not null,
  source_sha256 text not null,
  mode text not null
    check (mode in ('dry_run', 'commit')),
  status text not null default 'completed'
    check (status in ('completed', 'failed', 'rolled_back')),
  total_rows integer not null default 0 check (total_rows >= 0),
  created_count integer not null default 0 check (created_count >= 0),
  updated_count integer not null default 0 check (updated_count >= 0),
  skipped_count integer not null default 0 check (skipped_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  error_summary jsonb not null default '[]'::jsonb,
  initiated_by text not null default 'cli',
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_legacy_import_runs_created_at
  on public.legacy_import_runs (created_at desc);

drop trigger if exists set_legacy_import_runs_updated_at on public.legacy_import_runs;
create trigger set_legacy_import_runs_updated_at
  before update on public.legacy_import_runs
  for each row execute function public.set_updated_at();

alter table public.legacy_import_runs enable row level security;

revoke all on table public.legacy_import_runs from public, anon, authenticated;
grant select, insert, update, delete on table public.legacy_import_runs to service_role;

-- ============================================================================
-- 2. `public.marketing_waitlist_leads` — Isolated marketing & legacy waitlist store
-- ============================================================================
create table if not exists public.marketing_waitlist_leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  email_normalized text not null,
  phone text,
  phone_normalized text,
  role text,
  source_system text not null default 'web_marketing'
    check (
      source_system in (
        'web_marketing',
        'legacy_firebase_export',
        'legacy_csv_export',
        'legacy_json_export',
        'legacy_sql_export'
      )
    ),
  legacy_source_id text,
  consent_source text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  ref_code text,
  is_subscribed boolean not null default true,
  unsubscribe_reason text,
  unsubscribed_at timestamptz,
  unsubscribe_token_hash text,
  legacy_raw_payload jsonb not null default '{}'::jsonb,
  legacy_created_at timestamptz,
  import_run_id uuid references public.legacy_import_runs(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Enforce unique normalized email (prevents duplicate waitlist signups & imports)
create unique index if not exists uq_marketing_waitlist_email_normalized
  on public.marketing_waitlist_leads (email_normalized);

-- Enforce unique normalized phone when non-empty
create unique index if not exists uq_marketing_waitlist_phone_normalized
  on public.marketing_waitlist_leads (phone_normalized)
  where phone_normalized is not null and phone_normalized <> '';

-- Idempotent legacy record tracking by source system + original legacy ID
create unique index if not exists uq_marketing_waitlist_legacy_source
  on public.marketing_waitlist_leads (source_system, legacy_source_id)
  where legacy_source_id is not null and legacy_source_id <> '';

-- Fast lookup for hashed unsubscribe tokens (never stores plaintext token)
create unique index if not exists uq_marketing_waitlist_unsubscribe_token_hash
  on public.marketing_waitlist_leads (unsubscribe_token_hash)
  where unsubscribe_token_hash is not null;

-- Operational lookup & FK indexes
create index if not exists idx_marketing_waitlist_created_at
  on public.marketing_waitlist_leads (created_at desc);

create index if not exists idx_marketing_waitlist_import_run_id
  on public.marketing_waitlist_leads (import_run_id)
  where import_run_id is not null;

create index if not exists idx_marketing_waitlist_legacy_source_id
  on public.marketing_waitlist_leads (legacy_source_id)
  where legacy_source_id is not null and legacy_source_id <> '';

drop trigger if exists set_marketing_waitlist_leads_updated_at on public.marketing_waitlist_leads;
create trigger set_marketing_waitlist_leads_updated_at
  before update on public.marketing_waitlist_leads
  for each row execute function public.set_updated_at();

alter table public.marketing_waitlist_leads enable row level security;

revoke all on table public.marketing_waitlist_leads from public, anon, authenticated;
grant select, insert, update, delete on table public.marketing_waitlist_leads to service_role;
