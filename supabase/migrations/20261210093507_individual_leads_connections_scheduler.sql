-- Stage 4: Individual Connections, Lead Capture, Follow-up Automation, Reminders & Persistent Scheduler
-- Strictly additive migration preserving all existing tables, rows, and company tables untouched.

-- 1. Individual Connections & History (PDF Page 10 Right Panel + Daily/Weekly/Monthly metrics)
create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_name text not null,
  contact_title text,
  contact_company text,
  contact_email text,
  contact_phone text,
  contact_website text,
  location text,
  meeting_at timestamptz not null default timezone('utc', now()),
  source text not null
    check (source in ('nfc', 'qr_code', 'shared_link', 'card_scan', 'manual')),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected')),
  follow_up_status text not null default 'none'
    check (follow_up_status in ('none', 'scheduled', 'sent', 'failed', 'opted_out')),
  notes text,
  card_scan_image_path text,
  dedupe_key text,
  response_token_hash text,
  responded_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_connections_user_meeting_at
  on public.connections (user_id, meeting_at desc);

create index if not exists idx_connections_user_status
  on public.connections (user_id, status);

create unique index if not exists idx_connections_user_dedupe_key
  on public.connections (user_id, dedupe_key)
  where dedupe_key is not null;

create unique index if not exists idx_connections_response_token_hash
  on public.connections (response_token_hash)
  where response_token_hash is not null;

drop trigger if exists set_connections_updated_at on public.connections;
create trigger set_connections_updated_at
  before update on public.connections
  for each row execute function public.set_updated_at();

alter table public.connections enable row level security;

revoke all on public.connections from public, anon;
grant select, insert, update, delete on public.connections to authenticated;
grant select, insert, update, delete on public.connections to service_role;

drop policy if exists "connections_select_own" on public.connections;
create policy "connections_select_own"
  on public.connections for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "connections_insert_own" on public.connections;
create policy "connections_insert_own"
  on public.connections for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "connections_update_own" on public.connections;
create policy "connections_update_own"
  on public.connections for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "connections_delete_own" on public.connections;
create policy "connections_delete_own"
  on public.connections for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Lead Capture Form Configuration (PDF Pages 30, 44, 48)
create table if not exists public.lead_capture_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  header_text text not null default 'Share your info back',
  disclaimer_text text not null default 'Avtive does not share or sell your data',
  button_text text not null default 'Connect',
  fields jsonb not null default '[
    {"id":"full_name","key":"full_name","label":"Full Name","type":"text","placeholder":"Your full name","enabled":true,"required":true,"order":0},
    {"id":"email","key":"email","label":"Email Address","type":"email","placeholder":"you@example.com","enabled":true,"required":true,"order":1},
    {"id":"phone","key":"phone","label":"Phone Number","type":"phone","placeholder":"(555) 000-0000","enabled":true,"required":false,"order":2}
  ]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_lead_capture_configs_updated_at on public.lead_capture_configs;
create trigger set_lead_capture_configs_updated_at
  before update on public.lead_capture_configs
  for each row execute function public.set_updated_at();

alter table public.lead_capture_configs enable row level security;

revoke all on public.lead_capture_configs from public, anon;
grant select, insert, update, delete on public.lead_capture_configs to authenticated;
grant select, insert, update, delete on public.lead_capture_configs to service_role;

drop policy if exists "lead_capture_configs_select_own" on public.lead_capture_configs;
create policy "lead_capture_configs_select_own"
  on public.lead_capture_configs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "lead_capture_configs_insert_own" on public.lead_capture_configs;
create policy "lead_capture_configs_insert_own"
  on public.lead_capture_configs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "lead_capture_configs_update_own" on public.lead_capture_configs;
create policy "lead_capture_configs_update_own"
  on public.lead_capture_configs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "lead_capture_configs_delete_own" on public.lead_capture_configs;
create policy "lead_capture_configs_delete_own"
  on public.lead_capture_configs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Lead Submissions (with offline sync deduplication via unique client_submission_id)
