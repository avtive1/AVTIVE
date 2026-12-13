-- ============================================================================
-- Avtive Individual Workspaces, Sharing, Isolation & Otter Idempotency Migration
-- Strictly additive migration: preserves all existing tables, company tables,
-- RLS policies, and existing user records without destructive resets.
-- ============================================================================

-- 1. Core Workspaces Table
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null unique check (
    slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and char_length(slug) between 3 and 60
  ),
  description text check (description is null or char_length(description) <= 300),
  icon_url text,
  is_personal boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workspaces_owner
  on public.workspaces (owner_user_id);

create unique index if not exists idx_workspaces_single_personal_per_owner
  on public.workspaces (owner_user_id)
  where is_personal = true;

-- 2. Workspace Memberships Table
create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  invited_by uuid references auth.users(id) on delete set null,
  joined_at timestamptz not null default timezone('utc', now()),
  unique (workspace_id, user_id)
);

create index if not exists idx_workspace_members_user
  on public.workspace_members (user_id);

create index if not exists idx_workspace_members_workspace_role
  on public.workspace_members (workspace_id, role);

-- 3. Non-recursive RLS Helper Functions (SECURITY DEFINER, auth.uid() scoped)
create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;

create or replace function public.has_workspace_role(
  p_workspace_id uuid,
  p_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role = any(p_roles)
  );
$$;

revoke all on function public.has_workspace_role(uuid, text[]) from public, anon;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated, service_role;

-- Enable RLS & policies on public.workspaces
alter table public.workspaces enable row level security;

revoke all on public.workspaces from public, anon;
grant select, insert, update, delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspaces to service_role;

drop policy if exists "workspaces_select_member" on public.workspaces;
create policy "workspaces_select_member"
  on public.workspaces for select
  to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or public.is_workspace_member(id)
  );

drop policy if exists "workspaces_insert_own" on public.workspaces;
create policy "workspaces_insert_own"
  on public.workspaces for insert
  to authenticated
  with check ((select auth.uid()) = owner_user_id);

drop policy if exists "workspaces_update_admin" on public.workspaces;
create policy "workspaces_update_admin"
  on public.workspaces for update
  to authenticated
  using (public.has_workspace_role(id, array['owner', 'admin']))
  with check (public.has_workspace_role(id, array['owner', 'admin']));

drop policy if exists "workspaces_delete_owner" on public.workspaces;
create policy "workspaces_delete_owner"
  on public.workspaces for delete
  to authenticated
  using (
    (select auth.uid()) = owner_user_id
    and is_personal = false
  );

-- Enable RLS & policies on public.workspace_members
alter table public.workspace_members enable row level security;

revoke all on public.workspace_members from public, anon;
grant select, insert, update, delete on public.workspace_members to authenticated;
grant select, insert, update, delete on public.workspace_members to service_role;

drop policy if exists "workspace_members_select_member" on public.workspace_members;
create policy "workspace_members_select_member"
  on public.workspace_members for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "workspace_members_insert_authorized" on public.workspace_members;
create policy "workspace_members_insert_authorized"
  on public.workspace_members for insert
  to authenticated
  with check (
    (
      user_id = (select auth.uid())
      and role = 'owner'
      and exists (
        select 1
        from public.workspaces w
        where w.id = workspace_id
          and w.owner_user_id = (select auth.uid())
      )
    )
    or (
      role in ('admin', 'member')
      and public.has_workspace_role(workspace_id, array['owner', 'admin'])
    )
  );

drop policy if exists "workspace_members_update_admin" on public.workspace_members;
create policy "workspace_members_update_admin"
  on public.workspace_members for update
  to authenticated
  using (
    role <> 'owner'
    and public.has_workspace_role(workspace_id, array['owner', 'admin'])
  )
  with check (
    role in ('admin', 'member')
    and public.has_workspace_role(workspace_id, array['owner', 'admin'])
  );

drop policy if exists "workspace_members_delete_authorized" on public.workspace_members;
create policy "workspace_members_delete_authorized"
  on public.workspace_members for delete
  to authenticated
  using (
    role <> 'owner'
    and (
      user_id = (select auth.uid())
      or public.has_workspace_role(workspace_id, array['owner', 'admin'])
    )
  );

