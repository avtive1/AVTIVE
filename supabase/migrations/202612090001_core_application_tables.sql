-- Milestone 2A — Phase 1: Core Avtive Database Foundation
-- Review carefully before applying to any Supabase project.
-- Creates only the eight verified application tables with strict user-owned RLS.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon;
grant execute on function public.set_updated_at() to authenticated, service_role;
grant usage on schema public to authenticated, service_role;

-- 1. profiles (1:1 with auth.users via primary key id)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  title text,
  about text,
  avatar_url text,
  cover_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. contact_information (1:1 with auth.users)
create table if not exists public.contact_information (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text,
  country_code text,
  phone text,
  address text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 3. social_links (1:N user social profiles, unique per user + platform for upserts)
create table if not exists public.social_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  username text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint social_links_user_platform_key unique (user_id, platform)
);

-- 4. profile_expertise_skills (1:1 with auth.users)
create table if not exists public.profile_expertise_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  services jsonb not null default '[]'::jsonb,
  portfolio_links jsonb not null default '[]'::jsonb,
  cover_letter text,
  skills jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 5. user_settings (1:1 with auth.users)
create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  language text not null default 'en',
  subscription_theme text not null default 'basic',
  vcard_theme text not null default 'basic',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 6. company_profiles (1:1 with auth.users)
create table if not exists public.company_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  company_name text,
  website_url text,
  title text,
  description text,
  logo_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 7. company_contacts (1:1 with auth.users)
create table if not exists public.company_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text,
  country_code text,
  phone text,
  address text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 8. company_social_links (1:N company social profiles, unique per user + platform)
create table if not exists public.company_social_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  username text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint company_social_links_user_platform_key unique (user_id, platform)
);

-- Indexes for ordered 1:N reads, cascade deletes, and RLS predicates
create index if not exists social_links_user_id_created_at_idx
  on public.social_links (user_id, created_at);

create index if not exists company_social_links_user_id_created_at_idx
  on public.company_social_links (user_id, created_at);

-- updated_at triggers
drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists set_contact_information_updated_at on public.contact_information;
create trigger set_contact_information_updated_at
  before update on public.contact_information
  for each row execute function public.set_updated_at();

drop trigger if exists set_social_links_updated_at on public.social_links;
create trigger set_social_links_updated_at
  before update on public.social_links
  for each row execute function public.set_updated_at();

drop trigger if exists set_profile_expertise_skills_updated_at on public.profile_expertise_skills;
create trigger set_profile_expertise_skills_updated_at
  before update on public.profile_expertise_skills
  for each row execute function public.set_updated_at();

drop trigger if exists set_user_settings_updated_at on public.user_settings;
create trigger set_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

drop trigger if exists set_company_profiles_updated_at on public.company_profiles;
create trigger set_company_profiles_updated_at
  before update on public.company_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists set_company_contacts_updated_at on public.company_contacts;
create trigger set_company_contacts_updated_at
  before update on public.company_contacts
  for each row execute function public.set_updated_at();

drop trigger if exists set_company_social_links_updated_at on public.company_social_links;
create trigger set_company_social_links_updated_at
  before update on public.company_social_links
  for each row execute function public.set_updated_at();

-- Enable RLS across all eight user-owned tables
alter table public.profiles enable row level security;
alter table public.contact_information enable row level security;
alter table public.social_links enable row level security;
alter table public.profile_expertise_skills enable row level security;
alter table public.user_settings enable row level security;
alter table public.company_profiles enable row level security;
alter table public.company_contacts enable row level security;
alter table public.company_social_links enable row level security;

-- Least-privilege table grants (no anon access to private profile/company tables)
revoke all on public.profiles from public, anon;
revoke all on public.contact_information from public, anon;
revoke all on public.social_links from public, anon;
revoke all on public.profile_expertise_skills from public, anon;
revoke all on public.user_settings from public, anon;
revoke all on public.company_profiles from public, anon;
revoke all on public.company_contacts from public, anon;
revoke all on public.company_social_links from public, anon;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.contact_information to authenticated;
grant select, insert, update, delete on public.social_links to authenticated;
grant select, insert, update, delete on public.profile_expertise_skills to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;
grant select, insert, update, delete on public.company_profiles to authenticated;
grant select, insert, update, delete on public.company_contacts to authenticated;
grant select, insert, update, delete on public.company_social_links to authenticated;