create table if not exists public.lead_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid references public.connections(id) on delete set null,
  source text not null
    check (source in ('nfc', 'qr_code', 'shared_link')),
  client_submission_id text not null,
  visitor_name text not null,
  visitor_email text,
  visitor_phone text,
  custom_fields jsonb not null default '{}'::jsonb,
  communication_consent boolean not null default true,
  opted_out_at timestamptz,
  submitted_offline_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  unique (owner_user_id, client_submission_id)
);

create index if not exists idx_lead_submissions_owner_created
  on public.lead_submissions (owner_user_id, created_at desc);

create index if not exists idx_lead_submissions_connection_id
  on public.lead_submissions (connection_id)
  where connection_id is not null;

alter table public.lead_submissions enable row level security;

revoke all on public.lead_submissions from public, anon;
grant select, insert, update, delete on public.lead_submissions to authenticated;
grant select, insert, update, delete on public.lead_submissions to service_role;

drop policy if exists "lead_submissions_select_own" on public.lead_submissions;
create policy "lead_submissions_select_own"
  on public.lead_submissions for select
  to authenticated
  using ((select auth.uid()) = owner_user_id);

drop policy if exists "lead_submissions_insert_own" on public.lead_submissions;
create policy "lead_submissions_insert_own"
  on public.lead_submissions for insert
  to authenticated
  with check ((select auth.uid()) = owner_user_id);

drop policy if exists "lead_submissions_update_own" on public.lead_submissions;
create policy "lead_submissions_update_own"
  on public.lead_submissions for update
  to authenticated
  using ((select auth.uid()) = owner_user_id)
  with check ((select auth.uid()) = owner_user_id);

drop policy if exists "lead_submissions_delete_own" on public.lead_submissions;
create policy "lead_submissions_delete_own"
  on public.lead_submissions for delete
  to authenticated
  using ((select auth.uid()) = owner_user_id);

-- 4. Follow-Up Message & Follow-Up Email Configuration (PDF Pages 16, 53)
create table if not exists public.follow_up_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,

  -- Follow Up Message (Page 16)
  message_enabled boolean not null default false,
  message_platform text not null default 'whatsapp'
    check (message_platform in ('whatsapp', 'sms', 'linkedin')),
  message_from_header text not null default '',
  message_body text not null default 'Hi {{owner_name}} and {{lead_name}}, You both connected via Avtive and this is an automatic intro. Reply to this message to continue the conversation.',
  message_cta text not null default 'WhatsApp/Call',
  message_delay_minutes integer not null default 0
    check (message_delay_minutes between 0 and 43200),
  message_extra_fields jsonb not null default '[]'::jsonb,

  -- Follow Up Email (Page 53)
  email_enabled boolean not null default false,
  email_to text not null default '{{lead_email}}',
  email_cc text not null default '',
  email_subject text not null default '{{owner_name}} <> {{lead_name}} | Avtive Intro',
  email_body text not null default 'Hi {{owner_name}} and {{lead_name}}, You both connected via Avtive and this is an automatic email intro. Reply to this email to continue the conversation.',
  email_delay_minutes integer not null default 0
    check (email_delay_minutes between 0 and 43200),
  email_extra_fields jsonb not null default '[]'::jsonb,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_follow_up_configs_updated_at on public.follow_up_configs;
create trigger set_follow_up_configs_updated_at
  before update on public.follow_up_configs
  for each row execute function public.set_updated_at();

alter table public.follow_up_configs enable row level security;

revoke all on public.follow_up_configs from public, anon;
grant select, insert, update, delete on public.follow_up_configs to authenticated;
grant select, insert, update, delete on public.follow_up_configs to service_role;

drop policy if exists "follow_up_configs_select_own" on public.follow_up_configs;
create policy "follow_up_configs_select_own"
  on public.follow_up_configs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "follow_up_configs_insert_own" on public.follow_up_configs;
