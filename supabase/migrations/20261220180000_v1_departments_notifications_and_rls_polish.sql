-- ============================================================================
-- AVTIVE V1 — Forward-Only Migration #15:
-- Manager Department Isolation, Viewer Action-Level RLS, Anti-Spoofing
-- Department Scope Trigger, and Notification Preferences Enforcement in RPCs.
--
-- Strictly additive & forward-only: preserves all existing users & records.
-- ============================================================================

-- 1. Add department_name to meeting_recordings and reminders + partial department indexes
alter table public.meeting_recordings
  add column if not exists department_name text;

alter table public.reminders
  add column if not exists department_name text;

create index if not exists idx_contacts_ws_dept
  on public.contacts (workspace_id, lower(trim(department_name)))
  where workspace_id is not null and department_name is not null;

create index if not exists idx_connections_ws_dept
  on public.connections (workspace_id, lower(trim(department_name)))
  where workspace_id is not null and department_name is not null;

create index if not exists idx_meeting_notes_ws_dept
  on public.meeting_notes (workspace_id, lower(trim(department_name)))
  where workspace_id is not null and department_name is not null;

create index if not exists idx_meeting_recordings_ws_dept
  on public.meeting_recordings (workspace_id, lower(trim(department_name)))
  where workspace_id is not null and department_name is not null;

create index if not exists idx_reminders_ws_dept
  on public.reminders (workspace_id, lower(trim(department_name)))
  where workspace_id is not null and department_name is not null;

-- 2. Action-level Viewer share verification helper (`allowed_actions` JSONB check)
create or replace function public.can_viewer_perform_action(
  p_workspace_id uuid,
  p_module text,
  p_action text,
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
      and wm.role = 'viewer'
      and s.module_key = p_module
      and s.revoked_at is null
      and w.status = 'active'
      and w.archived_at is null
      and (s.record_id is null or s.record_id = p_record_id)
      and coalesce(s.allowed_actions, '["view"]'::jsonb) ? p_action
  );
$$;

revoke all on function public.can_viewer_perform_action(uuid, text, text, uuid) from public, anon;
grant execute on function public.can_viewer_perform_action(uuid, text, text, uuid) to authenticated, service_role;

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
  select public.can_viewer_perform_action(p_workspace_id, p_module, 'view', p_record_id);
$$;

revoke all on function public.can_viewer_access_record(uuid, text, uuid) from public, anon;
grant execute on function public.can_viewer_access_record(uuid, text, uuid) to authenticated, service_role;

-- 3. Helper checking whether caller is a Manager assigned to a record's department
create or replace function public.is_workspace_manager_of_department(
  p_workspace_id uuid,
  p_department_name text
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
      and wm.role = 'manager'
      and w.status = 'active'
      and w.archived_at is null
      and wm.department_name is not null
      and trim(wm.department_name) <> ''
      and p_department_name is not null
      and lower(trim(p_department_name)) = lower(trim(wm.department_name))
  );
$$;

revoke all on function public.is_workspace_manager_of_department(uuid, text) from public, anon;
grant execute on function public.is_workspace_manager_of_department(uuid, text) to authenticated, service_role;

-- 4. Anti-spoofing BEFORE INSERT/UPDATE trigger:
--    Managers and Members can NEVER override `department_name` via tampered payloads;
--    Postgres stamps their authoritative `workspace_members.department_name`.
create or replace function public.enforce_workspace_department_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_mem record;
begin
  if v_uid is null or new.workspace_id is null then
    return new;
  end if;

  select wm.role, wm.department_name
    into v_mem
  from public.workspace_members wm
  where wm.workspace_id = new.workspace_id
    and wm.user_id = v_uid
  limit 1;

  if not found then
    return new;
  end if;

  if v_mem.role in ('manager', 'member') then
    new.department_name := nullif(trim(coalesce(v_mem.department_name, '')), '');
  elsif new.department_name is not null then
    new.department_name := nullif(trim(new.department_name), '');
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_workspace_department_scope() from public, anon, authenticated;

-- Also lock down privilege-escalation trigger function from Migration #14
revoke all on function public.protect_workspace_member_privilege_escalation() from public, anon, authenticated;

drop trigger if exists trg_enforce_contacts_dept_scope on public.contacts;
create trigger trg_enforce_contacts_dept_scope
  before insert or update on public.contacts
  for each row execute function public.enforce_workspace_department_scope();

drop trigger if exists trg_enforce_connections_dept_scope on public.connections;
create trigger trg_enforce_connections_dept_scope
  before insert or update on public.connections
  for each row execute function public.enforce_workspace_department_scope();

