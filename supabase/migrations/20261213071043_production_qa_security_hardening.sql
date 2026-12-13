-- Avtive Production QA & Security Hardening (Forward-Only Additive Migration)
-- Do NOT edit previously applied migrations. This migration hardens:
--   1. Public lead capture RPC grants (`submit_public_lead` restricted to `service_role` only)
--   2. Server-only durable rate-limit RPC (`check_public_rate_limit`, `service_role` only)
--   3. Single-use, expiring, `FOR UPDATE`-locked `respond_to_connection` (`service_role` only)
--   4. Tenant-scoped lifecycle triggers (`cancel_jobs_on_lead_opt_out`, `cancel_jobs_on_connection_change`, `lead_submissions` FK check)
--   5. Workspace ownership & member identity protection (prevents admin -> owner escalation)
--   6. `connections` and `meeting_notes` workspace RLS & tenant row-ownership update guard
--   7. `profile-media` storage SELECT policy narrowed to own folder (prevents anon UUID listing)
--   8. Cross-table `username_slug` uniqueness (`profiles` <-> `workspace_cards`) and `workspace_cards.vcard_theme` entitlement check
--   9. Missing `set_updated_at()` triggers, `sharing_configs` `service_role` grant, and missing FK/workspace indexes

-- ============================================================================
-- 1. PRIORITY 1: Restrict `submit_public_lead` to `service_role` only
--    Prevents anonymous/authenticated PostgREST callers from forging `p_rate_key`
--    or `p_response_token_hash` and bypassing server-side IP rate limiting.
-- ============================================================================
revoke all on function public.submit_public_lead(
  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text
) from public, anon, authenticated;

grant execute on function public.submit_public_lead(
  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text
) to service_role;

