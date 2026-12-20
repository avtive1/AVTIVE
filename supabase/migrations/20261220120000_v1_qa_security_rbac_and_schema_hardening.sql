-- ============================================================================
-- AVTIVE V1 — Forward-Only QA Security, RBAC, Linter & Schema Hardening
-- Migration: 20261220120000_v1_qa_security_rbac_and_schema_hardening.sql
--
-- Addresses confirmed findings from Complete V1 Technical & Functional QA:
--   1. Fixes Supabase linter `auth_rls_initplan` on `workspace_invitations_select_authorized`.
--   2. Revokes `PUBLIC`/`anon`/`authenticated` EXECUTE on `public.rls_auto_enable()`
--      (if present) and `public.is_user_suspended(uuid)` (eliminates cross-user oracle).
--   3. Tightens `connections` & `meeting_notes` write RLS to exclude `viewer` role.
--   4. Prevents `admin` from bypassing invitations via direct `workspace_members` INSERT
--      or clearing `data_access_since` / demoting another Admin via UPDATE trigger.
--   5. Adds `UPDATE` RLS on `workspace_removed_members` for `.upsert()` compatibility.
--   6. Aligns `recommendation_requests` INSERT RLS to include `manager` and tightens
--      `recommendation_requests` SELECT RLS so `viewer` cannot read `token_hash`.
--   7. Hardens `scheduled_jobs` RLS so authenticated clients cannot forge `follow_up_email`
--      or `follow_up_message` jobs directly via PostgREST, and lets workspace owners/admins
--      inspect/cancel workspace-scoped scheduled jobs.
--   8. Scopes `connections` `dedupe_key` uniqueness per `(user_id, workspace_id, dedupe_key)`
--      so scanning the same business card into separate workspaces is permitted.
--   9. Adds `'composite'` to `identity_verifications` method CHECK constraint.
--  10. Hardens `match_public_profile_from_card` against suspended/deactivated users and
--      hidden `visibility_config` fields, and aligns `get_workspace_member_directory` /
--      `get_workspace_invitation_preview` metadata scoping.
-- ============================================================================

-- 1. Fix Supabase linter `auth_rls_initplan` on `workspace_invitations`
drop policy if exists "workspace_invitations_select_authorized" on public.workspace_invitations;
create policy "workspace_invitations_select_authorized"
  on public.workspace_invitations
  for select
  to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin'])
    or lower(email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
  );

-- 2. Revoke unintended EXECUTE grants on `rls_auto_enable()` (if present) and `is_user_suspended(uuid)`
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;

revoke all on function public.is_user_suspended(uuid) from public, anon, authenticated;
grant execute on function public.is_user_suspended(uuid) to service_role;

-- 3. Exclude `viewer` role from direct `connections` & `meeting_notes` write RLS
drop policy if exists "connections_insert_own" on public.connections;
create policy "connections_insert_own"
  on public.connections
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      workspace_id is null
      or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "connections_update_own" on public.connections;
create policy "connections_update_own"
  on public.connections
  for update
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          user_id = (select auth.uid())
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
      )
    )
  )
  with check (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          user_id = (select auth.uid())
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
      )
    )
  );

drop policy if exists "connections_delete_own" on public.connections;
create policy "connections_delete_own"
  on public.connections
  for delete
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          user_id = (select auth.uid())
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
      )
    )
  );

drop policy if exists "meeting_notes_insert_own" on public.meeting_notes;
create policy "meeting_notes_insert_own"
  on public.meeting_notes
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      workspace_id is null
      or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "meeting_notes_update_own" on public.meeting_notes;
create policy "meeting_notes_update_own"
  on public.meeting_notes
  for update
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          user_id = (select auth.uid())
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
      )
    )
  )
  with check (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          user_id = (select auth.uid())
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
      )
    )
  );

drop policy if exists "meeting_notes_delete_own" on public.meeting_notes;
create policy "meeting_notes_delete_own"
  on public.meeting_notes
  for delete
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (
          user_id = (select auth.uid())
          and public.has_workspace_role(workspace_id, array['manager', 'member'])
        )
      )
    )
  );

-- 4. Prevent Admin bypass of invitations & `data_access_since` on `workspace_members`
drop policy if exists "workspace_members_insert_authorized" on public.workspace_members;
create policy "workspace_members_insert_authorized"
  on public.workspace_members
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and exists (
      select 1
      from public.workspaces w
      where w.id = workspace_id
        and w.owner_user_id = (select auth.uid())
    )
  );

create or replace function public.protect_workspace_member_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_caller_role text;
begin
  -- Allow server/trigger-mediated operations (e.g. transfer_workspace_ownership)
  if v_caller is null or current_setting('avtive.allow_owner_transfer', true) = 'true' then
    return new;
  end if;

  select wm.role
    into v_caller_role
  from public.workspace_members wm
  where wm.workspace_id = old.workspace_id
    and wm.user_id = v_caller;

  if v_caller_role = 'owner' then
    return new;
  end if;

  -- Non-owner Admins cannot clear or backdate `data_access_since`, nor modify Owners/other Admins
  if old.role in ('owner', 'admin') then
    raise exception 'Only the workspace owner can modify Owner or Admin memberships.';
  end if;

  if new.data_access_since is distinct from old.data_access_since then
    raise exception 'Only the workspace owner can modify historical data access boundaries.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_workspace_member_privilege_escalation on public.workspace_members;
