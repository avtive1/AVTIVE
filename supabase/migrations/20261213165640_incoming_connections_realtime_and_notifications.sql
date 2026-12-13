-- Avtive Incoming Connections — Clear Notification Copy & Supabase Realtime Delivery
-- Forward-only additive migration. Preserves all existing data, RLS policies,
-- and service_role-only execution guards on public.submit_public_lead.

-- ============================================================================
-- 1. Update public.submit_public_lead notification copy while preserving exact
--    12-parameter signature, workspace routing, idempotency, and service_role lock
-- ============================================================================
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

  v_source_label := case p_source
    when 'qr_code' then 'QR code'
    when 'nfc' then 'NFC'
    else 'shared link'
  end;

  insert into public.notifications (user_id, type, title, body, connection_id)
  values (
    v_owner_id,
    'lead_captured',
    'New Connection Received',
    v_clean_name || ' has shared their contact details with you via ' || v_source_label || '.',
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

-- Re-assert strict server-only RPC execution grants (service_role only)
revoke all on function public.submit_public_lead(
  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text
) from public, anon, authenticated;

grant execute on function public.submit_public_lead(
  text, text, text, text, text, text, text, text, jsonb, boolean, timestamptz, text
) to service_role;

-- ============================================================================
-- 2. Enable Supabase Realtime (RLS-enforced) on connections & notifications
-- ============================================================================
do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'connections'
    ) then
      alter publication supabase_realtime add table public.connections;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end;
$$;