-- 4. Workspace Invitations Table (stores SHA-256 token hashes only)
create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null check (char_length(trim(email)) between 3 and 254),
  role text not null check (role in ('admin', 'member')),
  token_hash text not null unique check (char_length(token_hash) >= 32),
  invited_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (
    status in ('pending', 'accepted', 'rejected', 'revoked', 'expired')
  ),
  expires_at timestamptz not null,
  responded_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workspace_invitations_workspace_status
  on public.workspace_invitations (workspace_id, status);

create unique index if not exists idx_workspace_invitations_pending_email
  on public.workspace_invitations (workspace_id, lower(email))
  where status = 'pending';

alter table public.workspace_invitations enable row level security;

revoke all on public.workspace_invitations from public, anon;
grant select, insert, update, delete on public.workspace_invitations to authenticated;
grant select, insert, update, delete on public.workspace_invitations to service_role;

drop policy if exists "workspace_invitations_select_authorized" on public.workspace_invitations;
create policy "workspace_invitations_select_authorized"
  on public.workspace_invitations for select
  to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin'])
    or lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

drop policy if exists "workspace_invitations_insert_admin" on public.workspace_invitations;
create policy "workspace_invitations_insert_admin"
  on public.workspace_invitations for insert
  to authenticated
  with check (
    invited_by = (select auth.uid())
    and public.has_workspace_role(workspace_id, array['owner', 'admin'])
  );

drop policy if exists "workspace_invitations_update_admin" on public.workspace_invitations;
create policy "workspace_invitations_update_admin"
  on public.workspace_invitations for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists "workspace_invitations_delete_admin" on public.workspace_invitations;
create policy "workspace_invitations_delete_admin"
  on public.workspace_invitations for delete
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

-- 5. Workspace-Specific Digital Card & Profile Isolation Table
create table if not exists public.workspace_cards (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  username_slug text unique check (
    username_slug is null
    or (
      username_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
      and char_length(username_slug) between 3 and 60
    )
  ),
  is_public boolean not null default true,
  name text,
  title text,
  organization text,
  location text,
  about text,
  avatar_url text,
  cover_url text,
  vcard_theme text not null default 'basic-classic',
  contact_email text,
  contact_country_code text default '+1',
  contact_phone text,
  contact_address text,
  contact_website text,
  additional_emails jsonb not null default '[]'::jsonb,
  additional_phones jsonb not null default '[]'::jsonb,
  social_links jsonb not null default '[]'::jsonb,
  services jsonb not null default '[]'::jsonb,
  skills jsonb not null default '[]'::jsonb,
  portfolio_links jsonb not null default '[]'::jsonb,
  cover_letter text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workspace_cards_slug_lower
  on public.workspace_cards (lower(username_slug))
  where username_slug is not null;

alter table public.workspace_cards enable row level security;

revoke all on public.workspace_cards from public, anon;
grant select, insert, update, delete on public.workspace_cards to authenticated;
grant select, insert, update, delete on public.workspace_cards to service_role;

drop policy if exists "workspace_cards_select_member" on public.workspace_cards;
create policy "workspace_cards_select_member"
  on public.workspace_cards for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "workspace_cards_insert_admin" on public.workspace_cards;
create policy "workspace_cards_insert_admin"
  on public.workspace_cards for insert
  to authenticated
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists "workspace_cards_update_admin" on public.workspace_cards;
create policy "workspace_cards_update_admin"
  on public.workspace_cards for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists "workspace_cards_delete_owner" on public.workspace_cards;
create policy "workspace_cards_delete_owner"
  on public.workspace_cards for delete
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner']));

-- 6. Additive Workspace Foreign Keys & Otter.ai Idempotency Columns
alter table public.user_settings
  add column if not exists active_workspace_id uuid references public.workspaces(id) on delete set null;

alter table public.connections
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

create index if not exists idx_connections_user_workspace_meeting
  on public.connections (user_id, workspace_id, meeting_at desc);

alter table public.meeting_notes
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade,
  add column if not exists external_source text,
  add column if not exists external_id text;

create index if not exists idx_meeting_notes_user_workspace_date
  on public.meeting_notes (user_id, workspace_id, meeting_date desc);

create unique index if not exists idx_meeting_notes_external_unique
  on public.meeting_notes (user_id, external_source, external_id)
  where external_source is not null and external_id is not null;

alter table public.reminders
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

create index if not exists idx_reminders_user_workspace_time
  on public.reminders (user_id, workspace_id, remind_at asc);

-- Allow workspace members to view/collaborate strictly within shared workspaces
-- while preserving complete isolation of personal (workspace_id is null) records.
drop policy if exists "connections_select_own" on public.connections;
create policy "connections_select_own"
  on public.connections for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "connections_insert_own" on public.connections;
create policy "connections_insert_own"
  on public.connections for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  );

