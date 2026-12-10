-- Stage 2: Individual User Profile Extensions, Server-Enforced Entitlements & Public Card RPC
-- Strictly additive migration preserving all existing rows and company tables untouched.

-- 1. Extend public.profiles for individual public digital card fields
alter table public.profiles
  add column if not exists username_slug text,
  add column if not exists is_public boolean not null default true,
  add column if not exists organization text,
  add column if not exists location text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_username_slug_format'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_username_slug_format
      check (
        username_slug is null
        or username_slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'
      );
  end if;
end
$$;

create unique index if not exists idx_profiles_username_slug_lower
  on public.profiles (lower(username_slug))
  where username_slug is not null;

-- Backfill missing slugs deterministically and safely for existing profiles
update public.profiles
set username_slug = left(
  coalesce(
    nullif(
      trim(both '-' from regexp_replace(lower(coalesce(name, '')), '[^a-z0-9]+', '-', 'g')),
      ''
    ),
    'member'
  ),
  40
) || '-' || substr(replace(id::text, '-', ''), 1, 6)
where username_slug is null;

-- 2. Extend public.contact_information for multiple emails/phones and website
alter table public.contact_information
  add column if not exists additional_emails jsonb not null default '[]'::jsonb,
  add column if not exists additional_phones jsonb not null default '[]'::jsonb,
  add column if not exists website text;

-- 3. Extend public.user_settings for reminder preferences (user-editable)
alter table public.user_settings
  add column if not exists pending_connection_reminder_enabled boolean not null default true,
  add column if not exists pending_connection_reminder_delay_minutes integer not null default 30;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_settings_reminder_delay_bounds'
      and conrelid = 'public.user_settings'::regclass
  ) then
    alter table public.user_settings
      add constraint user_settings_reminder_delay_bounds
      check (pending_connection_reminder_delay_minutes between 5 and 10080);
  end if;
end
$$;

-- 4. Server-managed subscription entitlements (read-only for authenticated users; no client writes)
create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tier text not null default 'basic'
    check (tier in ('basic', 'standard', 'premium', 'platinum')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_user_entitlements_updated_at on public.user_entitlements;
create trigger set_user_entitlements_updated_at
  before update on public.user_entitlements
  for each row execute function public.set_updated_at();

alter table public.user_entitlements enable row level security;

revoke all on public.user_entitlements from public, anon, authenticated;
grant select on public.user_entitlements to authenticated;
grant select, insert, update, delete on public.user_entitlements to service_role;

drop policy if exists "user_entitlements_select_own" on public.user_entitlements;
create policy "user_entitlements_select_own"
  on public.user_entitlements for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. Database-enforced subscription & theme lock trigger on public.user_settings
create or replace function public.enforce_subscription_entitlement()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_allowed_tier text := 'basic';
  v_allowed_rank integer := 1;
  v_requested_sub_rank integer;
  v_requested_card_rank integer;
begin
  select coalesce(ue.tier, 'basic')
  into v_allowed_tier
  from public.user_entitlements ue
  where ue.user_id = new.user_id;

  v_allowed_rank := case lower(coalesce(v_allowed_tier, 'basic'))
    when 'basic' then 1
    when 'standard' then 2
    when 'premium' then 3
    when 'platinum' then 4
    else 1
  end;

  v_requested_sub_rank := case lower(coalesce(new.subscription_theme, 'basic'))
    when 'basic' then 1
    when 'standard' then 2
    when 'premium' then 3
    when 'platinum' then 4
    else null
  end;

  if v_requested_sub_rank is null then
    raise exception 'Invalid subscription_theme value: %', new.subscription_theme
      using errcode = '22023';
  end if;

  v_requested_card_rank := case lower(coalesce(new.vcard_theme, 'basic'))
    when 'basic' then 1
    when 'basic-classic' then 1
    when 'basic-teal' then 1
    when 'standard' then 2
    when 'standard-skyline' then 2
    when 'premium' then 3
    when 'premium-gold' then 3
    when 'platinum' then 4
    when 'platinum-executive' then 4
    else null
  end;

  if v_requested_card_rank is null then
    raise exception 'Invalid vcard_theme value: %', new.vcard_theme
      using errcode = '22023';
  end if;

  if v_requested_sub_rank > v_allowed_rank or v_requested_card_rank > v_allowed_rank then
    raise exception 'Selected theme requires an upgraded subscription entitlement.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_subscription_entitlement() from public, anon;
grant execute on function public.enforce_subscription_entitlement() to authenticated, service_role;

drop trigger if exists enforce_user_settings_entitlement on public.user_settings;
create trigger enforce_user_settings_entitlement
  before insert or update on public.user_settings
  for each row execute function public.enforce_subscription_entitlement();

-- 6. Column-allowlisted read-only public digital card lookup RPC (protects private tables from anon reads)
create or replace function public.get_public_card(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'username_slug', p.username_slug,
    'name', p.name,
    'title', p.title,
    'organization', coalesce(nullif(trim(p.organization), ''), nullif(trim(cp.company_name), '')),
    'location', p.location,
    'about', p.about,
    'avatar_url', p.avatar_url,
    'cover_url', p.cover_url,
    'vcard_theme', coalesce(us.vcard_theme, 'basic'),
    'contact', jsonb_build_object(
      'email', ci.email,
      'country_code', ci.country_code,
      'phone', ci.phone,
      'address', ci.address,
      'website', coalesce(nullif(trim(ci.website), ''), nullif(trim(cp.website_url), '')),
      'additional_emails', coalesce(ci.additional_emails, '[]'::jsonb),
      'additional_phones', coalesce(ci.additional_phones, '[]'::jsonb)
    ),
    'social_links', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('platform', sl.platform, 'username', sl.username)
          order by sl.created_at asc
        )
        from public.social_links sl
        where sl.user_id = p.id
      ),
      '[]'::jsonb
    ),
    'expertise', jsonb_build_object(
      'services', coalesce(pe.services, '[]'::jsonb),
      'skills', coalesce(pe.skills, '[]'::jsonb),
      'portfolio_links', coalesce(pe.portfolio_links, '[]'::jsonb),
      'cover_letter', pe.cover_letter
    )
  )
  from public.profiles p
  left join public.company_profiles cp on cp.user_id = p.id
  left join public.user_settings us on us.user_id = p.id
  left join public.contact_information ci on ci.user_id = p.id
  left join public.profile_expertise_skills pe on pe.user_id = p.id
  where p.is_public = true
    and p.username_slug is not null
    and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
  limit 1;
$$;

revoke all on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated, service_role;