grant all on public.profiles to service_role;
grant all on public.contact_information to service_role;
grant all on public.social_links to service_role;
grant all on public.profile_expertise_skills to service_role;
grant all on public.user_settings to service_role;
grant all on public.company_profiles to service_role;
grant all on public.company_contacts to service_role;
grant all on public.company_social_links to service_role;

-- RLS policies: profiles (owner via id)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using ((select auth.uid()) = id);

-- RLS policies: contact_information
drop policy if exists "contact_information_select_own" on public.contact_information;
create policy "contact_information_select_own"
  on public.contact_information for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "contact_information_insert_own" on public.contact_information;
create policy "contact_information_insert_own"
  on public.contact_information for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "contact_information_update_own" on public.contact_information;
create policy "contact_information_update_own"
  on public.contact_information for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "contact_information_delete_own" on public.contact_information;
create policy "contact_information_delete_own"
  on public.contact_information for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RLS policies: social_links
drop policy if exists "social_links_select_own" on public.social_links;
create policy "social_links_select_own"
  on public.social_links for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "social_links_insert_own" on public.social_links;
create policy "social_links_insert_own"
  on public.social_links for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "social_links_update_own" on public.social_links;
create policy "social_links_update_own"
  on public.social_links for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "social_links_delete_own" on public.social_links;
create policy "social_links_delete_own"
  on public.social_links for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RLS policies: profile_expertise_skills
drop policy if exists "profile_expertise_skills_select_own" on public.profile_expertise_skills;
create policy "profile_expertise_skills_select_own"
  on public.profile_expertise_skills for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "profile_expertise_skills_insert_own" on public.profile_expertise_skills;
create policy "profile_expertise_skills_insert_own"
  on public.profile_expertise_skills for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "profile_expertise_skills_update_own" on public.profile_expertise_skills;
create policy "profile_expertise_skills_update_own"
  on public.profile_expertise_skills for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "profile_expertise_skills_delete_own" on public.profile_expertise_skills;
create policy "profile_expertise_skills_delete_own"
  on public.profile_expertise_skills for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RLS policies: user_settings
drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
  on public.user_settings for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
  on public.user_settings for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
  on public.user_settings for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own"
  on public.user_settings for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RLS policies: company_profiles
drop policy if exists "company_profiles_select_own" on public.company_profiles;
create policy "company_profiles_select_own"
  on public.company_profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "company_profiles_insert_own" on public.company_profiles;
create policy "company_profiles_insert_own"
  on public.company_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "company_profiles_update_own" on public.company_profiles;
create policy "company_profiles_update_own"
  on public.company_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "company_profiles_delete_own" on public.company_profiles;
create policy "company_profiles_delete_own"
  on public.company_profiles for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RLS policies: company_contacts
drop policy if exists "company_contacts_select_own" on public.company_contacts;
create policy "company_contacts_select_own"
  on public.company_contacts for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "company_contacts_insert_own" on public.company_contacts;
create policy "company_contacts_insert_own"
  on public.company_contacts for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "company_contacts_update_own" on public.company_contacts;
create policy "company_contacts_update_own"
  on public.company_contacts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "company_contacts_delete_own" on public.company_contacts;
create policy "company_contacts_delete_own"
  on public.company_contacts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RLS policies: company_social_links
drop policy if exists "company_social_links_select_own" on public.company_social_links;
create policy "company_social_links_select_own"
  on public.company_social_links for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "company_social_links_insert_own" on public.company_social_links;
create policy "company_social_links_insert_own"
  on public.company_social_links for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "company_social_links_update_own" on public.company_social_links;
create policy "company_social_links_update_own"
  on public.company_social_links for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "company_social_links_delete_own" on public.company_social_links;
create policy "company_social_links_delete_own"
  on public.company_social_links for delete
  to authenticated
  using ((select auth.uid()) = user_id);
