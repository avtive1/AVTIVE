-- Stage 3: Individual Sharing Configuration (QR Code, Event Badge, Virtual Background, Email Signature)
-- Strictly additive migration with strict user-owned RLS.

create table if not exists public.sharing_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,

  -- Generate QR Code (PDF Page 14)
  qr_color text not null default '#111827'
    check (qr_color ~ '^#[0-9A-Fa-f]{6}$'),
  qr_style text not null default 'square'
    check (qr_style in ('square', 'rounded', 'circle')),
  qr_logo_url text,

  -- Create Event Badge (PDF Pages 27, 29, 43)
  badge_type text not null default 'badge'
    check (badge_type in ('badge', 'name_tag', 'square')),
  badge_fields jsonb not null default '{
    "profilePhoto": true,
    "name": true,
    "jobTitle": true,
    "company": true,
    "location": true,
    "qrCodeLogo": true,
    "qrCode": true,
    "socialMedia": false,
    "callToAction": true
  }'::jsonb,
  badge_cta text not null default 'Scan to connect',

  -- Virtual Background (PDF Pages 37, 46)
  vb_color text not null default '#335CFF'
    check (vb_color ~ '^#[0-9A-Fa-f]{6}$'),
  vb_fields jsonb not null default '{
    "condensedView": true,
    "qrCode": true,
    "name": true,
    "jobTitle": true,
    "location": true,
    "company": true,
    "qrCodeLogo": true
  }'::jsonb,
  vb_source text not null default 'library'
    check (vb_source in ('library', 'upload')),
  vb_image_url text not null default '/images/virtual-backgrounds/bg-1.png',

  -- Email Signature (PDF Page 50)
  sig_avatar_url text,
  sig_banner_url text,
  sig_link_url text,
  sig_fields jsonb not null default '{
    "name": true,
    "jobTitle": true,
    "company": true,
    "phoneNumber": true,
    "location": false,
    "includeQrCode": false,
    "website": false,
    "socialMedia": false
  }'::jsonb,
  sig_disclaimer text not null default '',

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_sharing_configs_updated_at on public.sharing_configs;
create trigger set_sharing_configs_updated_at
  before update on public.sharing_configs
  for each row execute function public.set_updated_at();

alter table public.sharing_configs enable row level security;

revoke all on public.sharing_configs from public, anon;
grant select, insert, update, delete on public.sharing_configs to authenticated;

drop policy if exists "sharing_configs_select_own" on public.sharing_configs;
create policy "sharing_configs_select_own"
  on public.sharing_configs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "sharing_configs_insert_own" on public.sharing_configs;
create policy "sharing_configs_insert_own"
  on public.sharing_configs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "sharing_configs_update_own" on public.sharing_configs;
create policy "sharing_configs_update_own"
  on public.sharing_configs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "sharing_configs_delete_own" on public.sharing_configs;
create policy "sharing_configs_delete_own"
  on public.sharing_configs for delete
  to authenticated
  using ((select auth.uid()) = user_id);