drop trigger if exists trg_enforce_meeting_notes_dept_scope on public.meeting_notes;
create trigger trg_enforce_meeting_notes_dept_scope
  before insert or update on public.meeting_notes
  for each row execute function public.enforce_workspace_department_scope();

drop trigger if exists trg_enforce_meeting_recordings_dept_scope on public.meeting_recordings;
create trigger trg_enforce_meeting_recordings_dept_scope
  before insert or update on public.meeting_recordings
  for each row execute function public.enforce_workspace_department_scope();

drop trigger if exists trg_enforce_reminders_dept_scope on public.reminders;
create trigger trg_enforce_reminders_dept_scope
  before insert or update on public.reminders
  for each row execute function public.enforce_workspace_department_scope();

-- 5. Align SELECT/UPDATE/DELETE RLS across contacts, connections, meeting_notes,
--    meeting_recordings, and reminders for Manager department isolation & Viewer actions
drop policy if exists "contacts_update_scoped" on public.contacts;
create policy "contacts_update_scoped"
  on public.contacts for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
        or public.can_viewer_perform_action(workspace_id, 'contacts', 'edit', id)
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
        or public.can_viewer_perform_action(workspace_id, 'contacts', 'edit', id)
      )
    )
  );

drop policy if exists "contacts_delete_scoped" on public.contacts;
create policy "contacts_delete_scoped"
  on public.contacts for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
        or public.can_viewer_perform_action(workspace_id, 'contacts', 'delete', id)
      )
    )
  );

drop policy if exists "connections_update_own" on public.connections;
create policy "connections_update_own"
  on public.connections for update
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (user_id = (select auth.uid()) and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  )
  with check (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (user_id = (select auth.uid()) and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  );

drop policy if exists "connections_delete_own" on public.connections;
create policy "connections_delete_own"
  on public.connections for delete
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (user_id = (select auth.uid()) and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  );

drop policy if exists "meeting_notes_update_own" on public.meeting_notes;
create policy "meeting_notes_update_own"
  on public.meeting_notes for update
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (user_id = (select auth.uid()) and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
        or public.can_viewer_perform_action(workspace_id, 'smart_notes', 'edit', id)
      )
    )
  )
  with check (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (user_id = (select auth.uid()) and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
        or public.can_viewer_perform_action(workspace_id, 'smart_notes', 'edit', id)
      )
    )
  );

drop policy if exists "meeting_notes_delete_own" on public.meeting_notes;
create policy "meeting_notes_delete_own"
  on public.meeting_notes for delete
  to authenticated
  using (
    (workspace_id is null and user_id = (select auth.uid()))
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or (user_id = (select auth.uid()) and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
        or public.can_viewer_perform_action(workspace_id, 'smart_notes', 'delete', id)
      )
    )
  );

drop policy if exists "meeting_recordings_select_scoped" on public.meeting_recordings;
create policy "meeting_recordings_select_scoped"
  on public.meeting_recordings for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.is_workspace_record_visible_to_caller(
        workspace_id, user_id, 'smart_notes', coalesce(meeting_note_id, id), created_at, department_name
      )
    )
  );

drop policy if exists "meeting_recordings_update_own" on public.meeting_recordings;
create policy "meeting_recordings_update_own"
  on public.meeting_recordings for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  );

drop policy if exists "meeting_recordings_delete_own" on public.meeting_recordings;
create policy "meeting_recordings_delete_own"
  on public.meeting_recordings for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        public.has_workspace_role(workspace_id, array['owner', 'admin'])
        or ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['manager', 'member']))
        or public.is_workspace_manager_of_department(workspace_id, department_name)
      )
    )
  );

drop policy if exists "reminders_select_own" on public.reminders;
create policy "reminders_select_own"
  on public.reminders for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.is_workspace_record_visible_to_caller(
        workspace_id, user_id, 'follow_ups', id, created_at, department_name
      )
    )
  );