drop policy if exists "connections_update_own" on public.connections;
create policy "connections_update_own"
  on public.connections for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        (select auth.uid()) = user_id
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "connections_delete_own" on public.connections;
create policy "connections_delete_own"
  on public.connections for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        (select auth.uid()) = user_id
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  );

drop policy if exists "meeting_notes_select_own" on public.meeting_notes;
create policy "meeting_notes_select_own"
  on public.meeting_notes for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "meeting_notes_insert_own" on public.meeting_notes;
create policy "meeting_notes_insert_own"
  on public.meeting_notes for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  );

drop policy if exists "meeting_notes_update_own" on public.meeting_notes;
create policy "meeting_notes_update_own"
  on public.meeting_notes for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        (select auth.uid()) = user_id
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "meeting_notes_delete_own" on public.meeting_notes;
create policy "meeting_notes_delete_own"
  on public.meeting_notes for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        (select auth.uid()) = user_id
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  );

-- 7. Secure Authenticated Invitation RPCs (never grant access from copied URL alone)
create or replace function public.get_workspace_invitation_preview(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid := (select auth.uid());
  v_caller_email text := lower(trim(coalesce((select auth.jwt() ->> 'email'), '')));
  v_clean_hash text := trim(coalesce(p_token_hash, ''));
  v_row record;
begin
  if v_caller_id is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if char_length(v_clean_hash) < 32 then
    return jsonb_build_object('status', 'not_found');
  end if;

  select
    inv.id,
    inv.workspace_id,
    inv.email,
    inv.role,
    inv.status,
    inv.expires_at,
    w.name as workspace_name,
    w.description as workspace_description,
    w.icon_url as workspace_icon_url
  into v_row
  from public.workspace_invitations inv
  join public.workspaces w on w.id = inv.workspace_id
  where inv.token_hash = v_clean_hash
    and w.archived_at is null
  limit 1;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_row.status = 'pending' and v_row.expires_at < timezone('utc', now()) then
    return jsonb_build_object(
      'status', 'expired',
      'workspace_name', v_row.workspace_name,
      'role', v_row.role
    );
  end if;

  return jsonb_build_object(
    'status', v_row.status,
    'workspace_id', v_row.workspace_id,
    'workspace_name', v_row.workspace_name,
    'workspace_description', v_row.workspace_description,
    'workspace_icon_url', v_row.workspace_icon_url,
    'role', v_row.role,
    'expires_at', v_row.expires_at,
    'email_matches', (v_caller_email <> '' and lower(trim(v_row.email)) = v_caller_email)
  );
end;
$$;

revoke all on function public.get_workspace_invitation_preview(text) from public, anon;
grant execute on function public.get_workspace_invitation_preview(text) to authenticated, service_role;

create or replace function public.respond_to_workspace_invitation(
  p_token_hash text,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_caller_id uuid := (select auth.uid());
  v_caller_email text := lower(trim(coalesce((select auth.jwt() ->> 'email'), '')));
  v_clean_hash text := trim(coalesce(p_token_hash, ''));
  v_inv record;
begin
  if v_caller_id is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if p_decision not in ('accepted', 'rejected') then
    return jsonb_build_object('status', 'invalid_decision');
  end if;

  if char_length(v_clean_hash) < 32 then
    return jsonb_build_object('status', 'not_found');
  end if;

  select
    inv.id,
    inv.workspace_id,
    inv.email,
    inv.role,
    inv.invited_by,
    inv.status,
    inv.expires_at,
    w.name as workspace_name,
    w.archived_at
  into v_inv
  from public.workspace_invitations inv
  join public.workspaces w on w.id = inv.workspace_id
  where inv.token_hash = v_clean_hash
  for update of inv;

  if not found or v_inv.archived_at is not null then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_inv.status <> 'pending' then
    return jsonb_build_object('status', v_inv.status);
  end if;

  if v_inv.expires_at < v_now then
    update public.workspace_invitations
    set status = 'expired',
        updated_at = v_now
    where id = v_inv.id;
    return jsonb_build_object('status', 'expired');
  end if;

  -- Strictly require the authenticated user's verified email to match the invited email
  if v_caller_email = '' or lower(trim(v_inv.email)) <> v_caller_email then
    return jsonb_build_object('status', 'email_mismatch');
  end if;

  update public.workspace_invitations
  set status = p_decision,
      responded_at = v_now,
      updated_at = v_now
  where id = v_inv.id;

  if p_decision = 'accepted' then
    insert into public.workspace_members (workspace_id, user_id, role, invited_by)
    values (v_inv.workspace_id, v_caller_id, v_inv.role, v_inv.invited_by)
    on conflict (workspace_id, user_id) do update
      set role = case
        when public.workspace_members.role = 'owner' then 'owner'
        else excluded.role
      end;
  end if;

  return jsonb_build_object(
    'status', p_decision,
    'workspace_id', v_inv.workspace_id,
    'workspace_name', v_inv.workspace_name,
    'role', v_inv.role
  );
end;
$$;

revoke all on function public.respond_to_workspace_invitation(text, text) from public, anon;
grant execute on function public.respond_to_workspace_invitation(text, text) to authenticated, service_role;

-- 8. Workspace Member Directory RPC (allowlisted display fields only; never exposes private contact info)
create or replace function public.get_workspace_member_directory(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid := (select auth.uid());
begin
  if v_caller_id is null or not public.is_workspace_member(p_workspace_id) then
    return '[]'::jsonb;
  end if;

  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', wm.id,
          'user_id', wm.user_id,
          'role', wm.role,
          'joined_at', wm.joined_at,
          'name', coalesce(nullif(trim(p.name), ''), 'Avtive Member'),
          'title', p.title,
          'avatar_url', p.avatar_url
        )
        order by
          case wm.role when 'owner' then 0 when 'admin' then 1 else 2 end,
          wm.joined_at asc
      )
      from public.workspace_members wm
      left join public.profiles p on p.id = wm.user_id
      where wm.workspace_id = p_workspace_id
    ),
    '[]'::jsonb
  );
