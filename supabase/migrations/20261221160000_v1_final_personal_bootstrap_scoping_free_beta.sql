-- ============================================================================
-- AVTIVE V1 — Migration #17:
--   1. Atomic, idempotent `ensure_personal_workspace()` RPC + safe repair of
--      existing Owners & Invited Users missing Personal Workspace / membership.
--   2. Update `respond_to_workspace_invitation()` to guarantee invitee's own
--      Personal Workspace + Owner membership atomically on acceptance.
--   3. User-scoped persistent `onboarding_resume_drafts` table (7-day TTL, RLS).
--   4. Workspace-scoped `sharing_configs` (`workspace_id` + partial unique indexes + RLS).
--   5. RLS & scoping fixes for `contact_tags`, `lead_submissions`, `reminders`,
--      `ai_action_items`, `recommendations`, and `get_recommendation_request_preview`.
--   6. V1 Free-Beta card theme unlock in `enforce_subscription_entitlement()`
--      and `enforce_workspace_card_entitlement()` (preserves allowlist checks).
--   7. Clean up 3 duplicate indexes flagged by Supabase Database Advisor.
--
-- Strictly additive & forward-only: preserves all existing users, workspaces,
-- profiles, cards, contacts, connections, notes, reminders, and RBAC rules.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Allow Personal Workspace bootstrap even if non-personal limit check runs
--    (Single personal workspace per user is enforced by partial unique index
--     `idx_workspaces_single_personal_per_owner`; non-personal creations still
--     strictly enforce the atomic 3-workspace limit.)
-- ----------------------------------------------------------------------------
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

  -- Never block a user's single Personal Workspace bootstrap
  if coalesce(new.is_personal, false) = true then
    return new;
  end if;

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