-- 6. Notification preferences SQL helper & enforcement in public RPCs (NTF.01–NTF.02)
create or replace function public.should_send_in_app_notification(
  p_user_id uuid,
  p_category text default 'networking'
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_prefs record;
begin
  if p_user_id is null then
    return false;
  end if;

  select
    in_app_enabled,
    workspace_events_in_app,
    networking_events_in_app
  into v_prefs
  from public.notification_preferences
  where user_id = p_user_id;

  if not found then
    return true;
  end if;

  if coalesce(v_prefs.in_app_enabled, true) = false then
    return false;
  end if;

  if p_category = 'workspace' then
    return coalesce(v_prefs.workspace_events_in_app, true);
  end if;

  return coalesce(v_prefs.networking_events_in_app, true);
end;
$$;

revoke all on function public.should_send_in_app_notification(uuid, text) from public, anon, authenticated;
grant execute on function public.should_send_in_app_notification(uuid, text) to service_role;

-- Update `submit_public_lead` to check `should_send_in_app_notification` & return `owner_user_id`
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
  v_source_label text;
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

  select p.id, coalesce(nullif(trim(p.name), ''), 'Avtive Member')
  into v_owner_id, v_owner_name
  from public.profiles p
  where p.is_public = true
    and p.username_slug is not null
    and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
    and not public.is_user_suspended(p.id)
  limit 1;

  if v_owner_id is null then
    select w.owner_user_id, coalesce(nullif(trim(wc.name), ''), w.name), w.id
    into v_owner_id, v_owner_name, v_workspace_id
    from public.workspace_cards wc
    join public.workspaces w on w.id = wc.workspace_id
    where wc.is_public = true
      and w.status = 'active'
      and w.archived_at is null
      and wc.username_slug is not null
      and lower(wc.username_slug) = lower(trim(coalesce(p_slug, '')))
      and not public.is_user_suspended(w.owner_user_id)
    limit 1;
  end if;

  if v_owner_id is null then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_workspace_id is not null then
    select coalesce(lcc.enabled, true)
    into v_capture_enabled
    from public.lead_capture_configs lcc
    where lcc.workspace_id = v_workspace_id;
  else
    select coalesce(lcc.enabled, true)
    into v_capture_enabled
    from public.lead_capture_configs lcc
    where lcc.user_id = v_owner_id
      and lcc.workspace_id is null;
  end if;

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

  insert into public.contacts (
    user_id,
    workspace_id,
    connection_id,
    relationship_type,
    full_name,
    email,
    phone,
    location,
    source
  ) values (
    v_owner_id,
    v_workspace_id,
    v_connection_id,
    'captured_contact',
    v_clean_name,
    v_clean_email,
    v_clean_phone,
    nullif(trim(coalesce(p_location, '')), ''),
    p_source
  );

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

  v_source_label := case p_source
    when 'qr_code' then 'QR code'
    when 'nfc' then 'NFC'
    else 'shared link'
  end;

  if public.should_send_in_app_notification(v_owner_id, 'networking') then
    insert into public.notifications (user_id, type, title, body, connection_id)
    values (
      v_owner_id,
      'lead_captured',
      'New Connection Received',
      v_clean_name || ' has shared their contact details with you via ' || v_source_label || '.',
      v_connection_id
    );
  end if;

  if p_communication_consent then
    if v_workspace_id is not null then
      select *
      into v_followup
      from public.follow_up_configs fc
      where fc.workspace_id = v_workspace_id;
    else
      select *
      into v_followup
      from public.follow_up_configs fc
      where fc.user_id = v_owner_id
        and fc.workspace_id is null;
    end if;

    if found then
      if v_followup.email_enabled and v_clean_email is not null then
        insert into public.scheduled_jobs (
          user_id,
          workspace_id,
          job_type,
          connection_id,
          lead_submission_id,
          idempotency_key,
          scheduled_for,
          payload
        ) values (
          v_owner_id,
          v_workspace_id,
          'follow_up_email',
          v_connection_id,
          v_submission_id,
          'followup-email:' || v_submission_id::text,
          v_now + make_interval(mins => greatest(0, coalesce(v_followup.email_delay_minutes, 0))),
          jsonb_build_object(
            'owner_name', v_owner_name,
            'workspace_id', v_workspace_id,
            'lead_name', v_clean_name,
            'lead_email', v_clean_email,
            'to', v_followup.email_to,
            'cc', v_followup.email_cc,
            'subject', v_followup.email_subject,
            'body', v_followup.email_body,
            'attachments', coalesce(v_followup.email_attachments, '[]'::jsonb)
          )
        )
        on conflict (idempotency_key) do nothing;
        v_has_followup := true;
      end if;

      if v_followup.message_enabled and (v_clean_phone is not null or v_clean_email is not null) then
        insert into public.scheduled_jobs (
          user_id,
          workspace_id,
          job_type,
          connection_id,
          lead_submission_id,
          idempotency_key,
          scheduled_for,
          payload
        ) values (
          v_owner_id,
          v_workspace_id,
          'follow_up_message',
          v_connection_id,
          v_submission_id,
          'followup-msg:' || v_submission_id::text,
          v_now + make_interval(mins => greatest(0, coalesce(v_followup.message_delay_minutes, 0))),
          jsonb_build_object(
            'owner_name', v_owner_name,
            'workspace_id', v_workspace_id,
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
      workspace_id,
      job_type,
      connection_id,
      reminder_id,
      idempotency_key,
      scheduled_for,
      payload
    ) values (
      v_owner_id,
      v_workspace_id,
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
    'owner_user_id', v_owner_id,
    'submission_id', v_submission_id,
    'connection_id', v_connection_id,
    'follow_up_scheduled', v_has_followup
  );
end;
$$;

revoke all on function public.submit_public_lead(
  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text
) from public, anon, authenticated;
grant execute on function public.submit_public_lead(
  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text
) to service_role;

-- Update `submit_public_recommendation` to respect `should_send_in_app_notification`
create or replace function public.submit_public_recommendation(
  p_token_hash text,
  p_rate_key text,
  p_recommender_name text,
  p_recommender_position text,
  p_rating integer,
  p_content text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_clean_hash text := trim(coalesce(p_token_hash, ''));
  v_clean_name text := trim(coalesce(p_recommender_name, ''));
  v_clean_pos text := trim(coalesce(p_recommender_position, ''));
  v_clean_content text := trim(coalesce(p_content, ''));
  v_hits integer;
  v_req record;
  v_rec_id uuid;
begin
  if char_length(v_clean_hash) < 32 or v_clean_name = '' or char_length(v_clean_content) < 10 then
    return jsonb_build_object('status', 'invalid_input');
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    return jsonb_build_object('status', 'invalid_rating');
  end if;

  insert into public.public_rate_limits (bucket_key, window_start, hit_count)
  values (left(trim(coalesce(p_rate_key, 'rec:unknown')), 120), v_now, 1)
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

  select *
  into v_req
  from public.recommendation_requests
  where token_hash = v_clean_hash
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_req.status <> 'pending' then
    return jsonb_build_object('status', 'already_submitted');
  end if;

  if v_req.expires_at < v_now then
    update public.recommendation_requests
    set status = 'expired', updated_at = v_now
    where id = v_req.id;
    return jsonb_build_object('status', 'expired');
  end if;

  insert into public.recommendations (
    request_id,
    owner_user_id,
    workspace_id,
    recommender_name,
    recommender_email,
    recommender_position,
    relationship,
    rating,
    content,
    status
  ) values (
    v_req.id,
    v_req.owner_user_id,
    v_req.workspace_id,
    v_clean_name,
    v_req.recommender_email,
    coalesce(nullif(v_clean_pos, ''), v_req.position),
    v_req.relationship,
    p_rating,
    v_clean_content,
    'pending_approval'
  )
  returning id into v_rec_id;

  update public.recommendation_requests
  set status = 'submitted', updated_at = v_now
  where id = v_req.id;

  if public.should_send_in_app_notification(v_req.owner_user_id, 'networking') then
    insert into public.notifications (user_id, type, title, body)
    values (
      v_req.owner_user_id,
      'recommendation_submitted',
      'New Recommendation Received',
      v_clean_name || ' submitted a ' || p_rating::text || '-star recommendation awaiting your approval.'
    );
  end if;

  return jsonb_build_object(
    'status', 'pending_approval',
    'recommendation_id', v_rec_id,
    'owner_user_id', v_req.owner_user_id
  );
end;
$$;

revoke all on function public.submit_public_recommendation(text, text, text, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.submit_public_recommendation(text, text, text, text, integer, text)
  to service_role;

-- Update `respond_to_connection` to respect `should_send_in_app_notification` & return `owner_user_id`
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

  if public.should_send_in_app_notification(v_conn.user_id, 'networking') then
    insert into public.notifications (user_id, type, title, body, connection_id)
    values (
      v_conn.user_id,
      'connection_responded',
      v_conn.contact_name || ' ' || p_decision || ' your connection',
      v_conn.contact_name || ' marked your connection request as ' || p_decision || '.',
      v_conn.id
    );
  end if;

  return jsonb_build_object(
    'status', 'updated',
    'decision', p_decision,
    'owner_user_id', v_conn.user_id,
    'connection_id', v_conn.id,
    'owner_name', coalesce(v_owner_name, 'Avtive Member'),
    'contact_name', v_conn.contact_name
  );
end;
$$;

revoke all on function public.respond_to_connection(text, text)
  from public, anon, authenticated;
grant execute on function public.respond_to_connection(text, text)
  to service_role;