end;
$$;

revoke all on function public.get_workspace_member_directory(uuid) from public, anon;
grant execute on function public.get_workspace_member_directory(uuid) to authenticated, service_role;

-- 9. Update get_public_card(p_slug) to serve BOTH personal profiles and public workspace cards
create or replace function public.get_public_card(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with personal_card as (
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
      ),
      'lead_capture', jsonb_build_object(
        'enabled', coalesce(lcc.enabled, true),
        'header_text', coalesce(
          nullif(trim(lcc.header_text), ''),
          'Share your info with ' || coalesce(nullif(trim(p.name), ''), 'this contact')
        ),
        'disclaimer_text', coalesce(
          nullif(trim(lcc.disclaimer_text), ''),
          'Avtive does not share or sell your data'
        ),
        'button_text', coalesce(nullif(trim(lcc.button_text), ''), 'Connect'),
        'fields', coalesce(
          lcc.fields,
          '[
            {"id":"full_name","key":"full_name","label":"Full Name","type":"text","placeholder":"Your full name","enabled":true,"required":true,"order":0},
            {"id":"email","key":"email","label":"Email Address","type":"email","placeholder":"you@example.com","enabled":true,"required":true,"order":1},
            {"id":"phone","key":"phone","label":"Phone Number","type":"phone","placeholder":"(555) 000-0000","enabled":true,"required":false,"order":2}
          ]'::jsonb
        )
      )
    ) as card_json
    from public.profiles p
    left join public.company_profiles cp on cp.user_id = p.id
    left join public.user_settings us on us.user_id = p.id
    left join public.contact_information ci on ci.user_id = p.id
    left join public.profile_expertise_skills pe on pe.user_id = p.id
    left join public.lead_capture_configs lcc on lcc.user_id = p.id
    where p.is_public = true
      and p.username_slug is not null
      and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
    limit 1
  ),
  ws_card as (
    select jsonb_build_object(
      'username_slug', wc.username_slug,
      'name', coalesce(nullif(trim(wc.name), ''), w.name),
      'title', wc.title,
      'organization', wc.organization,
      'location', wc.location,
      'about', wc.about,
      'avatar_url', coalesce(wc.avatar_url, w.icon_url),
      'cover_url', wc.cover_url,
      'vcard_theme', coalesce(wc.vcard_theme, 'basic-classic'),
      'contact', jsonb_build_object(
        'email', wc.contact_email,
        'country_code', coalesce(wc.contact_country_code, '+1'),
        'phone', wc.contact_phone,
        'address', wc.contact_address,
        'website', wc.contact_website,
        'additional_emails', coalesce(wc.additional_emails, '[]'::jsonb),
        'additional_phones', coalesce(wc.additional_phones, '[]'::jsonb)
      ),
      'social_links', coalesce(wc.social_links, '[]'::jsonb),
      'expertise', jsonb_build_object(
        'services', coalesce(wc.services, '[]'::jsonb),
        'skills', coalesce(wc.skills, '[]'::jsonb),
        'portfolio_links', coalesce(wc.portfolio_links, '[]'::jsonb),
        'cover_letter', wc.cover_letter
      ),
      'lead_capture', jsonb_build_object(
        'enabled', coalesce(lcc.enabled, true),
        'header_text', coalesce(
          nullif(trim(lcc.header_text), ''),
          'Share your info with ' || coalesce(nullif(trim(wc.name), ''), w.name)
        ),
        'disclaimer_text', coalesce(
          nullif(trim(lcc.disclaimer_text), ''),
          'Avtive does not share or sell your data'
        ),
        'button_text', coalesce(nullif(trim(lcc.button_text), ''), 'Connect'),
        'fields', coalesce(
          lcc.fields,
          '[
            {"id":"full_name","key":"full_name","label":"Full Name","type":"text","placeholder":"Your full name","enabled":true,"required":true,"order":0},
            {"id":"email","key":"email","label":"Email Address","type":"email","placeholder":"you@example.com","enabled":true,"required":true,"order":1},
            {"id":"phone","key":"phone","label":"Phone Number","type":"phone","placeholder":"(555) 000-0000","enabled":true,"required":false,"order":2}
          ]'::jsonb
        )
      )
    ) as card_json
    from public.workspace_cards wc
    join public.workspaces w on w.id = wc.workspace_id
    left join public.lead_capture_configs lcc on lcc.user_id = w.owner_user_id
    where wc.is_public = true
      and w.archived_at is null
      and wc.username_slug is not null
      and lower(wc.username_slug) = lower(trim(coalesce(p_slug, '')))
    limit 1
  )
  select coalesce(
    (select card_json from personal_card),
    (select card_json from ws_card)
  );