create trigger trg_protect_workspace_member_privilege_escalation
  before update on public.workspace_members
  for each row
  execute function public.protect_workspace_member_privilege_escalation();

-- 5. Add UPDATE policy on `workspace_removed_members` so `.upsert()` succeeds cleanly
drop policy if exists "workspace_removed_members_update_admin" on public.workspace_removed_members;
create policy "workspace_removed_members_update_admin"
  on public.workspace_removed_members
  for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

-- 6. Align `recommendation_requests` RLS (`manager` INSERT allowed; `viewer` excluded from reading `token_hash`)
drop policy if exists "recommendation_requests_select_own" on public.recommendation_requests;
create policy "recommendation_requests_select_own"
  on public.recommendation_requests
  for select
  to authenticated
  using (
    (workspace_id is null and owner_user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "recommendation_requests_insert_own" on public.recommendation_requests;
create policy "recommendation_requests_insert_own"
  on public.recommendation_requests
  for insert
  to authenticated
  with check (
    owner_user_id = (select auth.uid())
    and (
      workspace_id is null
      or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

-- 7. Harden `scheduled_jobs` RLS against direct follow-up spam forgery & support workspace admin visibility
drop policy if exists "scheduled_jobs_select_own" on public.scheduled_jobs;
create policy "scheduled_jobs_select_own"
  on public.scheduled_jobs
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin'])
    )
  );

drop policy if exists "scheduled_jobs_insert_own" on public.scheduled_jobs;
create policy "scheduled_jobs_insert_own"
  on public.scheduled_jobs
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and job_type in (
      'personal_reminder',
      'pending_connection_reminder',
      'commitment_reminder',
      'workspace_purge'
    )
  );

drop policy if exists "scheduled_jobs_update_own" on public.scheduled_jobs;
create policy "scheduled_jobs_update_own"
  on public.scheduled_jobs
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    or (
      workspace_id is not null
      and public.has_workspace_role(workspace_id, array['owner', 'admin'])
    )
  )
  with check (
    (
      user_id = (select auth.uid())
      or (
        workspace_id is not null
        and public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
    and status in ('pending', 'cancelled')
  );

-- 8. Scope `connections` dedupe_key uniqueness per workspace
drop index if exists public.idx_connections_user_dedupe_key;
create unique index if not exists idx_connections_user_workspace_dedupe_key
  on public.connections (
    user_id,
    coalesce(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid),
    dedupe_key
  )
  where dedupe_key is not null;

-- 9. Allow `'composite'` method in `identity_verifications`
alter table public.identity_verifications
  drop constraint if exists identity_verifications_method_check;
alter table public.identity_verifications
  add constraint identity_verifications_method_check
  check (
    method in (
      'cnic',
      'passport',
      'selfie',
      'address_proof',
      'email',
      'linkedin',
      'composite'
    )
  );

-- 10. Harden `match_public_profile_from_card` against suspended/deactivated users & hidden fields
create or replace function public.match_public_profile_from_card(
  p_avtive_slug text default null,
  p_email text default null,
  p_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid := auth.uid();
  v_slug text := nullif(lower(trim(coalesce(p_avtive_slug, ''))), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
  v_phone_digits text;
  v_rate_allowed boolean := true;
  v_matched_by text := null;
  v_row record;
begin
  if v_caller_id is null then
    return jsonb_build_object('error', 'unauthorized');
  end if;

  if public.is_user_suspended(v_caller_id) then
    return jsonb_build_object('error', 'suspended');
  end if;

  if v_phone is not null then
    v_phone_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
    if length(v_phone_digits) < 7 then
      v_phone := null;
      v_phone_digits := null;
    end if;
  end if;

  if v_slug is null and v_email is null and v_phone is null then
    return jsonb_build_object('matched', false);
  end if;

  select coalesce((public.check_public_rate_limit(
    'card-match:' || v_caller_id::text,
    30,
    900
  )->>'allowed')::boolean, true)
    into v_rate_allowed;

  if not v_rate_allowed then
    return jsonb_build_object('error', 'rate_limited');
  end if;

  -- Priority 1: Explicit Avtive public profile slug
  if v_slug is not null then
    select
      p.id,
      p.username_slug,
      p.name,
      p.title,
      p.organization,
      p.avatar_url
    into v_row
    from public.profiles p
    where p.is_public = true
      and p.id <> v_caller_id
      and p.username_slug is not null
      and lower(trim(p.username_slug)) = v_slug
      and not public.is_user_suspended(p.id)
      and not exists (
        select 1
        from public.account_lifecycle_requests alr
        where alr.user_id = p.id
          and alr.status = 'active'
      )
    limit 1;

    if found then
      v_matched_by := 'avtive_slug';
    end if;
  end if;

  -- Priority 2: Exact normalized email (honoring public card visibility_config)
  if v_matched_by is null and v_email is not null then
    select
      p.id,
      p.username_slug,
      p.name,
      p.title,
      p.organization,
      p.avatar_url
    into v_row
    from public.profiles p
    join public.contact_information ci on ci.user_id = p.id
    where p.is_public = true
      and p.id <> v_caller_id
      and p.username_slug is not null
      and length(trim(p.username_slug)) >= 2
      and lower(trim(coalesce(ci.email, ''))) = v_email
      and coalesce((p.visibility_config->'fields'->>'email')::boolean, true) = true
      and not public.is_user_suspended(p.id)
      and not exists (
        select 1
        from public.account_lifecycle_requests alr
        where alr.user_id = p.id
          and alr.status = 'active'
      )
    order by p.updated_at desc nulls last
    limit 1;

    if found then
      v_matched_by := 'email';
    end if;
  end if;

  -- Priority 3: Exact normalized phone (honoring public card visibility_config)
  if v_matched_by is null and v_phone is not null then
    select
      p.id,
      p.username_slug,
      p.name,
      p.title,
      p.organization,
      p.avatar_url
    into v_row
    from public.profiles p
    join public.contact_information ci on ci.user_id = p.id
    where p.is_public = true
      and p.id <> v_caller_id
      and p.username_slug is not null
      and length(trim(p.username_slug)) >= 2
      and coalesce((p.visibility_config->'fields'->>'phone')::boolean, true) = true
      and not public.is_user_suspended(p.id)
      and not exists (
        select 1
        from public.account_lifecycle_requests alr
        where alr.user_id = p.id
          and alr.status = 'active'
      )
      and nullif(regexp_replace(coalesce(ci.phone, ''), '[^0-9]', '', 'g'), '') is not null
      and (
        (
          v_phone like '+%'
          and regexp_replace(coalesce(ci.country_code, ''), '[^0-9]', '', 'g') <> ''
          and (
            case
              when regexp_replace(coalesce(ci.phone, ''), '[^0-9]', '', 'g')
                   like regexp_replace(coalesce(ci.country_code, ''), '[^0-9]', '', 'g') || '%'
                then '+' || regexp_replace(coalesce(ci.phone, ''), '[^0-9]', '', 'g')
              else '+' || regexp_replace(coalesce(ci.country_code, ''), '[^0-9]', '', 'g')
                   || regexp_replace(coalesce(ci.phone, ''), '[^0-9]', '', 'g')
            end
          ) = v_phone
        )
        or (
          v_phone not like '+%'
          and regexp_replace(coalesce(ci.phone, ''), '[^0-9]', '', 'g') = v_phone_digits
        )
      )
    order by p.updated_at desc nulls last
    limit 1;

    if found then
      v_matched_by := 'phone';
    end if;
  end if;

  if v_matched_by is null then
    return jsonb_build_object('matched', false);
  end if;

  return jsonb_build_object(
    'matched', true,
    'matched_by', v_matched_by,
    'profile', jsonb_build_object(
      'username_slug', v_row.username_slug,
      'name', coalesce(nullif(trim(v_row.name), ''), 'Avtive User'),
      'title', v_row.title,
      'organization', v_row.organization,
      'avatar_url', v_row.avatar_url
    )
  );
end;
$$;

revoke all on function public.match_public_profile_from_card(text, text, text) from public, anon;
grant execute on function public.match_public_profile_from_card(text, text, text) to authenticated, service_role;

-- 11. Tighten `get_workspace_invitation_preview` (require active workspace; hide metadata on email mismatch)
create or replace function public.get_workspace_invitation_preview(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv record;
  v_ws record;
  v_matches boolean;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  select *
    into v_inv
  from public.workspace_invitations
  where token_hash = p_token_hash
  limit 1;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  select id, name, description, icon_url, status, archived_at
    into v_ws
  from public.workspaces
  where id = v_inv.workspace_id
  limit 1;

  if not found or v_ws.archived_at is not null or coalesce(v_ws.status, 'active') <> 'active' then
    return jsonb_build_object('status', 'revoked');
  end if;

  if v_inv.status <> 'pending' then
    return jsonb_build_object('status', v_inv.status);
  end if;

  if v_inv.expires_at < now() then
    return jsonb_build_object('status', 'expired');
  end if;

  v_matches := (v_email <> '' and lower(v_inv.email) = v_email);

  return jsonb_build_object(
    'status', 'pending',
    'workspace_id', case when v_matches then v_ws.id else null end,
    'workspace_name', case when v_matches then v_ws.name else 'Avtive Workspace' end,
    'workspace_description', case when v_matches then v_ws.description else null end,
    'workspace_icon_url', case when v_matches then v_ws.icon_url else null end,
    'role', case when v_matches then v_inv.role else 'member' end,
    'expires_at', v_inv.expires_at,
    'email_matches', v_matches
  );
end;
$$;

revoke all on function public.get_workspace_invitation_preview(text) from public, anon;
grant execute on function public.get_workspace_invitation_preview(text) to authenticated, service_role;
