-- ============================================================================
-- AVTIVE V1 — Migration A: Workspace Architecture, 5 Predefined Roles,
-- Atomic 3-Workspace Limit, Lifecycle & 30-Day Recovery, Viewer Sharing,
-- Rejoin Prior-Data Control, Public Visibility Config & Workspace-Scoped
-- Lead Capture / Follow-up / Scheduled Jobs.
-- Strictly additive & forward-only: preserves all existing users & records.
-- ============================================================================

-- 1. Extend public.workspaces with V1 workspace types & lifecycle states
alter table public.workspaces
  add column if not exists workspace_type text not null default 'personal',
  add column if not exists status text not null default 'active',
  add column if not exists deactivated_at timestamptz,
  add column if not exists deletion_requested_at timestamptz,
  add column if not exists scheduled_purge_at timestamptz;

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.workspaces'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%workspace_type%' or pg_get_constraintdef(oid) ilike '%status%')
  loop
    execute format('alter table public.workspaces drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

-- Backfill existing workspaces cleanly without losing data
update public.workspaces
set workspace_type = case when is_personal = true then 'personal' else 'business' end
where workspace_type not in ('personal', 'business', 'team', 'freelance')
   or (is_personal = false and workspace_type = 'personal');

update public.workspaces
set status = 'deactivated',
    deactivated_at = coalesce(deactivated_at, archived_at)
where archived_at is not null
  and status = 'active';

alter table public.workspaces
  add constraint workspaces_workspace_type_check
    check (workspace_type in ('personal', 'business', 'team', 'freelance')),
  add constraint workspaces_status_check
    check (status in ('active', 'deactivated', 'pending_deletion'));

create index if not exists idx_workspaces_status_purge
  on public.workspaces (status, scheduled_purge_at)
  where status = 'pending_deletion';

-- 2. Extend public.workspace_members & public.workspace_invitations to 5 predefined V1 roles
--    (owner, admin, manager, member, viewer) + department_name + module_permissions + data_access_since
alter table public.workspace_members
  add column if not exists department_name text,
  add column if not exists module_permissions jsonb not null default '{}'::jsonb,
  add column if not exists data_access_since timestamptz;

alter table public.workspace_invitations
  add column if not exists department_name text,
  add column if not exists module_permissions jsonb not null default '{}'::jsonb,
  add column if not exists grant_prior_data_access boolean not null default false;

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.workspace_members'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.workspace_members drop constraint if exists %I', v_con.conname);
  end loop;

  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.workspace_invitations'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.workspace_invitations drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

alter table public.workspace_members
  add constraint workspace_members_role_check
    check (role in ('owner', 'admin', 'manager', 'member', 'viewer'));

alter table public.workspace_invitations
  add constraint workspace_invitations_role_check
    check (role in ('admin', 'manager', 'member', 'viewer'));

-- 3. Track removed members so ONLY current Owner can re-invite them & set prior data access (WSP.09–WSP.10)
create table if not exists public.workspace_removed_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  removed_by uuid references auth.users(id) on delete set null,
  removed_at timestamptz not null default timezone('utc', now()),
  unique (workspace_id, user_id)
);

create index if not exists idx_workspace_removed_members_ws_email
  on public.workspace_removed_members (workspace_id, lower(email))
  where email is not null;

alter table public.workspace_removed_members enable row level security;
revoke all on public.workspace_removed_members from public, anon;
grant select, insert, update, delete on public.workspace_removed_members to authenticated;
grant select, insert, update, delete on public.workspace_removed_members to service_role;

