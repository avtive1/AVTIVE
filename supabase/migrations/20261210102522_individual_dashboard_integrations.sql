-- Stage 5: Individual Dashboard Integrations (Smart Notes, Linked Accounts & Server-Only OAuth Token Storage)
-- Strictly additive migration preserving all existing tables, rows, and company tables untouched.

-- 1. AI & Manual Meeting Notes (Smart Notes — PDF Page 10)
create table if not exists public.meeting_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid references public.connections(id) on delete set null,
  title text not null,
  meeting_date timestamptz not null default timezone('utc', now()),
  raw_input text not null,
  structured_notes jsonb not null default '{}'::jsonb,
  provider_used text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_meeting_notes_user_date
  on public.meeting_notes (user_id, meeting_date desc);

create index if not exists idx_meeting_notes_connection_id
  on public.meeting_notes (connection_id)
  where connection_id is not null;

drop trigger if exists set_meeting_notes_updated_at on public.meeting_notes;
create trigger set_meeting_notes_updated_at
  before update on public.meeting_notes
  for each row execute function public.set_updated_at();

alter table public.meeting_notes enable row level security;

revoke all on public.meeting_notes from public, anon;
grant select, insert, update, delete on public.meeting_notes to authenticated;
grant select, insert, update, delete on public.meeting_notes to service_role;

drop policy if exists "meeting_notes_select_own" on public.meeting_notes;
create policy "meeting_notes_select_own"
  on public.meeting_notes for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "meeting_notes_insert_own" on public.meeting_notes;
create policy "meeting_notes_insert_own"
  on public.meeting_notes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "meeting_notes_update_own" on public.meeting_notes;
create policy "meeting_notes_update_own"
  on public.meeting_notes for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "meeting_notes_delete_own" on public.meeting_notes;
create policy "meeting_notes_delete_own"
  on public.meeting_notes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Verified Linked Social Accounts (Linked Accounts — PDF Page 10)
create table if not exists public.linked_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null
    check (provider in ('google', 'linkedin', 'instagram', 'facebook', 'x', 'github')),
  provider_account_id text not null,
  account_handle text,
  profile_url text,
  status text not null default 'connected'
    check (status in ('connected', 'disconnected')),
  connected_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, provider)
);

create index if not exists idx_linked_accounts_user_provider
  on public.linked_accounts (user_id, provider);

drop trigger if exists set_linked_accounts_updated_at on public.linked_accounts;
create trigger set_linked_accounts_updated_at
  before update on public.linked_accounts
  for each row execute function public.set_updated_at();

alter table public.linked_accounts enable row level security;

revoke all on public.linked_accounts from public, anon;
grant select, insert, update, delete on public.linked_accounts to authenticated;
grant select, insert, update, delete on public.linked_accounts to service_role;

drop policy if exists "linked_accounts_select_own" on public.linked_accounts;
create policy "linked_accounts_select_own"
  on public.linked_accounts for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "linked_accounts_insert_own" on public.linked_accounts;
create policy "linked_accounts_insert_own"
  on public.linked_accounts for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "linked_accounts_update_own" on public.linked_accounts;
create policy "linked_accounts_update_own"
  on public.linked_accounts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "linked_accounts_delete_own" on public.linked_accounts;
create policy "linked_accounts_delete_own"
  on public.linked_accounts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Server-Only Encrypted OAuth Tokens (ZERO grants to public, anon, or authenticated)
create table if not exists public.linked_account_secrets (
  id uuid primary key default gen_random_uuid(),
  linked_account_id uuid not null unique references public.linked_accounts(id) on delete cascade,
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  expires_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_linked_account_secrets_updated_at on public.linked_account_secrets;
create trigger set_linked_account_secrets_updated_at
  before update on public.linked_account_secrets
  for each row execute function public.set_updated_at();

alter table public.linked_account_secrets enable row level security;

revoke all on public.linked_account_secrets from public, anon, authenticated;
grant select, insert, update, delete on public.linked_account_secrets to service_role;