-- ============================================================================
-- 2. Durable server-only sliding-window rate-limit helper (`service_role` only)
-- ============================================================================
create or replace function public.check_public_rate_limit(
  p_bucket_key text,
  p_max_hits integer default 20,
  p_window_seconds integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_clean_key text := left(trim(coalesce(p_bucket_key, 'unknown')), 120);
  v_max_hits integer := greatest(1, coalesce(p_max_hits, 20));
  v_window_secs integer := greatest(1, coalesce(p_window_seconds, 60));
  v_hits integer;
begin
  insert into public.public_rate_limits (bucket_key, window_start, hit_count)
  values (v_clean_key, v_now, 1)
  on conflict (bucket_key) do update
  set
    hit_count = case
      when public.public_rate_limits.window_start < (v_now - make_interval(secs => v_window_secs)) then 1
      else public.public_rate_limits.hit_count + 1
    end,
    window_start = case
      when public.public_rate_limits.window_start < (v_now - make_interval(secs => v_window_secs)) then v_now
      else public.public_rate_limits.window_start
    end
  returning hit_count into v_hits;

  return jsonb_build_object(
    'allowed', v_hits <= v_max_hits,
    'hits', v_hits,
    'limit', v_max_hits
  );
end;
$$;

revoke all on function public.check_public_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.check_public_rate_limit(text, integer, integer)
  to service_role;

-- ============================================================================
-- 3. Harden `respond_to_connection` & `get_connection_invite_summary`
--    - Atomic FOR UPDATE lock
--    - Single-use pending-only transitions (clears response_token_hash after decision)
--    - 30-day token expiry
--    - Restricted to `service_role` only so workspace members cannot replay hashes
-- ============================================================================
create or replace function public.get_connection_invite_summary(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_result jsonb;
begin
  if p_token_hash is null or length(trim(p_token_hash)) < 32 then
    return null;
  end if;

  select jsonb_build_object(
    'status', c.status,
    'contact_name', c.contact_name,
    'owner_name', coalesce(
      nullif(trim(wc.name), ''),
      nullif(trim(p.name), ''),
      'Avtive Member'
    ),
    'owner_title', coalesce(
      nullif(trim(wc.title), ''),
      nullif(trim(p.title), '')
    ),
    'owner_slug', case
      when c.workspace_id is not null and wc.is_public = true and w.archived_at is null then wc.username_slug
      when c.workspace_id is null and p.is_public = true then p.username_slug
      else null
    end
  )
  into v_result
  from public.connections c
  left join public.profiles p on p.id = c.user_id
  left join public.workspaces w on w.id = c.workspace_id
  left join public.workspace_cards wc on wc.workspace_id = c.workspace_id
  where c.response_token_hash = trim(p_token_hash)
    and c.created_at >= (v_now - interval '30 days')
  limit 1;

  return v_result;
end;
$$;

revoke all on function public.get_connection_invite_summary(text) from public;
grant execute on function public.get_connection_invite_summary(text)
  to anon, authenticated, service_role;

create or replace function public.respond_to_connection(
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
  v_conn record;
  v_owner_name text;
begin
  if p_token_hash is null or length(trim(p_token_hash)) < 32 then
    return jsonb_build_object('status', 'not_found');
  end if;

  if p_decision not in ('accepted', 'rejected') then
    return jsonb_build_object('status', 'invalid_decision');
  end if;

  select id, user_id, contact_name, status, created_at
  into v_conn
  from public.connections
  where response_token_hash = trim(p_token_hash)
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_conn.created_at < (v_now - interval '30 days') then
    return jsonb_build_object('status', 'expired');
  end if;

  if v_conn.status <> 'pending' then
    return jsonb_build_object(
      'status', 'already_responded',
      'decision', v_conn.status
    );
  end if;

  update public.connections
  set
    status = p_decision,
    responded_at = v_now,
    response_token_hash = null,
    updated_at = v_now
  where id = v_conn.id;

  select coalesce(nullif(trim(name), ''), 'Avtive Member')
  into v_owner_name
  from public.profiles
  where id = v_conn.user_id;

  insert into public.notifications (user_id, type, title, body, connection_id)
  values (
    v_conn.user_id,
    'connection_responded',
    v_conn.contact_name || ' ' || p_decision || ' your connection',
    v_conn.contact_name || ' marked your connection request as ' || p_decision || '.',
    v_conn.id
  );

  return jsonb_build_object(
    'status', 'updated',
    'decision', p_decision,
    'owner_name', coalesce(v_owner_name, 'Avtive Member'),
    'contact_name', v_conn.contact_name
  );
end;
$$;

revoke all on function public.respond_to_connection(text, text)
  from public, anon, authenticated;
grant execute on function public.respond_to_connection(text, text)
  to service_role;

-- ============================================================================
-- 4. CRITICAL: Scope lifecycle triggers to row owner & validate lead_submissions FK
-- ============================================================================
create or replace function public.cancel_jobs_on_connection_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
begin
  if new.status is distinct from old.status and new.status in ('accepted', 'rejected') then
    update public.reminders
    set status = 'cancelled',
        updated_at = v_now
    where connection_id = new.id
      and user_id = new.user_id
      and reminder_type = 'pending_connection'
      and status = 'scheduled';

    update public.scheduled_jobs
    set status = 'cancelled',
        last_error = 'Cancelled automatically because connection status changed to ' || new.status,
        processed_at = v_now,
        updated_at = v_now
    where connection_id = new.id
      and user_id = new.user_id
      and job_type = 'pending_connection_reminder'
      and status = 'pending';
  end if;

  if (new.status = 'rejected' or new.follow_up_status = 'opted_out') then
    update public.scheduled_jobs
    set status = 'cancelled',
        last_error = 'Cancelled automatically because contact opted out or declined connection.',
        processed_at = v_now,
        updated_at = v_now
    where connection_id = new.id
      and user_id = new.user_id
      and job_type in ('follow_up_email', 'follow_up_message')
      and status = 'pending';
  end if;

  return new;
end;
$$;

revoke all on function public.cancel_jobs_on_connection_change()
  from public, anon, authenticated;
grant execute on function public.cancel_jobs_on_connection_change() to service_role;

create or replace function public.cancel_jobs_on_lead_opt_out()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
begin
  if (new.opted_out_at is not null and old.opted_out_at is null)
     or (new.communication_consent = false and old.communication_consent = true) then
    update public.scheduled_jobs
    set status = 'cancelled',
        last_error = 'Lead opted out of automated follow-ups.',
        processed_at = v_now,
        updated_at = v_now
    where lead_submission_id = new.id
      and user_id = new.owner_user_id
      and status = 'pending';

    if new.connection_id is not null then
      update public.connections
      set follow_up_status = 'opted_out',
          updated_at = v_now
      where id = new.connection_id
        and user_id = new.owner_user_id;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.cancel_jobs_on_lead_opt_out()
  from public, anon, authenticated;
grant execute on function public.cancel_jobs_on_lead_opt_out() to service_role;

create or replace function public.validate_lead_submission_connection_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.connection_id is not null then
    if not exists (
      select 1
      from public.connections c
      where c.id = new.connection_id
        and c.user_id = new.owner_user_id
    ) then
      raise exception 'Connection does not belong to lead submission owner.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.validate_lead_submission_connection_owner()
  from public, anon, authenticated;
grant execute on function public.validate_lead_submission_connection_owner()
  to service_role;

drop trigger if exists trg_validate_lead_submission_connection_owner on public.lead_submissions;
create trigger trg_validate_lead_submission_connection_owner
  before insert or update on public.lead_submissions
  for each row execute function public.validate_lead_submission_connection_owner();

-- ============================================================================
-- 5. CRITICAL: Prevent Workspace Admin -> Owner Escalation & Member Reassignment
-- ============================================================================
create or replace function public.protect_workspace_ownership()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
begin
  if v_caller is not null then
    if new.owner_user_id is distinct from old.owner_user_id then
      raise exception 'Workspace ownership cannot be reassigned directly.'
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
  end if;

  return new;
end;
$$;

revoke all on function public.protect_workspace_ownership() from public, anon;
grant execute on function public.protect_workspace_ownership() to authenticated, service_role;

drop trigger if exists trg_protect_workspace_ownership on public.workspaces;
create trigger trg_protect_workspace_ownership
  before update on public.workspaces
  for each row execute function public.protect_workspace_ownership();

create or replace function public.protect_workspace_member_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
begin
  if v_caller is not null then
    if new.workspace_id is distinct from old.workspace_id
       or new.user_id is distinct from old.user_id then
      raise exception 'Workspace membership identity cannot be reassigned.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_workspace_member_identity() from public, anon;
grant execute on function public.protect_workspace_member_identity() to authenticated, service_role;

drop trigger if exists trg_protect_workspace_member_identity on public.workspace_members;
create trigger trg_protect_workspace_member_identity
  before update on public.workspace_members
  for each row execute function public.protect_workspace_member_identity();

-- ============================================================================
-- 6. HIGH: Fix `connections` & `meeting_notes` Workspace RLS & Ownership Guard
-- ============================================================================
create or replace function public.protect_tenant_row_ownership()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
begin
  if v_caller is not null then
    if new.user_id is distinct from old.user_id then
      raise exception 'Row owner user_id cannot be reassigned.'
        using errcode = '42501';
    end if;

    if new.workspace_id is distinct from old.workspace_id then
      if old.user_id <> v_caller then
        raise exception 'Only the record owner may move records between workspaces.'
          using errcode = '42501';
      end if;
      if new.workspace_id is not null and not public.is_workspace_member(new.workspace_id) then
        raise exception 'Target workspace membership is required.'
          using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_tenant_row_ownership() from public, anon;
grant execute on function public.protect_tenant_row_ownership() to authenticated, service_role;

drop trigger if exists trg_protect_connections_ownership on public.connections;
create trigger trg_protect_connections_ownership
  before update on public.connections
  for each row execute function public.protect_tenant_row_ownership();

drop trigger if exists trg_protect_meeting_notes_ownership on public.meeting_notes;
create trigger trg_protect_meeting_notes_ownership
  before update on public.meeting_notes
  for each row execute function public.protect_tenant_row_ownership();

drop policy if exists "connections_update_own" on public.connections;
create policy "connections_update_own"
  on public.connections for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        ((select auth.uid()) = user_id and public.is_workspace_member(workspace_id))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        ((select auth.uid()) = user_id and public.is_workspace_member(workspace_id))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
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
        ((select auth.uid()) = user_id and public.is_workspace_member(workspace_id))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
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
        ((select auth.uid()) = user_id and public.is_workspace_member(workspace_id))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        ((select auth.uid()) = user_id and public.is_workspace_member(workspace_id))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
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
        ((select auth.uid()) = user_id and public.is_workspace_member(workspace_id))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  );

-- ============================================================================
-- 7. HIGH: Narrow `profile-media` Storage SELECT policy to prevent bucket listing
--    Public URLs (`/storage/v1/object/public/profile-media/...`) remain accessible
--    via `public = true`, while `anon` and other users cannot enumerate user UUIDs.
-- ============================================================================
drop policy if exists "profile_media_public_read" on storage.objects;
drop policy if exists "profile_media_select_own" on storage.objects;

create policy "profile_media_select_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

-- ============================================================================
-- 8. HIGH: Cross-table `username_slug` uniqueness + `workspace_cards.vcard_theme` lock
-- ============================================================================
create or replace function public.enforce_cross_table_slug_uniqueness()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text := lower(trim(coalesce(new.username_slug, '')));
begin
  if v_slug = '' then
    return new;
  end if;

  if tg_table_name = 'profiles' then
    if exists (
      select 1
      from public.workspace_cards wc
      where wc.username_slug is not null
        and lower(wc.username_slug) = v_slug
    ) then
      raise exception 'This public handle is already claimed by a workspace card.'
        using errcode = '23505';
    end if;
  elsif tg_table_name = 'workspace_cards' then
    if exists (
      select 1
      from public.profiles p
      where p.username_slug is not null
        and lower(p.username_slug) = v_slug
    ) then
      raise exception 'This public handle is already claimed by an individual profile.'
        using errcode = '23505';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_cross_table_slug_uniqueness()
  from public, anon, authenticated;
grant execute on function public.enforce_cross_table_slug_uniqueness()
  to service_role;

drop trigger if exists trg_profiles_cross_slug_unique on public.profiles;
create trigger trg_profiles_cross_slug_unique
  before insert or update of username_slug on public.profiles
  for each row execute function public.enforce_cross_table_slug_uniqueness();

drop trigger if exists trg_workspace_cards_cross_slug_unique on public.workspace_cards;
create trigger trg_workspace_cards_cross_slug_unique
  before insert or update of username_slug on public.workspace_cards
  for each row execute function public.enforce_cross_table_slug_uniqueness();

create or replace function public.enforce_workspace_card_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_entitled_tier text := 'basic';
  v_entitled_rank int := 0;
  v_required_rank int := 0;
begin
  select w.owner_user_id into v_owner_id
  from public.workspaces w
  where w.id = new.workspace_id;

  if v_owner_id is not null then
    select coalesce(ue.tier, 'basic') into v_entitled_tier
    from public.user_entitlements ue
    where ue.user_id = v_owner_id;
  end if;

  v_entitled_rank := case coalesce(v_entitled_tier, 'basic')
    when 'basic' then 0
    when 'standard' then 1
    when 'premium' then 2
    when 'platinum' then 3
    else 0
  end;

  v_required_rank := case coalesce(new.vcard_theme, 'basic_classic')
    when 'basic_classic' then 0
    when 'basic_minimal' then 0
    when 'standard_slate' then 1
    when 'premium_cobalt' then 2
    when 'platinum_obsidian' then 3
    else -1
  end;

  if v_required_rank < 0 then
    raise exception 'Unsupported workspace card theme.'
      using errcode = '22023';
  end if;

  if v_required_rank > v_entitled_rank then
    raise exception 'Selected V-Card theme requires a higher subscription plan.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_workspace_card_entitlement()
  from public, anon, authenticated;
grant execute on function public.enforce_workspace_card_entitlement()
  to service_role;

drop trigger if exists trg_workspace_cards_entitlement on public.workspace_cards;
create trigger trg_workspace_cards_entitlement
  before insert or update of vcard_theme on public.workspace_cards
  for each row execute function public.enforce_workspace_card_entitlement();

-- ============================================================================
-- 9. Missing `set_updated_at()` triggers, `service_role` grant, and FK indexes
-- ============================================================================
drop trigger if exists set_workspaces_updated_at on public.workspaces;
create trigger set_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

drop trigger if exists set_workspace_invitations_updated_at on public.workspace_invitations;
create trigger set_workspace_invitations_updated_at
  before update on public.workspace_invitations
  for each row execute function public.set_updated_at();

drop trigger if exists set_workspace_cards_updated_at on public.workspace_cards;
create trigger set_workspace_cards_updated_at
  before update on public.workspace_cards
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.sharing_configs to service_role;

create index if not exists idx_connections_workspace_meeting
  on public.connections (workspace_id, meeting_at desc)
  where workspace_id is not null;

create index if not exists idx_meeting_notes_workspace_date
  on public.meeting_notes (workspace_id, meeting_date desc)
  where workspace_id is not null;

create index if not exists idx_reminders_workspace_time
  on public.reminders (workspace_id, remind_at asc)
  where workspace_id is not null;

create index if not exists idx_notifications_connection_id
  on public.notifications (connection_id)
  where connection_id is not null;

create index if not exists idx_user_settings_active_workspace_id
  on public.user_settings (active_workspace_id)
  where active_workspace_id is not null;

create index if not exists idx_workspace_invitations_email_lower
  on public.workspace_invitations (lower(email));

create index if not exists idx_workspace_invitations_invited_by
  on public.workspace_invitations (invited_by);

create index if not exists idx_workspace_members_invited_by
  on public.workspace_members (invited_by)
  where invited_by is not null;

create index if not exists idx_public_rate_limits_window_start
  on public.public_rate_limits (window_start);