$$;

revoke all on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated, service_role;

-- 10. Update submit_public_lead to associate leads submitted to a workspace card with that workspace_id
create or replace function public.submit_public_lead(
  p_slug text,
  p_rate_key text,
  p_source text,
  p_client_submission_id text,
  p_visitor_name text,
  p_visitor_email text default null,
  p_visitor_phone text default null,
  p_location text default null,
  p_custom_fields jsonb default '{}'::jsonb,
  p_communication_consent boolean default true,
  p_submitted_offline_at timestamptz default null,
  p_response_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_hits integer;
  v_owner_id uuid;
  v_owner_name text;
  v_workspace_id uuid := null;
  v_capture_enabled boolean := true;
  v_existing_sub_id uuid;
  v_existing_conn_id uuid;
  v_connection_id uuid;
  v_submission_id uuid;
  v_followup record;
  v_settings record;
  v_reminder_id uuid;
  v_remind_at timestamptz;
  v_has_followup boolean := false;
  v_clean_name text := trim(coalesce(p_visitor_name, ''));
  v_clean_email text := nullif(trim(coalesce(p_visitor_email, '')), '');
  v_clean_phone text := nullif(trim(coalesce(p_visitor_phone, '')), '');
  v_clean_client_id text := trim(coalesce(p_client_submission_id, ''));
  v_clean_rate_key text := left(trim(coalesce(p_rate_key, 'unknown')), 120);
begin
  if p_source not in ('qr_code', 'shared_link', 'nfc') then
    return jsonb_build_object('status', 'invalid_source');
  end if;

  if v_clean_name = '' or v_clean_client_id = '' then
    return jsonb_build_object('status', 'invalid_input');
  end if;

  insert into public.public_rate_limits (bucket_key, window_start, hit_count)
  values (v_clean_rate_key, v_now, 1)
  on conflict (bucket_key) do update
  set
    hit_count = case
      when public.public_rate_limits.window_start < (v_now - interval '15 minutes') then 1
      else public.public_rate_limits.hit_count + 1
    end,
    window_start = case
      when public.public_rate_limits.window_start < (v_now - interval '15 minutes') then v_now
      else public.public_rate_limits.window_start
    end
  returning hit_count into v_hits;

  if v_hits > 10 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  -- Try personal profile slug first
  select p.id, coalesce(nullif(trim(p.name), ''), 'Avtive Member')
  into v_owner_id, v_owner_name
  from public.profiles p
  where p.is_public = true
    and p.username_slug is not null
    and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
  limit 1;

  -- Fall back to workspace card slug if not a personal profile slug
  if v_owner_id is null then
    select w.owner_user_id, coalesce(nullif(trim(wc.name), ''), w.name), w.id
    into v_owner_id, v_owner_name, v_workspace_id
    from public.workspace_cards wc
    join public.workspaces w on w.id = wc.workspace_id
    where wc.is_public = true
      and w.archived_at is null
      and wc.username_slug is not null
      and lower(wc.username_slug) = lower(trim(coalesce(p_slug, '')))
    limit 1;
  end if;

  if v_owner_id is null then
    return jsonb_build_object('status', 'not_found');
  end if;

  select coalesce(lcc.enabled, true)
  into v_capture_enabled
  from public.lead_capture_configs lcc
  where lcc.user_id = v_owner_id;

  if coalesce(v_capture_enabled, true) = false then
    return jsonb_build_object('status', 'disabled');
  end if;

  select ls.id, ls.connection_id
  into v_existing_sub_id, v_existing_conn_id
  from public.lead_submissions ls
  where ls.owner_user_id = v_owner_id
    and ls.client_submission_id = v_clean_client_id
  limit 1;

  if v_existing_sub_id is not null then
    return jsonb_build_object(
      'status', 'duplicate',
      'submission_id', v_existing_sub_id,
      'connection_id', v_existing_conn_id
    );
  end if;

  insert into public.connections (
    user_id,
    workspace_id,
    contact_name,
    contact_email,
    contact_phone,
    location,
    meeting_at,
    source,
    status,
    follow_up_status,
    response_token_hash
  ) values (
    v_owner_id,
    v_workspace_id,
    v_clean_name,
    v_clean_email,
    v_clean_phone,
    nullif(trim(coalesce(p_location, '')), ''),
    coalesce(p_submitted_offline_at, v_now),
    p_source,
    'pending',
    case when p_communication_consent then 'none' else 'opted_out' end,
    nullif(trim(coalesce(p_response_token_hash, '')), '')
  )
  returning id into v_connection_id;

  insert into public.lead_submissions (
    owner_user_id,
    connection_id,
    source,
    client_submission_id,
    visitor_name,
    visitor_email,
    visitor_phone,
    custom_fields,
    communication_consent,
    opted_out_at,
    submitted_offline_at
  ) values (
    v_owner_id,
    v_connection_id,
    p_source,
    v_clean_client_id,
    v_clean_name,
    v_clean_email,
    v_clean_phone,
    coalesce(p_custom_fields, '{}'::jsonb),
    p_communication_consent,
    case when p_communication_consent then null else v_now end,
    p_submitted_offline_at
  )
  returning id into v_submission_id;

  insert into public.notifications (user_id, type, title, body, connection_id)
  values (
    v_owner_id,
    'lead_captured',
    'New connection from ' || v_clean_name,
    v_clean_name || ' shared their contact via ' || replace(p_source, '_', ' ') || '.',
    v_connection_id
  );

  if p_communication_consent then
    select *
    into v_followup
    from public.follow_up_configs fc
    where fc.user_id = v_owner_id;

    if found then
      if v_followup.email_enabled and v_clean_email is not null then
        insert into public.scheduled_jobs (
          user_id,
          job_type,
          connection_id,
          lead_submission_id,
          idempotency_key,
          scheduled_for,
          payload
        ) values (
          v_owner_id,
          'follow_up_email',
          v_connection_id,
          v_submission_id,
          'followup-email:' || v_submission_id::text,
          v_now + make_interval(mins => greatest(0, coalesce(v_followup.email_delay_minutes, 0))),
          jsonb_build_object(
            'owner_name', v_owner_name,
            'lead_name', v_clean_name,
            'lead_email', v_clean_email,
            'to', v_followup.email_to,
            'cc', v_followup.email_cc,
            'subject', v_followup.email_subject,
            'body', v_followup.email_body
          )
        )
        on conflict (idempotency_key) do nothing;
        v_has_followup := true;
      end if;

      if v_followup.message_enabled and (v_clean_phone is not null or v_clean_email is not null) then
        insert into public.scheduled_jobs (
          user_id,
          job_type,
          connection_id,
          lead_submission_id,
          idempotency_key,
          scheduled_for,
          payload
        ) values (
          v_owner_id,
          'follow_up_message',
          v_connection_id,
          v_submission_id,
          'followup-msg:' || v_submission_id::text,
          v_now + make_interval(mins => greatest(0, coalesce(v_followup.message_delay_minutes, 0))),
          jsonb_build_object(
            'owner_name', v_owner_name,
            'lead_name', v_clean_name,
            'lead_phone', v_clean_phone,
            'lead_email', v_clean_email,
            'platform', v_followup.message_platform,
            'from_header', v_followup.message_from_header,
            'body', v_followup.message_body,
            'cta', v_followup.message_cta
          )
        )
        on conflict (idempotency_key) do nothing;
        v_has_followup := true;
      end if;

      if v_has_followup then
        update public.connections
        set follow_up_status = 'scheduled',
            updated_at = v_now
        where id = v_connection_id;
      end if;
    end if;
  end if;

  select
    coalesce(us.pending_connection_reminder_enabled, true) as enabled,
    coalesce(us.pending_connection_reminder_delay_minutes, 30) as delay_minutes
  into v_settings
  from public.user_settings us
  where us.user_id = v_owner_id;

  if coalesce(v_settings.enabled, true) then
    v_remind_at := v_now + make_interval(mins => greatest(5, coalesce(v_settings.delay_minutes, 30)));

    insert into public.reminders (
      user_id,
      workspace_id,
      reminder_type,
      connection_id,
      person_name,
      title,
      remind_at,
      status
    ) values (
      v_owner_id,
      v_workspace_id,
      'pending_connection',
      v_connection_id,
      v_clean_name,
      'Pending connection with ' || v_clean_name,
      v_remind_at,
      'scheduled'
    )
    returning id into v_reminder_id;

    insert into public.scheduled_jobs (
      user_id,
      job_type,
      connection_id,
      reminder_id,
      idempotency_key,
      scheduled_for,
      payload
    ) values (
      v_owner_id,
      'pending_connection_reminder',
      v_connection_id,
      v_reminder_id,
      'pending-rem:' || v_connection_id::text,
      v_remind_at,
      jsonb_build_object(
        'person_name', v_clean_name,
        'connection_id', v_connection_id,
        'reminder_id', v_reminder_id
      )
    )
    on conflict (idempotency_key) do nothing;
  end if;

  return jsonb_build_object(
    'status', 'created',
    'submission_id', v_submission_id,
    'connection_id', v_connection_id,
    'follow_up_scheduled', v_has_followup
  );
end;
$$;

revoke all on function public.submit_public_lead(text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text) from public;
grant execute on function public.submit_public_lead(text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text) to anon, authenticated, service_role;