-- 4. Explicit Viewer Item & Module Shares (WSP.21–WSP.25)
create table if not exists public.workspace_viewer_shares (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  viewer_user_id uuid not null references auth.users(id) on delete cascade,
  shared_by_user_id uuid not null references auth.users(id) on delete cascade,
  module_key text not null check (
    module_key in (
      'digital_cards',
      'contacts',
      'smart_notes',
      'ai_assistant',
      'follow_ups'
    )
  ),
  record_id uuid,
  allowed_actions jsonb not null default '["view"]'::jsonb,
  notify_on_revoke boolean not null default true,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_viewer_shares_lookup
  on public.workspace_viewer_shares (workspace_id, viewer_user_id, module_key)
  where revoked_at is null;

create index if not exists idx_viewer_shares_record
  on public.workspace_viewer_shares (workspace_id, viewer_user_id, module_key, record_id)
  where revoked_at is null and record_id is not null;

drop trigger if exists set_workspace_viewer_shares_updated_at on public.workspace_viewer_shares;
create trigger set_workspace_viewer_shares_updated_at
  before update on public.workspace_viewer_shares
  for each row execute function public.set_updated_at();

alter table public.workspace_viewer_shares enable row level security;
revoke all on public.workspace_viewer_shares from public, anon;
grant select, insert, update, delete on public.workspace_viewer_shares to authenticated;
grant select, insert, update, delete on public.workspace_viewer_shares to service_role;

-- 5. Update non-recursive RLS helpers so deactivated/pending_deletion workspaces
--    immediately revoke non-owner access while preserving owner recovery access.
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
    join public.workspaces w on w.id = wm.workspace_id
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and w.status = 'active'
      and w.archived_at is null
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
    join public.workspaces w on w.id = wm.workspace_id
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role = any(p_roles)
      and (
        (w.status = 'active' and w.archived_at is null)
        or (wm.role = 'owner' and w.owner_user_id = (select auth.uid()))
      )
  );
$$;

revoke all on function public.has_workspace_role(uuid, text[]) from public, anon;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated, service_role;