-- ----------------------------------------------------------------------------
-- 2. Internal helper & authenticated RPC: `ensure_personal_workspace`
--    Guarantees every authenticated user has an active Personal Workspace,
--    a verified `owner` row in `workspace_members`, and a valid `active_workspace_id`.
-- ----------------------------------------------------------------------------
create or replace function public._bootstrap_personal_workspace_for_user(
  p_user_id uuid,
  p_default_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_ws_id uuid;
  v_ws_name text;
  v_ws_slug text;
  v_created_ws boolean := false;
  v_repaired_member boolean := false;
  v_member_role text;
  v_base_name text;
  v_slug_base text;
  v_candidate_slug text;
  v_attempt integer := 0;
  v_current_active uuid;
  v_active_valid boolean := false;
  v_effective_active uuid;
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'status', 'unauthorized');
  end if;

  -- Serialize concurrent bootstrap calls for the same user
  perform pg_advisory_xact_lock(hashtext('avtive_personal_ws:' || p_user_id::text));

  -- 1) Look up existing Personal Workspace (preserving its ID & data)
  select w.id, w.name, w.slug
  into v_ws_id, v_ws_name, v_ws_slug
  from public.workspaces w
  where w.owner_user_id = p_user_id
    and w.is_personal = true
  order by w.created_at asc
  limit 1;

  -- 2) Create Personal Workspace only if missing
  if v_ws_id is null then
    v_base_name := trim(coalesce(p_default_name, ''));
    if v_base_name = '' then
      select nullif(trim(p.name), '')
      into v_base_name
      from public.profiles p
      where p.id = p_user_id
      limit 1;
    end if;
    if coalesce(v_base_name, '') = '' then
      v_base_name := 'Personal Workspace';
    else
      if v_base_name !~* 'workspace$' then
        v_base_name := left(split_part(v_base_name, ' ', 1), 60) || '''s Workspace';
      end if;
    end if;
    v_base_name := left(trim(v_base_name), 80);
    if char_length(v_base_name) < 1 then
      v_base_name := 'Personal Workspace';
    end if;

    v_slug_base := regexp_replace(lower(v_base_name), '[^a-z0-9]+', '-', 'g');
    v_slug_base := trim(both '-' from v_slug_base);
    if char_length(v_slug_base) < 3 then
      v_slug_base := 'personal';
    end if;
    v_slug_base := left(v_slug_base, 40) || '-' || substr(replace(p_user_id::text, '-', ''), 1, 8);

    loop
      v_attempt := v_attempt + 1;
      if v_attempt = 1 then
        v_candidate_slug := left(v_slug_base, 60);
      elsif v_attempt <= 6 then
        v_candidate_slug := left(v_slug_base, 54) || '-' || v_attempt::text;
      else
        v_candidate_slug := 'personal-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
      end if;

      begin
        insert into public.workspaces (
          owner_user_id,
          name,
          slug,
          workspace_type,
          is_personal,
          status,
          archived_at,
          created_at,
          updated_at
        )
        values (
          p_user_id,
          v_base_name,
          v_candidate_slug,
          'personal',
          true,
          'active',
          null,
          v_now,
          v_now
        )
        returning id, name, slug into v_ws_id, v_ws_name, v_ws_slug;

        v_created_ws := true;
        exit;
      exception
        when unique_violation then
          -- Check if another tx created the personal workspace concurrently
          select w.id, w.name, w.slug
          into v_ws_id, v_ws_name, v_ws_slug
          from public.workspaces w
          where w.owner_user_id = p_user_id
            and w.is_personal = true
          limit 1;
          if v_ws_id is not null then
            exit;
          end if;
          if v_attempt >= 10 then
            raise;
          end if;
      end;
    end loop;
  else
    -- Ensure Personal Workspace is always active and non-archived
    update public.workspaces
    set status = 'active',
        archived_at = null,
        workspace_type = 'personal',
        updated_at = v_now
    where id = v_ws_id
      and (status <> 'active' or archived_at is not null or workspace_type <> 'personal');
  end if;

  -- 3) Guarantee & verify matching Owner membership row in `workspace_members`
  select wm.role
  into v_member_role
  from public.workspace_members wm
  where wm.workspace_id = v_ws_id
    and wm.user_id = p_user_id
  limit 1;

  if v_member_role is null then
    insert into public.workspace_members (workspace_id, user_id, role, joined_at)
    values (v_ws_id, p_user_id, 'owner', v_now)
    on conflict (workspace_id, user_id) do nothing;
    v_repaired_member := true;
  elsif v_member_role <> 'owner' then
    update public.workspace_members
    set role = 'owner'
    where workspace_id = v_ws_id
      and user_id = p_user_id;
    v_repaired_member := true;
  end if;

  -- Verify membership actually exists after repair
  select wm.role
  into v_member_role
  from public.workspace_members wm
  where wm.workspace_id = v_ws_id
    and wm.user_id = p_user_id
  limit 1;

  if v_member_role is null then
    return jsonb_build_object(
      'ok', false,
      'status', 'membership_verification_failed',
      'workspace_id', v_ws_id
    );
  end if;

  -- 4) Validate or initialize `user_settings.active_workspace_id`
  select us.active_workspace_id
  into v_current_active
  from public.user_settings us
  where us.user_id = p_user_id
  limit 1;

  if v_current_active is not null then
    select exists (
      select 1
      from public.workspace_members wm
      join public.workspaces w on w.id = wm.workspace_id
      where wm.workspace_id = v_current_active
        and wm.user_id = p_user_id
        and w.archived_at is null
        and coalesce(w.status, 'active') = 'active'
    ) into v_active_valid;
  end if;

  v_effective_active := case when v_active_valid then v_current_active else v_ws_id end;

  insert into public.user_settings (user_id, active_workspace_id, updated_at)
  values (p_user_id, v_effective_active, v_now)
  on conflict (user_id) do update
    set active_workspace_id = case
          when v_active_valid then public.user_settings.active_workspace_id
          else v_ws_id
        end,
        updated_at = v_now;

  return jsonb_build_object(
    'ok', true,
    'status', 'ready',
    'workspace_id', v_ws_id,
    'workspace_name', v_ws_name,
    'workspace_slug', v_ws_slug,
    'created_workspace', v_created_ws,
    'repaired_membership', v_repaired_member,
    'active_workspace_id', v_effective_active
  );
end;
$$;

revoke all on function public._bootstrap_personal_workspace_for_user(uuid, text) from public, anon, authenticated;
grant execute on function public._bootstrap_personal_workspace_for_user(uuid, text) to service_role;

create or replace function public.ensure_personal_workspace(
  p_default_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'status', 'unauthorized');
  end if;

  return public._bootstrap_personal_workspace_for_user(v_uid, p_default_name);
end;
$$;

revoke all on function public.ensure_personal_workspace(text) from public, anon;
grant execute on function public.ensure_personal_workspace(text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Update `respond_to_workspace_invitation` so accepting an invitation ALWAYS
--    bootstraps the invitee's own Personal Workspace + Owner membership cleanly
--    in the same transaction (never inheriting the Owner's personal workspace).
-- ----------------------------------------------------------------------------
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
  v_personal_boot jsonb := '{}'::jsonb;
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
    -- Guarantee the invitee has their own Personal Workspace + Owner membership
    v_personal_boot := public._bootstrap_personal_workspace_for_user(v_caller_id, null);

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
    'owner_user_id', v_inv.workspace_owner_id,
    'personal_workspace_id', v_personal_boot ->> 'workspace_id'
  );
end;
$$;

revoke all on function public.respond_to_workspace_invitation(text, text) from public, anon;
grant execute on function public.respond_to_workspace_invitation(text, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Safe, additive repair of ALL existing users missing a Personal Workspace,
--    Owner membership row, or valid `active_workspace_id` (zero data deleted).
-- ----------------------------------------------------------------------------
do $$
declare
  v_user record;
begin
  for v_user in
    select distinct u_id
    from (
      select id as u_id from auth.users
      union
      select id as u_id from public.profiles
      union
      select owner_user_id as u_id from public.workspaces
      union
      select user_id as u_id from public.workspace_members
    ) t
    where u_id is not null
  loop
    perform public._bootstrap_personal_workspace_for_user(v_user.u_id, null);
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. User-scoped persistent onboarding resume draft table (survives refresh,
--    route changes, OAuth redirects; strict auth.uid() RLS; 7-day expiration).
-- ----------------------------------------------------------------------------
create table if not exists public.onboarding_resume_drafts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  source text not null default 'manual'
    check (source in ('resume', 'linkedin', 'manual')),
  file_name text,
  file_size integer,
  mime_type text,
  extraction_method text,
  storage_path text,
  parsed_fields jsonb not null default '{}'::jsonb,
  edited_fields jsonb not null default '{}'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  missing_fields jsonb not null default '[]'::jsonb,
  selected_theme text not null default 'basic-classic',
  expires_at timestamptz not null default (timezone('utc', now()) + interval '7 days'),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_onboarding_resume_drafts_updated_at on public.onboarding_resume_drafts;
create trigger set_onboarding_resume_drafts_updated_at
  before update on public.onboarding_resume_drafts
  for each row execute function public.set_updated_at();

alter table public.onboarding_resume_drafts enable row level security;

revoke all on public.onboarding_resume_drafts from public, anon;
grant select, insert, update, delete on public.onboarding_resume_drafts to authenticated;
grant select, insert, update, delete on public.onboarding_resume_drafts to service_role;

drop policy if exists "onboarding_resume_drafts_select_own" on public.onboarding_resume_drafts;
create policy "onboarding_resume_drafts_select_own"
  on public.onboarding_resume_drafts for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "onboarding_resume_drafts_insert_own" on public.onboarding_resume_drafts;
create policy "onboarding_resume_drafts_insert_own"
  on public.onboarding_resume_drafts for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "onboarding_resume_drafts_update_own" on public.onboarding_resume_drafts;
create policy "onboarding_resume_drafts_update_own"
  on public.onboarding_resume_drafts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "onboarding_resume_drafts_delete_own" on public.onboarding_resume_drafts;
create policy "onboarding_resume_drafts_delete_own"
  on public.onboarding_resume_drafts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 6. Workspace-scoped `sharing_configs` (stops Personal <-> Team sharing leaks)
-- ----------------------------------------------------------------------------
alter table public.sharing_configs
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.sharing_configs'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (user_id)'
  loop
    execute format('alter table public.sharing_configs drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

create unique index if not exists idx_sharing_configs_personal_user
  on public.sharing_configs (user_id)
  where workspace_id is null;

create unique index if not exists idx_sharing_configs_workspace
  on public.sharing_configs (workspace_id)
  where workspace_id is not null;

drop policy if exists "sharing_configs_select_own" on public.sharing_configs;
create policy "sharing_configs_select_own"
  on public.sharing_configs for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "sharing_configs_insert_own" on public.sharing_configs;
create policy "sharing_configs_insert_own"
  on public.sharing_configs for insert
  to authenticated
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (select auth.uid()) = user_id
      and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "sharing_configs_update_own" on public.sharing_configs;
create policy "sharing_configs_update_own"
  on public.sharing_configs for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "sharing_configs_delete_own" on public.sharing_configs;
create policy "sharing_configs_delete_own"
  on public.sharing_configs for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin'])
    )
  );

-- ----------------------------------------------------------------------------
-- 7. Cross-workspace RLS & data isolation repairs
-- ----------------------------------------------------------------------------

-- 7a. Add missing UPDATE RLS policy on `contact_tags` so tag rename works cleanly
drop policy if exists "contact_tags_update_scoped" on public.contact_tags;
create policy "contact_tags_update_scoped"
  on public.contact_tags for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

-- 7b. Allow authorized Team workspace members to view custom Lead Capture fields
--     attached to Team connections they are permitted to inspect
drop policy if exists "lead_submissions_select_own" on public.lead_submissions;
create policy "lead_submissions_select_own"
  on public.lead_submissions for select
  to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or exists (
      select 1
      from public.connections c
      where c.id = public.lead_submissions.connection_id
        and c.workspace_id is not null
        and public.is_workspace_record_visible_to_caller(
          c.workspace_id,
          c.user_id,
          'contacts',
          c.id,
          c.created_at,
          c.department_name
        )
    )
  );

-- 7c. Fix `reminders` RLS: restore Personal counterparty-assigned visibility,
--     block Viewers from inserting Team reminders, allow Owner/Admin/Manager updates
drop policy if exists "reminders_select_own" on public.reminders;
create policy "reminders_select_own"
  on public.reminders for select
  to authenticated
  using (
    (
      workspace_id is null
      and ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
    )
    or (
      workspace_id is not null
      and (
        public.is_workspace_record_visible_to_caller(
          workspace_id, user_id, 'follow_ups', id, created_at, department_name
        )
        or (
          (select auth.uid()) = assigned_to_user_id
          and public.is_workspace_member(workspace_id)
        )
      )
    )
  );

drop policy if exists "reminders_insert_own" on public.reminders;
create policy "reminders_insert_own"
  on public.reminders for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      workspace_id is null
      or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "reminders_update_own" on public.reminders;
create policy "reminders_update_own"
  on public.reminders for update
  to authenticated
  using (
    (
      workspace_id is null
      and ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
    )
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  )
  with check (
    (
      workspace_id is null
      and ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
    )
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  );

-- 7d. Harden `ai_action_items` & `recommendations` so removed Team members immediately lose access
alter table public.ai_action_items
  add column if not exists department_name text;

update public.ai_action_items ai
set department_name = mn.department_name
from public.meeting_notes mn
where ai.meeting_note_id = mn.id
  and ai.department_name is null
  and mn.department_name is not null;

drop policy if exists "ai_action_items_select_scoped" on public.ai_action_items;
create policy "ai_action_items_select_scoped"
  on public.ai_action_items for select
  to authenticated
  using (
    (
      workspace_id is null
      and ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
    )
    or (
      workspace_id is not null
      and public.is_workspace_member(workspace_id)
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (select auth.uid()) = user_id
        or (select auth.uid()) = assigned_to_user_id
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  );

drop policy if exists "ai_action_items_update_scoped" on public.ai_action_items;
create policy "ai_action_items_update_scoped"
  on public.ai_action_items for update
  to authenticated
  using (
    (
      workspace_id is null
      and ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
    )
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  )
  with check (
    (
      workspace_id is null
      and ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
    )
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          ((select auth.uid()) = user_id or (select auth.uid()) = assigned_to_user_id)
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  );

drop policy if exists "ai_action_items_delete_scoped" on public.ai_action_items;
create policy "ai_action_items_delete_scoped"
  on public.ai_action_items for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
      )
    )
  );

drop policy if exists "recommendations_update_own" on public.recommendations;
create policy "recommendations_update_own"
  on public.recommendations for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = owner_user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = owner_user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = owner_user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = owner_user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
      )
    )
  );

drop policy if exists "recommendations_delete_own" on public.recommendations;
create policy "recommendations_delete_own"
  on public.recommendations for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = owner_user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = owner_user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
      )
    )
  );

-- 7e. Prevent Personal profile fields leaking into Team recommendation links
create or replace function public.get_recommendation_request_preview(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_clean text := trim(coalesce(p_token_hash, ''));
  v_row record;
begin
  if char_length(v_clean) < 32 then
    return jsonb_build_object('status', 'not_found');
  end if;

  select
    rr.id,
    rr.owner_user_id,
    rr.workspace_id,
    rr.recommender_name,
    rr.relationship,
    rr.position,
    rr.request_message,
    rr.status,
    rr.expires_at,
    case
      when rr.workspace_id is not null then coalesce(nullif(trim(wc.name), ''), nullif(trim(w.name), ''), 'Workspace')
      else coalesce(nullif(trim(p.name), ''), 'Avtive Member')
    end as owner_name,
    case
      when rr.workspace_id is not null then nullif(trim(wc.title), '')
      else nullif(trim(p.title), '')
    end as owner_title,
    case
      when rr.workspace_id is not null then nullif(trim(wc.organization), '')
      else nullif(trim(p.organization), '')
    end as owner_organization
  into v_row
  from public.recommendation_requests rr
  left join public.profiles p on rr.workspace_id is null and p.id = rr.owner_user_id
  left join public.workspaces w on rr.workspace_id is not null and w.id = rr.workspace_id
  left join public.workspace_cards wc on rr.workspace_id is not null and wc.workspace_id = rr.workspace_id
  where rr.token_hash = v_clean
  limit 1;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_row.status <> 'pending' then
    return jsonb_build_object('status', v_row.status, 'owner_name', v_row.owner_name);
  end if;

  if v_row.expires_at < v_now then
    return jsonb_build_object('status', 'expired', 'owner_name', v_row.owner_name);
  end if;

  return jsonb_build_object(
    'status', 'pending',
    'owner_name', v_row.owner_name,
    'owner_title', v_row.owner_title,
    'owner_organization', v_row.owner_organization,
    'recommender_name', v_row.recommender_name,
    'relationship', v_row.relationship,
    'position', v_row.position,
    'request_message', v_row.request_message
  );
end;
$$;

revoke all on function public.get_recommendation_request_preview(text) from public, anon, authenticated;
grant execute on function public.get_recommendation_request_preview(text) to service_role;

-- ----------------------------------------------------------------------------
-- 8. V1 Free-Beta Card Theme Unlock (retains strict 22023 theme allowlist;
--    removes commercial 42501 paywall block while keeping all RBAC intact)
-- ----------------------------------------------------------------------------
create or replace function public.enforce_subscription_entitlement()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sub text := lower(trim(coalesce(new.subscription_theme, 'basic')));
  v_card text := lower(trim(coalesce(new.vcard_theme, 'basic-classic')));
begin
  if v_sub not in ('basic', 'standard', 'premium', 'platinum') then
    raise exception 'Invalid subscription_theme value: %', new.subscription_theme
      using errcode = '22023';
  end if;

  if v_card not in (
    'basic',
    'basic-classic',
    'basic_classic',
    'basic-teal',
    'basic_minimal',
    'standard',
    'standard-skyline',
    'standard_slate',
    'premium',
    'premium-gold',
    'premium_cobalt',
    'platinum',
    'platinum-executive',
    'platinum_obsidian'
  ) then
    raise exception 'Invalid vcard_theme value: %', new.vcard_theme
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_subscription_entitlement() from public, anon;
grant execute on function public.enforce_subscription_entitlement() to authenticated, service_role;

create or replace function public.enforce_workspace_card_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_card text := lower(trim(coalesce(new.vcard_theme, 'basic-classic')));
begin
  if v_card not in (
    'basic',
    'basic-classic',
    'basic_classic',
    'basic-teal',
    'basic_minimal',
    'standard',
    'standard-skyline',
    'standard_slate',
    'premium',
    'premium-gold',
    'premium_cobalt',
    'platinum',
    'platinum-executive',
    'platinum_obsidian'
  ) then
    raise exception 'Unsupported workspace card theme.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_workspace_card_entitlement()
  from public, anon, authenticated;
grant execute on function public.enforce_workspace_card_entitlement()
  to service_role;

-- ----------------------------------------------------------------------------
-- 9. Drop 3 duplicate indexes flagged by Supabase Database Advisor
--    (predecessor indexes `idx_connections_workspace_meeting`,
--     `idx_contacts_workspace`, `idx_scheduled_jobs_due` already cover them)
-- ----------------------------------------------------------------------------
drop index if exists public.idx_connections_ws_meeting_at;
drop index if exists public.idx_contacts_ws_created_at;
drop index if exists public.idx_scheduled_jobs_pending_due;