create policy "follow_up_configs_insert_own"
  on public.follow_up_configs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "follow_up_configs_update_own" on public.follow_up_configs;
create policy "follow_up_configs_update_own"
  on public.follow_up_configs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "follow_up_configs_delete_own" on public.follow_up_configs;
create policy "follow_up_configs_delete_own"
  on public.follow_up_configs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. Personal & Pending-Connection Reminders
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reminder_type text not null
    check (reminder_type in ('personal', 'pending_connection')),
  connection_id uuid references public.connections(id) on delete cascade,
  person_name text not null,
  title text,
  remind_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'sent', 'cancelled', 'failed')),
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_reminders_user_remind_at
  on public.reminders (user_id, remind_at asc);

create index if not exists idx_reminders_connection_id
  on public.reminders (connection_id)
  where connection_id is not null;

-- Prevent duplicate active pending-connection reminders for the same connection
create unique index if not exists idx_reminders_unique_active_pending_conn
  on public.reminders (user_id, connection_id)
  where reminder_type = 'pending_connection'
    and status = 'scheduled'
    and connection_id is not null;

drop trigger if exists set_reminders_updated_at on public.reminders;
create trigger set_reminders_updated_at
  before update on public.reminders
  for each row execute function public.set_updated_at();

alter table public.reminders enable row level security;

revoke all on public.reminders from public, anon;
grant select, insert, update, delete on public.reminders to authenticated;
grant select, insert, update, delete on public.reminders to service_role;

drop policy if exists "reminders_select_own" on public.reminders;
create policy "reminders_select_own"
  on public.reminders for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "reminders_insert_own" on public.reminders;
create policy "reminders_insert_own"
  on public.reminders for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "reminders_update_own" on public.reminders;
create policy "reminders_update_own"
  on public.reminders for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "reminders_delete_own" on public.reminders;
create policy "reminders_delete_own"
  on public.reminders for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 6. Persistent Scheduled Jobs Queue (independent of browser tab staying open)
create table if not exists public.scheduled_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_type text not null
    check (job_type in (
      'follow_up_email',
      'follow_up_message',
      'personal_reminder',
      'pending_connection_reminder'
    )),
  connection_id uuid references public.connections(id) on delete cascade,
  lead_submission_id uuid references public.lead_submissions(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete cascade,
  idempotency_key text not null unique,
  scheduled_for timestamptz not null,
  status text not null default 'pending'
    check (status in (
      'pending',
      'processing',
      'sent',
      'cancelled',
      'failed',
      'provider_unconfigured'
    )),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_scheduled_jobs_due
  on public.scheduled_jobs (scheduled_for asc)
  where status = 'pending';

create index if not exists idx_scheduled_jobs_user_scheduled
  on public.scheduled_jobs (user_id, scheduled_for desc);

create index if not exists idx_scheduled_jobs_connection_id
  on public.scheduled_jobs (connection_id)
  where connection_id is not null;

create index if not exists idx_scheduled_jobs_lead_submission_id
  on public.scheduled_jobs (lead_submission_id)
  where lead_submission_id is not null;

create index if not exists idx_scheduled_jobs_reminder_id
  on public.scheduled_jobs (reminder_id)
  where reminder_id is not null;

drop trigger if exists set_scheduled_jobs_updated_at on public.scheduled_jobs;
create trigger set_scheduled_jobs_updated_at
  before update on public.scheduled_jobs
  for each row execute function public.set_updated_at();

alter table public.scheduled_jobs enable row level security;

revoke all on public.scheduled_jobs from public, anon;
grant select, insert, update, delete on public.scheduled_jobs to authenticated;
grant select, insert, update, delete on public.scheduled_jobs to service_role;

drop policy if exists "scheduled_jobs_select_own" on public.scheduled_jobs;
create policy "scheduled_jobs_select_own"
  on public.scheduled_jobs for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "scheduled_jobs_insert_own" on public.scheduled_jobs;
create policy "scheduled_jobs_insert_own"
  on public.scheduled_jobs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "scheduled_jobs_update_own" on public.scheduled_jobs;
create policy "scheduled_jobs_update_own"
  on public.scheduled_jobs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "scheduled_jobs_delete_own" on public.scheduled_jobs;
create policy "scheduled_jobs_delete_own"
  on public.scheduled_jobs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 7. In-App Notifications (for reminders, new leads, and connection responses)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null
    check (type in (
      'lead_captured',
      'connection_responded',
      'personal_reminder',
      'pending_connection_reminder',
      'follow_up_status'
    )),
  title text not null,
  body text not null,
  connection_id uuid references public.connections(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

create index if not exists idx_notifications_user_unread
  on public.notifications (user_id)
  where read_at is null;

alter table public.notifications enable row level security;

revoke all on public.notifications from public, anon;
grant select, insert, update, delete on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "notifications_insert_own" on public.notifications;
create policy "notifications_insert_own"
  on public.notifications for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own"
  on public.notifications for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 8. Server-only Public Rate Limits table (ZERO client grants)
create table if not exists public.public_rate_limits (
  bucket_key text primary key,
  window_start timestamptz not null default timezone('utc', now()),
  hit_count integer not null default 1 check (hit_count >= 0)
);

alter table public.public_rate_limits enable row level security;

revoke all on public.public_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.public_rate_limits to service_role;

-- 9. Lifecycle Triggers: Automatically cancel obsolete scheduled jobs & reminders
create or replace function public.cancel_jobs_on_connection_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status <> 'pending' then
    update public.reminders
    set status = 'cancelled',
        updated_at = timezone('utc', now())
    where connection_id = new.id
      and reminder_type = 'pending_connection'
      and status = 'scheduled';

    update public.scheduled_jobs
    set status = 'cancelled',
        processed_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    where connection_id = new.id
      and job_type = 'pending_connection_reminder'
      and status = 'pending';
  end if;

  if new.follow_up_status = 'opted_out' or new.status = 'rejected' then
    update public.scheduled_jobs
    set status = 'cancelled',
        processed_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    where connection_id = new.id
      and job_type in ('follow_up_email', 'follow_up_message')
      and status = 'pending';
  end if;

  return new;
end;
$$;

revoke all on function public.cancel_jobs_on_connection_change() from public, anon;
grant execute on function public.cancel_jobs_on_connection_change() to authenticated, service_role;

drop trigger if exists trg_cancel_jobs_on_connection_change on public.connections;
create trigger trg_cancel_jobs_on_connection_change
  after update of status, follow_up_status on public.connections
  for each row execute function public.cancel_jobs_on_connection_change();

create or replace function public.cancel_jobs_on_lead_opt_out()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.opted_out_at is not null or new.communication_consent = false then
    update public.scheduled_jobs
    set status = 'cancelled',
        processed_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    where lead_submission_id = new.id
      and job_type in ('follow_up_email', 'follow_up_message')
      and status = 'pending';

    if new.connection_id is not null then
      update public.connections
      set follow_up_status = 'opted_out',
          updated_at = timezone('utc', now())
      where id = new.connection_id;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.cancel_jobs_on_lead_opt_out() from public, anon;
grant execute on function public.cancel_jobs_on_lead_opt_out() to authenticated, service_role;

drop trigger if exists trg_cancel_jobs_on_lead_opt_out on public.lead_submissions;
create trigger trg_cancel_jobs_on_lead_opt_out
  after update of opted_out_at, communication_consent on public.lead_submissions
  for each row execute function public.cancel_jobs_on_lead_opt_out();

-- 10. Update public.get_public_card(p_slug) to include whitelisted Lead Capture config only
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
  )
  from public.profiles p
  left join public.company_profiles cp on cp.user_id = p.id
  left join public.user_settings us on us.user_id = p.id
  left join public.contact_information ci on ci.user_id = p.id
  left join public.profile_expertise_skills pe on pe.user_id = p.id
  left join public.lead_capture_configs lcc on lcc.user_id = p.id
  where p.is_public = true
    and p.username_slug is not null
    and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
  limit 1;
$$;

revoke all on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated, service_role;

-- 11. Atomic Public Lead Submission RPC (rate-limited, deduplicated, auto-schedules follow-ups & pending reminders)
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

  -- Sliding-window rate limit: max 10 submissions per 15 minutes per IP+slug bucket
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

  -- Resolve public owner profile
  select p.id, coalesce(nullif(trim(p.name), ''), 'Avtive Member')
  into v_owner_id, v_owner_name
  from public.profiles p
  where p.is_public = true
    and p.username_slug is not null
    and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
  limit 1;

  if v_owner_id is null then
    return jsonb_build_object('status', 'not_found');
  end if;

  -- Respect lead capture toggle
  select coalesce(lcc.enabled, true)
  into v_capture_enabled
  from public.lead_capture_configs lcc
  where lcc.user_id = v_owner_id;

  if coalesce(v_capture_enabled, true) = false then
    return jsonb_build_object('status', 'disabled');
  end if;

  -- Idempotency check for offline queue retries / double-clicks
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

  -- Create real pending connection (never auto-accepted)
  insert into public.connections (
    user_id,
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

  -- Record lead submission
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

  -- Notify card owner immediately in-app
  insert into public.notifications (user_id, type, title, body, connection_id)
  values (
    v_owner_id,
    'lead_captured',
    'New connection from ' || v_clean_name,
    v_clean_name || ' shared their contact via ' || replace(p_source, '_', ' ') || '.',
    v_connection_id
  );

  -- Schedule follow-up email and/or message when enabled and visitor consented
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

  -- Schedule pending-connection reminder if enabled in user_settings (default: enabled, 30 min)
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
      reminder_type,
      connection_id,
      person_name,
      title,
      remind_at,
      status
    ) values (
      v_owner_id,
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

-- 12. Recipient Connection Response RPCs (/c/[token] Accept / Reject without private table exposure)
create or replace function public.get_connection_invite_summary(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'status', c.status,
    'contact_name', c.contact_name,
    'owner_name', coalesce(nullif(trim(p.name), ''), 'Avtive Member'),
    'owner_title', p.title,
    'owner_slug', p.username_slug,
    'created_at', c.created_at,
    'responded_at', c.responded_at
  )
  from public.connections c
  join public.profiles p on p.id = c.user_id
  where c.response_token_hash = trim(coalesce(p_token_hash, ''))
    and length(trim(coalesce(p_token_hash, ''))) >= 32
  limit 1;
$$;

revoke all on function public.get_connection_invite_summary(text) from public;
grant execute on function public.get_connection_invite_summary(text) to anon, authenticated, service_role;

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
  if p_decision not in ('accepted', 'rejected') then
    return jsonb_build_object('status', 'invalid_decision');
  end if;

  if length(trim(coalesce(p_token_hash, ''))) < 32 then
    return jsonb_build_object('status', 'not_found');
  end if;

  select c.id, c.user_id, c.contact_name, c.status
  into v_conn
  from public.connections c
  where c.response_token_hash = trim(p_token_hash)
  limit 1;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  update public.connections
  set status = p_decision,
      responded_at = v_now,
      updated_at = v_now
  where id = v_conn.id;

  select coalesce(nullif(trim(p.name), ''), 'Avtive Member')
  into v_owner_name
  from public.profiles p
  where p.id = v_conn.user_id;

  insert into public.notifications (user_id, type, title, body, connection_id)
  values (
    v_conn.user_id,
    'connection_responded',
    v_conn.contact_name || ' ' || p_decision || ' your connection',
    'Connection status updated to ' || p_decision || '.',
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

revoke all on function public.respond_to_connection(text, text) from public;
grant execute on function public.respond_to_connection(text, text) to anon, authenticated, service_role;