create or replace function public.get_workspace_member_role(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select wm.role
  from public.workspace_members wm
  join public.workspaces w on w.id = wm.workspace_id
  where wm.workspace_id = p_workspace_id
    and wm.user_id = (select auth.uid())
    and w.status = 'active'
    and w.archived_at is null
  limit 1;
$$;

revoke all on function public.get_workspace_member_role(uuid) from public, anon;
grant execute on function public.get_workspace_member_role(uuid) to authenticated, service_role;

create or replace function public.can_viewer_access_record(
  p_workspace_id uuid,
  p_module text,
  p_record_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_viewer_shares s
    join public.workspace_members wm
      on wm.workspace_id = s.workspace_id
     and wm.user_id = s.viewer_user_id
    join public.workspaces w on w.id = s.workspace_id
    where s.workspace_id = p_workspace_id
      and s.viewer_user_id = (select auth.uid())
      and s.module_key = p_module
      and s.revoked_at is null
      and w.status = 'active'
      and w.archived_at is null
      and (s.record_id is null or s.record_id = p_record_id)
  );
$$;

revoke all on function public.can_viewer_access_record(uuid, text, uuid) from public, anon;
grant execute on function public.can_viewer_access_record(uuid, text, uuid) to authenticated, service_role;

create or replace function public.is_workspace_record_visible_to_caller(
  p_workspace_id uuid,
  p_record_owner_id uuid,
  p_module text,
  p_record_id uuid,
  p_created_at timestamptz,
  p_department_name text default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_mem record;
begin
  if v_uid is null or p_workspace_id is null then
    return false;
  end if;

  select wm.role, wm.department_name, wm.data_access_since
  into v_mem
  from public.workspace_members wm
  join public.workspaces w on w.id = wm.workspace_id
  where wm.workspace_id = p_workspace_id
    and wm.user_id = v_uid
    and w.status = 'active'
    and w.archived_at is null
  limit 1;

  if not found then
    return false;
  end if;

  -- Rejoined member data-visibility cutoff enforced strictly at DB level (WSP.10)
  if v_mem.data_access_since is not null and p_created_at < v_mem.data_access_since then
    return false;
  end if;

  if v_mem.role in ('owner', 'admin') then
    return true;
  end if;

  if v_mem.role = 'manager' then
    -- Manager sees own records + records within their assigned team/department only
    if p_record_owner_id = v_uid then
      return true;
    end if;
    if v_mem.department_name is not null
       and trim(v_mem.department_name) <> ''
       and p_department_name is not null
       and lower(trim(p_department_name)) = lower(trim(v_mem.department_name)) then
      return true;
    end if;
    return false;
  end if;

  if v_mem.role = 'member' then
    -- Member manages their own records inside the workspace (plus workspace leads owned by workspace owner if explicitly shared)
    return p_record_owner_id = v_uid;
  end if;

  if v_mem.role = 'viewer' then
    return public.can_viewer_access_record(p_workspace_id, p_module, p_record_id);
  end if;

  return false;
end;
$$;

revoke all on function public.is_workspace_record_visible_to_caller(uuid, uuid, text, uuid, timestamptz, text) from public, anon;
grant execute on function public.is_workspace_record_visible_to_caller(uuid, uuid, text, uuid, timestamptz, text) to authenticated, service_role;

-- RLS policies for workspace_removed_members & workspace_viewer_shares
drop policy if exists "workspace_removed_members_select_admin" on public.workspace_removed_members;
create policy "workspace_removed_members_select_admin"
  on public.workspace_removed_members for select
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists "workspace_removed_members_insert_admin" on public.workspace_removed_members;
create policy "workspace_removed_members_insert_admin"
  on public.workspace_removed_members for insert
  to authenticated
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists "workspace_removed_members_delete_owner" on public.workspace_removed_members;
create policy "workspace_removed_members_delete_owner"
  on public.workspace_removed_members for delete
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner']));

drop policy if exists "workspace_viewer_shares_select" on public.workspace_viewer_shares;
create policy "workspace_viewer_shares_select"
  on public.workspace_viewer_shares for select
  to authenticated
  using (
    viewer_user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner', 'admin'])
  );

drop policy if exists "workspace_viewer_shares_insert_admin" on public.workspace_viewer_shares;
create policy "workspace_viewer_shares_insert_admin"
  on public.workspace_viewer_shares for insert
  to authenticated
  with check (
    shared_by_user_id = (select auth.uid())
    and public.has_workspace_role(workspace_id, array['owner', 'admin'])
  );

drop policy if exists "workspace_viewer_shares_update_admin" on public.workspace_viewer_shares;
create policy "workspace_viewer_shares_update_admin"
  on public.workspace_viewer_shares for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists "workspace_viewer_shares_delete_admin" on public.workspace_viewer_shares;
create policy "workspace_viewer_shares_delete_admin"
  on public.workspace_viewer_shares for delete
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

-- Update workspace_members policies to support the 5 roles while blocking admin -> owner escalation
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
      role in ('admin', 'manager', 'member', 'viewer')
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
    role in ('admin', 'manager', 'member', 'viewer')
    and public.has_workspace_role(workspace_id, array['owner', 'admin'])
  );

-- 6. Protect workspace ownership & lifecycle fields from non-owner direct updates
create or replace function public.protect_workspace_ownership()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_allow_transfer boolean := coalesce(current_setting('avtive.allow_owner_transfer', true), '') = 'true';
  v_allow_lifecycle boolean := coalesce(current_setting('avtive.allow_lifecycle_change', true), '') = 'true';
begin
  if v_caller is not null then
    if new.owner_user_id is distinct from old.owner_user_id and not v_allow_transfer then
      raise exception 'Workspace ownership can only be transferred through the owner transfer workflow.'
        using errcode = '42501';
    end if;

    if old.is_personal = true and new.is_personal is distinct from true then
      raise exception 'Personal workspace status cannot be disabled.'
        using errcode = '42501';
    end if;

    if new.is_personal is distinct from old.is_personal and old.owner_user_id <> v_caller then
      raise exception 'Only the workspace owner may change personal workspace status.'
        using errcode = '42501';
    end if;

    if (
      new.status is distinct from old.status
      or new.deactivated_at is distinct from old.deactivated_at
      or new.deletion_requested_at is distinct from old.deletion_requested_at
      or new.scheduled_purge_at is distinct from old.scheduled_purge_at
      or new.archived_at is distinct from old.archived_at
    ) and not v_allow_lifecycle and old.owner_user_id <> v_caller then
      raise exception 'Only the workspace owner may deactivate, reactivate, delete, or restore a workspace.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.protect_workspace_ownership() from public, anon;
grant execute on function public.protect_workspace_ownership() to authenticated, service_role;

-- 7. Enforce atomic 3-workspace limit per user (including personal workspace) on INSERT trigger & RPC
create or replace function public.enforce_workspace_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- Serialize concurrent workspace creations for the same owner atomically
  perform pg_advisory_xact_lock(hashtext('avtive_ws_limit:' || new.owner_user_id::text));

  select count(*)
  into v_count
  from public.workspaces w
  where w.owner_user_id = new.owner_user_id;

  if v_count >= 3 then
    raise exception 'Workspace limit reached: each user may create at most 3 workspaces.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_workspace_limit() from public, anon, authenticated;
grant execute on function public.enforce_workspace_limit() to service_role;

drop trigger if exists trg_enforce_workspace_limit on public.workspaces;
create trigger trg_enforce_workspace_limit
  before insert on public.workspaces
  for each row execute function public.enforce_workspace_limit();

-- Atomic workspace creation RPC (checks 3-workspace limit under advisory lock & provisions member + card)
create or replace function public.create_workspace_enforced(
  p_name text,
  p_slug text,
  p_workspace_type text default 'business',
  p_description text default null,
  p_icon_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := timezone('utc', now());
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_slug text := lower(trim(coalesce(p_slug, '')));
  v_type text := lower(trim(coalesce(p_workspace_type, 'business')));
  v_count integer;
  v_ws_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 80 then
    return jsonb_build_object('status', 'invalid_name');
  end if;

  if v_type not in ('business', 'team', 'freelance') then
    return jsonb_build_object('status', 'invalid_type');
  end if;

  if v_clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' or char_length(v_clean_slug) < 3 or char_length(v_clean_slug) > 60 then
    return jsonb_build_object('status', 'invalid_slug');
  end if;

  perform pg_advisory_xact_lock(hashtext('avtive_ws_limit:' || v_uid::text));

  select count(*)
  into v_count
  from public.workspaces w
  where w.owner_user_id = v_uid;

  if v_count >= 3 then
    return jsonb_build_object('status', 'limit_reached', 'limit', 3, 'current', v_count);
  end if;

  insert into public.workspaces (
    owner_user_id,
    name,
    slug,
    workspace_type,
    description,
    icon_url,
    is_personal,
    status,
    created_at,
    updated_at
  ) values (
    v_uid,
    v_clean_name,
    v_clean_slug,
    v_type,
    nullif(trim(coalesce(p_description, '')), ''),
    nullif(trim(coalesce(p_icon_url, '')), ''),
    false,
    'active',
    v_now,
    v_now
  )
  returning id into v_ws_id;

  insert into public.workspace_members (workspace_id, user_id, role, joined_at)
  values (v_ws_id, v_uid, 'owner', v_now);

  insert into public.workspace_cards (
    workspace_id,
    username_slug,
    is_public,
    name,
    title,
    avatar_url,
    vcard_theme,
    created_at,
    updated_at
  ) values (
    v_ws_id,
    v_clean_slug,
    true,
    v_clean_name,
    '',
    nullif(trim(coalesce(p_icon_url, '')), ''),
    'basic-classic',
    v_now,
    v_now
  );

  return jsonb_build_object(
    'status', 'created',
    'workspace_id', v_ws_id,
    'slug', v_clean_slug
  );
exception
  when unique_violation then
    return jsonb_build_object('status', 'slug_taken');
  when raise_exception then
    return jsonb_build_object('status', 'limit_reached', 'limit', 3);
end;
$$;

revoke all on function public.create_workspace_enforced(text, text, text, text, text) from public, anon;
grant execute on function public.create_workspace_enforced(text, text, text, text, text) to authenticated, service_role;

-- 8. Atomic Ownership Transfer RPC (Owner -> existing Admin; old Owner becomes Member)
create or replace function public.transfer_workspace_ownership(
  p_workspace_id uuid,
  p_target_admin_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := timezone('utc', now());
  v_ws record;
  v_target record;
  v_target_ws_count integer;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  select id, owner_user_id, name, is_personal, status
  into v_ws
  from public.workspaces
  where id = p_workspace_id
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_ws.is_personal then
    return jsonb_build_object('status', 'personal_not_transferable');
  end if;

  if v_ws.owner_user_id <> v_uid then
    return jsonb_build_object('status', 'forbidden');
  end if;

  if v_ws.status <> 'active' then
    return jsonb_build_object('status', 'workspace_inactive');
  end if;

  if p_target_admin_user_id = v_uid then
    return jsonb_build_object('status', 'invalid_target');
  end if;

  select id, user_id, role
  into v_target
  from public.workspace_members
  where workspace_id = p_workspace_id
    and user_id = p_target_admin_user_id
  for update;

  if not found or v_target.role <> 'admin' then
    return jsonb_build_object('status', 'target_must_be_admin');
  end if;

  -- Enforce 3-workspace ownership cap for the new owner atomically
  perform pg_advisory_xact_lock(hashtext('avtive_ws_limit:' || p_target_admin_user_id::text));
  select count(*) into v_target_ws_count
  from public.workspaces
  where owner_user_id = p_target_admin_user_id;

  if v_target_ws_count >= 3 then
    return jsonb_build_object('status', 'target_limit_reached');
  end if;

  perform set_config('avtive.allow_owner_transfer', 'true', true);

  update public.workspaces
  set owner_user_id = p_target_admin_user_id,
      updated_at = v_now
  where id = p_workspace_id;

  update public.workspace_members
  set role = 'owner'
  where workspace_id = p_workspace_id
    and user_id = p_target_admin_user_id;

  update public.workspace_members
  set role = 'member'
  where workspace_id = p_workspace_id
    and user_id = v_uid;

  return jsonb_build_object(
    'status', 'transferred',
    'workspace_id', p_workspace_id,
    'workspace_name', v_ws.name,
    'new_owner_id', p_target_admin_user_id,
    'previous_owner_id', v_uid
  );
end;
$$;

revoke all on function public.transfer_workspace_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_workspace_ownership(uuid, uuid) to authenticated, service_role;

-- 9. Owner-only Workspace Lifecycle RPC (deactivate / reactivate / request_deletion / restore)
create or replace function public.set_workspace_lifecycle_state(
  p_workspace_id uuid,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := timezone('utc', now());
  v_ws record;
  v_purge_at timestamptz := v_now + interval '30 days';
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if p_action not in ('deactivate', 'reactivate', 'request_deletion', 'restore') then
    return jsonb_build_object('status', 'invalid_action');
  end if;

  select id, owner_user_id, name, is_personal, status, scheduled_purge_at
  into v_ws
  from public.workspaces
  where id = p_workspace_id
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_ws.is_personal then
    return jsonb_build_object('status', 'personal_protected');
  end if;

  if v_ws.owner_user_id <> v_uid then
    return jsonb_build_object('status', 'forbidden');
  end if;

  perform set_config('avtive.allow_lifecycle_change', 'true', true);

  if p_action = 'deactivate' then
    update public.workspaces
    set status = 'deactivated',
        deactivated_at = v_now,
        archived_at = v_now,
        updated_at = v_now
    where id = p_workspace_id;

    return jsonb_build_object('status', 'deactivated', 'workspace_name', v_ws.name);
  elsif p_action = 'reactivate' then
    if v_ws.status <> 'deactivated' then
      return jsonb_build_object('status', 'invalid_state');
    end if;

    update public.workspaces
    set status = 'active',
        deactivated_at = null,
        archived_at = null,
        updated_at = v_now
    where id = p_workspace_id;

    return jsonb_build_object('status', 'reactivated', 'workspace_name', v_ws.name);
  elsif p_action = 'request_deletion' then
    update public.workspaces
    set status = 'pending_deletion',
        deletion_requested_at = v_now,
        scheduled_purge_at = v_purge_at,
        archived_at = v_now,
        updated_at = v_now
    where id = p_workspace_id;

    return jsonb_build_object(
      'status', 'pending_deletion',
      'workspace_name', v_ws.name,
      'scheduled_purge_at', v_purge_at
    );
  else
    -- restore within 30-day recovery window
    if v_ws.status <> 'pending_deletion' then
      return jsonb_build_object('status', 'invalid_state');
    end if;
    if v_ws.scheduled_purge_at is not null and v_ws.scheduled_purge_at < v_now then
      return jsonb_build_object('status', 'recovery_expired');
    end if;

    update public.workspaces
    set status = 'active',
        deletion_requested_at = null,
        scheduled_purge_at = null,
        deactivated_at = null,
        archived_at = null,
        updated_at = v_now
    where id = p_workspace_id;

    return jsonb_build_object('status', 'restored', 'workspace_name', v_ws.name);
  end if;
end;
$$;

revoke all on function public.set_workspace_lifecycle_state(uuid, text) from public, anon;
grant execute on function public.set_workspace_lifecycle_state(uuid, text) to authenticated, service_role;

-- 10. Update workspace invitation acceptance RPC to support all 5 roles, department_name,
--     module_permissions, and Owner's prior-data-access decision for rejoining removed members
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
  v_was_removed boolean := false;
  v_access_since timestamptz := null;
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
    inv.department_name,
    inv.module_permissions,
    inv.grant_prior_data_access,
    w.name as workspace_name,
    w.owner_user_id as workspace_owner_id,
    w.status as workspace_status,
    w.archived_at
  into v_inv
  from public.workspace_invitations inv
  join public.workspaces w on w.id = inv.workspace_id
  where inv.token_hash = v_clean_hash
  for update of inv;

  if not found or v_inv.archived_at is not null or v_inv.workspace_status <> 'active' then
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

  if v_caller_email = '' or lower(trim(v_inv.email)) <> v_caller_email then
    return jsonb_build_object('status', 'email_mismatch');
  end if;

  if p_decision = 'accepted' then
    -- Check whether this user was previously removed from the workspace (WSP.09–WSP.10)
    select exists (
      select 1
      from public.workspace_removed_members rm
      where rm.workspace_id = v_inv.workspace_id
        and (rm.user_id = v_caller_id or (rm.email is not null and lower(rm.email) = v_caller_email))
    ) into v_was_removed;

    if v_was_removed and v_inv.invited_by <> v_inv.workspace_owner_id then
      return jsonb_build_object('status', 'owner_invite_required');
    end if;

    if v_was_removed and coalesce(v_inv.grant_prior_data_access, false) = false then
      v_access_since := v_now;
    else
      v_access_since := null;
    end if;
  end if;

  update public.workspace_invitations
  set status = p_decision,
      responded_at = v_now,
      updated_at = v_now
  where id = v_inv.id;

  if p_decision = 'accepted' then
    insert into public.workspace_members (
      workspace_id,
      user_id,
      role,
      department_name,
      module_permissions,
      data_access_since,
      invited_by,
      joined_at
    )
    values (
      v_inv.workspace_id,
      v_caller_id,
      v_inv.role,
      v_inv.department_name,
      coalesce(v_inv.module_permissions, '{}'::jsonb),
      v_access_since,
      v_inv.invited_by,
      v_now
    )
    on conflict (workspace_id, user_id) do update
      set role = case
            when public.workspace_members.role = 'owner' then 'owner'
            else excluded.role
          end,
          department_name = excluded.department_name,
          module_permissions = excluded.module_permissions,
          data_access_since = excluded.data_access_since;

    delete from public.workspace_removed_members
    where workspace_id = v_inv.workspace_id
      and (user_id = v_caller_id or (email is not null and lower(email) = v_caller_email));
  end if;

  return jsonb_build_object(
    'status', p_decision,
    'workspace_id', v_inv.workspace_id,
    'workspace_name', v_inv.workspace_name,
    'role', v_inv.role,
    'owner_user_id', v_inv.workspace_owner_id
  );
end;
$$;

revoke all on function public.respond_to_workspace_invitation(text, text) from public, anon;
grant execute on function public.respond_to_workspace_invitation(text, text) to authenticated, service_role;

-- Update workspace member directory RPC to include all 5 roles, department_name, module_permissions, data_access_since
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
  if v_caller_id is null or not (
    public.is_workspace_member(p_workspace_id)
    or public.has_workspace_role(p_workspace_id, array['owner'])
  ) then
    return '[]'::jsonb;
  end if;

  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', wm.id,
          'user_id', wm.user_id,
          'role', wm.role,
          'department_name', wm.department_name,
          'module_permissions', coalesce(wm.module_permissions, '{}'::jsonb),
          'data_access_since', wm.data_access_since,
          'joined_at', wm.joined_at,
          'name', coalesce(nullif(trim(p.name), ''), 'Avtive Member'),
          'title', p.title,
          'avatar_url', p.avatar_url
        )
        order by
          case wm.role
            when 'owner' then 0
            when 'admin' then 1
            when 'manager' then 2
            when 'member' then 3
            else 4
          end,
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

-- 11. Public Profile Visibility & Section Ordering Config (PRO.03–PRO.05)
alter table public.profiles
  add column if not exists visibility_config jsonb not null default '{}'::jsonb;

alter table public.workspace_cards
  add column if not exists visibility_config jsonb not null default '{}'::jsonb;

-- 12. CRITICAL DATA MODEL CORRECTION: Workspace-Specific Lead Capture, Follow-Up & Scheduled Jobs
alter table public.lead_capture_configs
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

alter table public.follow_up_configs
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade,
  add column if not exists email_attachments jsonb not null default '[]'::jsonb;

alter table public.scheduled_jobs
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

-- Drop old single-user UNIQUE(user_id) constraints and replace with workspace-aware partial unique indexes
do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.lead_capture_configs'::regclass
      and contype = 'u'
  loop
    execute format('alter table public.lead_capture_configs drop constraint if exists %I', v_con.conname);
  end loop;

  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.follow_up_configs'::regclass
      and contype = 'u'
  loop
    execute format('alter table public.follow_up_configs drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

create unique index if not exists idx_lead_capture_configs_personal_user
  on public.lead_capture_configs (user_id)
  where workspace_id is null;

create unique index if not exists idx_lead_capture_configs_workspace
  on public.lead_capture_configs (workspace_id)
  where workspace_id is not null;

create unique index if not exists idx_follow_up_configs_personal_user
  on public.follow_up_configs (user_id)
  where workspace_id is null;

create unique index if not exists idx_follow_up_configs_workspace
  on public.follow_up_configs (workspace_id)
  where workspace_id is not null;

create index if not exists idx_scheduled_jobs_workspace
  on public.scheduled_jobs (workspace_id, scheduled_for desc)
  where workspace_id is not null;

-- Update RLS policies on lead_capture_configs & follow_up_configs to enforce workspace boundaries & roles
drop policy if exists "lead_capture_configs_select_own" on public.lead_capture_configs;
create policy "lead_capture_configs_select_own"
  on public.lead_capture_configs for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "lead_capture_configs_insert_own" on public.lead_capture_configs;
create policy "lead_capture_configs_insert_own"
  on public.lead_capture_configs for insert
  to authenticated
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (select auth.uid()) = user_id
      and public.has_workspace_role(workspace_id, array['owner', 'admin'])
    )
  );

drop policy if exists "lead_capture_configs_update_own" on public.lead_capture_configs;
create policy "lead_capture_configs_update_own"
  on public.lead_capture_configs for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

drop policy if exists "lead_capture_configs_delete_own" on public.lead_capture_configs;
create policy "lead_capture_configs_delete_own"
  on public.lead_capture_configs for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

drop policy if exists "follow_up_configs_select_own" on public.follow_up_configs;
create policy "follow_up_configs_select_own"
  on public.follow_up_configs for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "follow_up_configs_insert_own" on public.follow_up_configs;
create policy "follow_up_configs_insert_own"
  on public.follow_up_configs for insert
  to authenticated
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (select auth.uid()) = user_id
      and public.has_workspace_role(workspace_id, array['owner', 'admin'])
    )
  );

drop policy if exists "follow_up_configs_update_own" on public.follow_up_configs;
create policy "follow_up_configs_update_own"
  on public.follow_up_configs for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

drop policy if exists "follow_up_configs_delete_own" on public.follow_up_configs;
create policy "follow_up_configs_delete_own"
  on public.follow_up_configs for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

-- Private storage bucket for follow-up email attachments
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'follow-up-attachments',
  'follow-up-attachments',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg',
    'text/plain'
  ]
)
on conflict (id) do nothing;

drop policy if exists "follow_up_attachments_select_own" on storage.objects;
create policy "follow_up_attachments_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'follow-up-attachments'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "follow_up_attachments_insert_own" on storage.objects;
create policy "follow_up_attachments_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'follow-up-attachments'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "follow_up_attachments_delete_own" on storage.objects;
create policy "follow_up_attachments_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'follow-up-attachments'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );
