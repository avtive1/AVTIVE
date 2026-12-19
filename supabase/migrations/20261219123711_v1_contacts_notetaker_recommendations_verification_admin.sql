-- ============================================================================
-- AVTIVE V1 — Migration B: Contact Management, Smart Notes AI Notetaker &
-- Recordings, AI Action Items & Responsible Reminders, Recommendations,
-- Identity Verification, Notification Preferences, Data Exports,
-- Platform Admin Panel, Account Lifecycle, & Updated Public Card/Lead RPCs.
-- Strictly additive & forward-only: preserves all existing users & records.
-- ============================================================================

-- 1. Fix workspace_cards theme trigger to recognize all app hyphenated & legacy theme IDs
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

  v_required_rank := case lower(trim(coalesce(new.vcard_theme, 'basic-classic')))
    when 'basic' then 0
    when 'basic-classic' then 0
    when 'basic_classic' then 0
    when 'basic-teal' then 0
    when 'basic_minimal' then 0
    when 'standard' then 1
    when 'standard-skyline' then 1
    when 'standard_slate' then 1
    when 'premium' then 2
    when 'premium-gold' then 2
    when 'premium_cobalt' then 2
    when 'platinum' then 3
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

-- 2. Contact Management (CON.01–CON.02) + Department Tagging on Connections & Notes
alter table public.connections
  add column if not exists department_name text;

alter table public.meeting_notes
  add column if not exists department_name text,
  add column if not exists ai_people jsonb not null default '[]'::jsonb,
  add column if not exists ai_opportunities jsonb not null default '[]'::jsonb,
  add column if not exists ai_follow_up_suggestions jsonb not null default '[]'::jsonb;

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  connection_id uuid references public.connections(id) on delete set null,
  matched_avtive_user_id uuid references auth.users(id) on delete set null,
  relationship_type text not null default 'captured_contact'
    check (relationship_type in ('captured_contact', 'confirmed_avtive_connection')),
  full_name text not null check (char_length(trim(full_name)) between 1 and 140),
  title text,
  company text,
  email text,
  phone text,
  website text,
  handle text,
  location text,
  category text,
  notes text,
  source text not null default 'manual'
    check (source in ('nfc', 'qr_code', 'shared_link', 'card_scan', 'manual')),
  is_disconnected boolean not null default false,
  disconnected_at timestamptz,
  department_name text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_contacts_user_workspace
  on public.contacts (user_id, workspace_id, created_at desc);

create index if not exists idx_contacts_workspace
  on public.contacts (workspace_id, created_at desc)
  where workspace_id is not null;

create index if not exists idx_contacts_connection_id
  on public.contacts (connection_id)
  where connection_id is not null;

create index if not exists idx_contacts_matched_user
  on public.contacts (matched_avtive_user_id)
  where matched_avtive_user_id is not null;

drop trigger if exists set_contacts_updated_at on public.contacts;
create trigger set_contacts_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

drop trigger if exists trg_protect_contacts_ownership on public.contacts;
create trigger trg_protect_contacts_ownership
  before update on public.contacts
  for each row execute function public.protect_tenant_row_ownership();

alter table public.contacts enable row level security;
revoke all on public.contacts from public, anon;
grant select, insert, update, delete on public.contacts to authenticated;
grant select, insert, update, delete on public.contacts to service_role;

drop policy if exists "contacts_select_scoped" on public.contacts;
create policy "contacts_select_scoped"
  on public.contacts for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.is_workspace_record_visible_to_caller(
        workspace_id, user_id, 'contacts', id, created_at, department_name
      )
    )
  );

drop policy if exists "contacts_insert_scoped" on public.contacts;
create policy "contacts_insert_scoped"
  on public.contacts for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      workspace_id is null
      or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "contacts_update_scoped" on public.contacts;
create policy "contacts_update_scoped"
  on public.contacts for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member']))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and (
        ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member']))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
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
        ((select auth.uid()) = user_id and public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member']))
        or public.has_workspace_role(workspace_id, array['owner', 'admin'])
      )
    )
  );

create table if not exists public.contact_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  color text not null default '#335CFF',
  created_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_contact_tags_personal_name
  on public.contact_tags (user_id, lower(name))
  where workspace_id is null;

create unique index if not exists idx_contact_tags_workspace_name
  on public.contact_tags (workspace_id, lower(name))
  where workspace_id is not null;

alter table public.contact_tags enable row level security;
revoke all on public.contact_tags from public, anon;
grant select, insert, update, delete on public.contact_tags to authenticated;
grant select, insert, update, delete on public.contact_tags to service_role;

drop policy if exists "contact_tags_select_scoped" on public.contact_tags;
create policy "contact_tags_select_scoped"
  on public.contact_tags for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "contact_tags_insert_scoped" on public.contact_tags;
create policy "contact_tags_insert_scoped"
  on public.contact_tags for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      workspace_id is null
      or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "contact_tags_delete_scoped" on public.contact_tags;
create policy "contact_tags_delete_scoped"
  on public.contact_tags for delete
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

create table if not exists public.contact_tag_assignments (
  contact_id uuid not null references public.contacts(id) on delete cascade,
  tag_id uuid not null references public.contact_tags(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (contact_id, tag_id)
);

create index if not exists idx_contact_tag_assignments_tag
  on public.contact_tag_assignments (tag_id);

alter table public.contact_tag_assignments enable row level security;
revoke all on public.contact_tag_assignments from public, anon;
grant select, insert, delete on public.contact_tag_assignments to authenticated;
grant select, insert, delete on public.contact_tag_assignments to service_role;

drop policy if exists "contact_tag_assignments_select" on public.contact_tag_assignments;
create policy "contact_tag_assignments_select"
  on public.contact_tag_assignments for select
  to authenticated
  using (
    exists (
      select 1 from public.contacts c where c.id = contact_id
    )
  );

drop policy if exists "contact_tag_assignments_insert" on public.contact_tag_assignments;
create policy "contact_tag_assignments_insert"
  on public.contact_tag_assignments for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.contacts c
      where c.id = contact_id
        and (
          (c.workspace_id is null and c.user_id = (select auth.uid()))
          or (c.workspace_id is not null and public.has_workspace_role(c.workspace_id, array['owner', 'admin', 'manager', 'member']))
        )
    )
  );

drop policy if exists "contact_tag_assignments_delete" on public.contact_tag_assignments;
create policy "contact_tag_assignments_delete"
  on public.contact_tag_assignments for delete
  to authenticated
  using (
    exists (
      select 1
      from public.contacts c
      where c.id = contact_id
        and (
          (c.workspace_id is null and c.user_id = (select auth.uid()))
          or (c.workspace_id is not null and public.has_workspace_role(c.workspace_id, array['owner', 'admin', 'manager', 'member']))
        )
    )
  );

-- Upgrade connections & meeting_notes SELECT RLS to respect Viewer explicit shares,
-- Manager department scope, and Rejoined member prior-data cutoff
drop policy if exists "connections_select_own" on public.connections;
create policy "connections_select_own"
  on public.connections for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.is_workspace_record_visible_to_caller(
        workspace_id, user_id, 'contacts', id, created_at, department_name
      )
    )
  );

drop policy if exists "meeting_notes_select_own" on public.meeting_notes;
create policy "meeting_notes_select_own"
  on public.meeting_notes for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.is_workspace_record_visible_to_caller(
        workspace_id, user_id, 'smart_notes', id, created_at, department_name
      )
    )
  );

-- 3. Smart Notes AI Notetaker Recordings & AI Commitments (NOTE.01–NOTE.06, REM.01–REM.06)
create table if not exists public.meeting_recordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  meeting_note_id uuid references public.meeting_notes(id) on delete set null,
  connection_id uuid references public.connections(id) on delete set null,
  storage_path text not null,
  mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 26214400),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  consent_confirmed boolean not null check (consent_confirmed = true),
  consent_confirmed_at timestamptz not null default timezone('utc', now()),
  consent_note text,
  transcript text,
  status text not null default 'uploaded'
    check (status in ('uploaded', 'transcribed', 'transcription_unavailable', 'failed', 'deleted')),
  retention_expires_at timestamptz not null default (timezone('utc', now()) + interval '90 days'),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_meeting_recordings_user_ws
  on public.meeting_recordings (user_id, workspace_id, created_at desc);

create index if not exists idx_meeting_recordings_note
  on public.meeting_recordings (meeting_note_id)
  where meeting_note_id is not null;

drop trigger if exists set_meeting_recordings_updated_at on public.meeting_recordings;
create trigger set_meeting_recordings_updated_at
  before update on public.meeting_recordings
  for each row execute function public.set_updated_at();

alter table public.meeting_recordings enable row level security;
revoke all on public.meeting_recordings from public, anon;
grant select, insert, update, delete on public.meeting_recordings to authenticated;
grant select, insert, update, delete on public.meeting_recordings to service_role;

drop policy if exists "meeting_recordings_select_scoped" on public.meeting_recordings;
create policy "meeting_recordings_select_scoped"
  on public.meeting_recordings for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (
      workspace_id is not null
      and public.is_workspace_record_visible_to_caller(
        workspace_id, user_id, 'smart_notes', coalesce(meeting_note_id, id), created_at, null
      )
    )
  );

drop policy if exists "meeting_recordings_insert_scoped" on public.meeting_recordings;
create policy "meeting_recordings_insert_scoped"
  on public.meeting_recordings for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and consent_confirmed = true
    and (
      workspace_id is null
      or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member'])
    )
  );

drop policy if exists "meeting_recordings_update_own" on public.meeting_recordings;
create policy "meeting_recordings_update_own"
  on public.meeting_recordings for update
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and ((select auth.uid()) = user_id or public.has_workspace_role(workspace_id, array['owner', 'admin'])))
  )
  with check (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and ((select auth.uid()) = user_id or public.has_workspace_role(workspace_id, array['owner', 'admin'])))
  );

drop policy if exists "meeting_recordings_delete_own" on public.meeting_recordings;
create policy "meeting_recordings_delete_own"
  on public.meeting_recordings for delete
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = user_id)
    or (workspace_id is not null and ((select auth.uid()) = user_id or public.has_workspace_role(workspace_id, array['owner', 'admin'])))
  );

-- Private storage bucket for meeting recordings (NEVER public)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'meeting-recordings',
  'meeting-recordings',
  false,
  26214400,
  array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a']
)
on conflict (id) do nothing;

drop policy if exists "meeting_recordings_storage_select_own" on storage.objects;
create policy "meeting_recordings_storage_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'meeting-recordings'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "meeting_recordings_storage_insert_own" on storage.objects;
create policy "meeting_recordings_storage_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'meeting-recordings'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "meeting_recordings_storage_delete_own" on storage.objects;
create policy "meeting_recordings_storage_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'meeting-recordings'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

-- AI Action Items & Commitments
create table if not exists public.ai_action_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  meeting_note_id uuid references public.meeting_notes(id) on delete cascade,
  connection_id uuid references public.connections(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  description text not null check (char_length(trim(description)) between 1 and 500),
  category text not null default 'follow_up'
    check (category in ('send_portfolio', 'share_proposal', 'send_document', 'contact_connection', 'schedule_next_conversation', 'follow_up')),
  responsible_party text not null default 'self'
    check (responsible_party in ('self', 'counterparty', 'unassigned')),
  responsible_label text,
  assigned_to_user_id uuid references auth.users(id) on delete set null,
  due_at timestamptz,
  status text not null default 'suggested'
    check (status in ('suggested', 'confirmed', 'completed', 'dismissed')),
  reminder_id uuid references public.reminders(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_action_items_user_ws
  on public.ai_action_items (user_id, workspace_id, created_at desc);

create index if not exists idx_ai_action_items_assigned
  on public.ai_action_items (assigned_to_user_id, status)
  where assigned_to_user_id is not null;

create index if not exists idx_ai_action_items_note
  on public.ai_action_items (meeting_note_id)
  where meeting_note_id is not null;

drop trigger if exists set_ai_action_items_updated_at on public.ai_action_items;
create trigger set_ai_action_items_updated_at
  before update on public.ai_action_items
  for each row execute function public.set_updated_at();

alter table public.ai_action_items enable row level security;
revoke all on public.ai_action_items from public, anon;
grant select, insert, update, delete on public.ai_action_items to authenticated;
grant select, insert, update, delete on public.ai_action_items to service_role;

drop policy if exists "ai_action_items_select_scoped" on public.ai_action_items;
create policy "ai_action_items_select_scoped"
  on public.ai_action_items for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.uid()) = assigned_to_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

drop policy if exists "ai_action_items_insert_scoped" on public.ai_action_items;
create policy "ai_action_items_insert_scoped"
  on public.ai_action_items for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (workspace_id is null or public.has_workspace_role(workspace_id, array['owner', 'admin', 'manager', 'member']))
  );

drop policy if exists "ai_action_items_update_scoped" on public.ai_action_items;
create policy "ai_action_items_update_scoped"
  on public.ai_action_items for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.uid()) = assigned_to_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  )
  with check (
    (select auth.uid()) = user_id
    or (select auth.uid()) = assigned_to_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

drop policy if exists "ai_action_items_delete_scoped" on public.ai_action_items;
create policy "ai_action_items_delete_scoped"
  on public.ai_action_items for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

-- Extend reminders & scheduled_jobs for AI commitment assignment & workspace purge
alter table public.reminders
  add column if not exists source_note_id uuid references public.meeting_notes(id) on delete set null,
  add column if not exists contact_id uuid references public.contacts(id) on delete set null,
  add column if not exists assigned_to_user_id uuid references auth.users(id) on delete set null,
  add column if not exists commitment_category text,
  add column if not exists completed_at timestamptz;

create index if not exists idx_reminders_assigned_to
  on public.reminders (assigned_to_user_id, remind_at asc)
  where assigned_to_user_id is not null;

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.reminders'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%reminder_type%' or pg_get_constraintdef(oid) ilike '%status%')
  loop
    execute format('alter table public.reminders drop constraint if exists %I', v_con.conname);
  end loop;

  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.scheduled_jobs'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%job_type%'
  loop
    execute format('alter table public.scheduled_jobs drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

alter table public.reminders
  add constraint reminders_reminder_type_check
    check (reminder_type in ('personal', 'pending_connection', 'ai_commitment')),
  add constraint reminders_status_check
    check (status in ('scheduled', 'sent', 'completed', 'cancelled', 'failed'));

alter table public.scheduled_jobs
  add constraint scheduled_jobs_job_type_check
    check (job_type in (
      'follow_up_email',
      'follow_up_message',
      'personal_reminder',
      'pending_connection_reminder',
      'commitment_reminder',
      'workspace_purge'
    ));

drop policy if exists "reminders_select_own" on public.reminders;
create policy "reminders_select_own"
  on public.reminders for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.uid()) = assigned_to_user_id
  );

drop policy if exists "reminders_update_own" on public.reminders;
create policy "reminders_update_own"
  on public.reminders for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.uid()) = assigned_to_user_id
  )
  with check (
    (select auth.uid()) = user_id
    or (select auth.uid()) = assigned_to_user_id
  );

-- 4. Reviews, Ratings & Recommendations (REC.01–REC.04)
create table if not exists public.recommendation_requests (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  recommender_email text not null check (char_length(trim(recommender_email)) between 3 and 254),
  recommender_name text,
  relationship text not null check (char_length(trim(relationship)) between 1 and 120),
  position text not null check (char_length(trim(position)) between 1 and 120),
  request_message text,
  token_hash text not null unique check (char_length(token_hash) >= 32),
  status text not null default 'pending'
    check (status in ('pending', 'submitted', 'expired', 'cancelled')),
  expires_at timestamptz not null default (timezone('utc', now()) + interval '30 days'),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_recommendation_requests_owner
  on public.recommendation_requests (owner_user_id, workspace_id, created_at desc);

drop trigger if exists set_recommendation_requests_updated_at on public.recommendation_requests;
create trigger set_recommendation_requests_updated_at
  before update on public.recommendation_requests
  for each row execute function public.set_updated_at();

alter table public.recommendation_requests enable row level security;
revoke all on public.recommendation_requests from public, anon;
grant select, insert, update, delete on public.recommendation_requests to authenticated;
grant select, insert, update, delete on public.recommendation_requests to service_role;

drop policy if exists "recommendation_requests_select_own" on public.recommendation_requests;
create policy "recommendation_requests_select_own"
  on public.recommendation_requests for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = owner_user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "recommendation_requests_insert_own" on public.recommendation_requests;
create policy "recommendation_requests_insert_own"
  on public.recommendation_requests for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_user_id
    and (workspace_id is null or public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']))
  );

drop policy if exists "recommendation_requests_update_own" on public.recommendation_requests;
create policy "recommendation_requests_update_own"
  on public.recommendation_requests for update
  to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  )
  with check (
    (select auth.uid()) = owner_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.recommendation_requests(id) on delete set null,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  recommender_name text not null check (char_length(trim(recommender_name)) between 1 and 120),
  recommender_email text not null check (char_length(trim(recommender_email)) between 3 and 254),
  recommender_position text not null check (char_length(trim(recommender_position)) between 1 and 120),
  relationship text not null check (char_length(trim(relationship)) between 1 and 120),
  rating integer not null check (rating between 1 and 5),
  content text not null check (char_length(trim(content)) between 10 and 2000),
  status text not null default 'pending_approval'
    check (status in ('submitted', 'pending_approval', 'accepted', 'rejected', 'published_on_profile')),
  reviewed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_recommendations_owner_status
  on public.recommendations (owner_user_id, workspace_id, status, created_at desc);

create index if not exists idx_recommendations_public_lookup
  on public.recommendations (owner_user_id, workspace_id, published_at desc)
  where status = 'published_on_profile';

drop trigger if exists set_recommendations_updated_at on public.recommendations;
create trigger set_recommendations_updated_at
  before update on public.recommendations
  for each row execute function public.set_updated_at();

alter table public.recommendations enable row level security;
revoke all on public.recommendations from public, anon;
grant select, insert, update, delete on public.recommendations to authenticated;
grant select, insert, update, delete on public.recommendations to service_role;

drop policy if exists "recommendations_select_own" on public.recommendations;
create policy "recommendations_select_own"
  on public.recommendations for select
  to authenticated
  using (
    (workspace_id is null and (select auth.uid()) = owner_user_id)
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
  );

drop policy if exists "recommendations_update_own" on public.recommendations;
create policy "recommendations_update_own"
  on public.recommendations for update
  to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  )
  with check (
    (select auth.uid()) = owner_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

drop policy if exists "recommendations_delete_own" on public.recommendations;
create policy "recommendations_delete_own"
  on public.recommendations for delete
  to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (workspace_id is not null and public.has_workspace_role(workspace_id, array['owner', 'admin']))
  );

-- 5. Identity Verification (ONB.06–ONB.07, ADM.02)
create table if not exists public.identity_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null
    check (method in ('cnic', 'passport', 'selfie', 'address_proof', 'email', 'linkedin')),
  document_front_path text,
  document_back_path text,
  selfie_path text,
  address_proof_path text,
  linkedin_url text,
  submission_notes text,
  status text not null default 'pending'
    check (status in ('pending', 'under_review', 'approved', 'rejected', 'resubmission_required')),
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewer_notes text,
  submitted_at timestamptz not null default timezone('utc', now()),
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_identity_verifications_user_status
  on public.identity_verifications (user_id, status, submitted_at desc);

drop trigger if exists set_identity_verifications_updated_at on public.identity_verifications;
create trigger set_identity_verifications_updated_at
  before update on public.identity_verifications
  for each row execute function public.set_updated_at();

alter table public.identity_verifications enable row level security;
revoke all on public.identity_verifications from public, anon;
grant select, insert on public.identity_verifications to authenticated;
grant select, insert, update, delete on public.identity_verifications to service_role;

drop policy if exists "identity_verifications_select_own" on public.identity_verifications;
create policy "identity_verifications_select_own"
  on public.identity_verifications for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Authenticated users can only INSERT pending submissions for themselves (cannot self-approve!)
drop policy if exists "identity_verifications_insert_own" on public.identity_verifications;
create policy "identity_verifications_insert_own"
  on public.identity_verifications for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and reviewer_id is null
  );

-- Private storage bucket for identity verification documents (NEVER public)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'identity-documents',
  'identity-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "identity_documents_select_own" on storage.objects;
create policy "identity_documents_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'identity-documents'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "identity_documents_insert_own" on storage.objects;
create policy "identity_documents_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'identity-documents'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "identity_documents_delete_own" on storage.objects;
create policy "identity_documents_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'identity-documents'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

-- 6. Notification Preferences & Expanded Notification Event Catalog (NTF.01–NTF.02)
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default true,
  workspace_events_in_app boolean not null default true,
  workspace_events_email boolean not null default true,
  networking_events_in_app boolean not null default true,
  networking_events_email boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_notification_preferences_updated_at on public.notification_preferences;
create trigger set_notification_preferences_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from public, anon;
grant select, insert, update on public.notification_preferences to authenticated;
grant select, insert, update, delete on public.notification_preferences to service_role;

drop policy if exists "notification_preferences_select_own" on public.notification_preferences;
create policy "notification_preferences_select_own"
  on public.notification_preferences for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "notification_preferences_insert_own" on public.notification_preferences;
create policy "notification_preferences_insert_own"
  on public.notification_preferences for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "notification_preferences_update_own" on public.notification_preferences;
create policy "notification_preferences_update_own"
  on public.notification_preferences for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Expand public.notifications.type constraint for all V1 workspace & networking events
do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.notifications'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
  loop
    execute format('alter table public.notifications drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

alter table public.notifications
  add constraint notifications_type_check
    check (type in (
      'lead_captured',
      'connection_responded',
      'personal_reminder',
      'pending_connection_reminder',
      'follow_up_status',
      'workspace_member_joined',
      'workspace_member_removed',
      'workspace_role_changed',
      'workspace_deactivated',
      'workspace_reactivated',
      'workspace_ownership_transferred',
      'viewer_access_revoked',
      'contact_info_updated',
      'recommendation_submitted',
      'recommendation_approved',
      'verification_updated',
      'commitment_reminder'
    ));

-- 7. Data Export Requests & Private Storage Bucket (EXP.01–EXP.03)
create table if not exists public.export_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  scope jsonb not null default '[]'::jsonb,
  format text not null check (format in ('csv', 'pdf', 'zip')),
  status text not null default 'processing'
    check (status in ('processing', 'completed', 'failed')),
  storage_path text,
  file_name text,
  file_size_bytes bigint,
  expires_at timestamptz,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_export_requests_user_ws
  on public.export_requests (user_id, workspace_id, created_at desc);

drop trigger if exists set_export_requests_updated_at on public.export_requests;
create trigger set_export_requests_updated_at
  before update on public.export_requests
  for each row execute function public.set_updated_at();

alter table public.export_requests enable row level security;
revoke all on public.export_requests from public, anon;
grant select, insert, update, delete on public.export_requests to authenticated;
grant select, insert, update, delete on public.export_requests to service_role;

drop policy if exists "export_requests_select_own" on public.export_requests;
create policy "export_requests_select_own"
  on public.export_requests for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "export_requests_insert_own" on public.export_requests;
create policy "export_requests_insert_own"
  on public.export_requests for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "export_requests_update_own" on public.export_requests;
create policy "export_requests_update_own"
  on public.export_requests for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'data-exports',
  'data-exports',
  false,
  52428800,
  array['text/csv', 'application/pdf', 'application/zip', 'application/octet-stream']
)
on conflict (id) do nothing;

drop policy if exists "data_exports_select_own" on storage.objects;
create policy "data_exports_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'data-exports'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "data_exports_insert_own" on storage.objects;
create policy "data_exports_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'data-exports'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "data_exports_delete_own" on storage.objects;
create policy "data_exports_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'data-exports'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

-- 8. Platform Admin Panel, Moderation, Suspensions & Account Lifecycle (ADM.01–ADM.05, ACC.10)
--    Strictly server-managed; NEVER trusts editable user_metadata.
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  admin_role text not null default 'super_admin'
    check (admin_role in ('super_admin', 'moderator', 'verifier')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;
grant select on public.platform_admins to authenticated;
grant select, insert, update, delete on public.platform_admins to service_role;

drop policy if exists "platform_admins_select_self" on public.platform_admins;
create policy "platform_admins_select_self"
  on public.platform_admins for select
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated, service_role;

create table if not exists public.account_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  status text not null default 'active' check (status in ('active', 'lifted')),
  suspended_by uuid references auth.users(id) on delete set null,
  suspended_at timestamptz not null default timezone('utc', now()),
  lifted_at timestamptz,
  lifted_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_account_suspensions_active_user
  on public.account_suspensions (user_id)
  where status = 'active';

alter table public.account_suspensions enable row level security;
revoke all on public.account_suspensions from public, anon, authenticated;
grant select on public.account_suspensions to authenticated;
grant select, insert, update, delete on public.account_suspensions to service_role;

drop policy if exists "account_suspensions_select_self" on public.account_suspensions;
create policy "account_suspensions_select_self"
  on public.account_suspensions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.is_user_suspended(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.account_suspensions s
    where s.user_id = p_user_id
      and s.status = 'active'
  );
$$;

revoke all on function public.is_user_suspended(uuid) from public, anon;
grant execute on function public.is_user_suspended(uuid) to authenticated, service_role;

create table if not exists public.profile_reports (
  id uuid primary key default gen_random_uuid(),
  reported_slug text not null,
  reported_user_id uuid references auth.users(id) on delete set null,
  reported_workspace_id uuid references public.workspaces(id) on delete set null,
  reporter_user_id uuid references auth.users(id) on delete set null,
  reporter_email text,
  reason text not null check (char_length(trim(reason)) between 3 and 120),
  details text check (details is null or char_length(details) <= 2000),
  status text not null default 'open'
    check (status in ('open', 'under_review', 'action_taken', 'dismissed')),
  moderation_action text,
  moderator_notes text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profile_reports_status
  on public.profile_reports (status, created_at desc);

drop trigger if exists set_profile_reports_updated_at on public.profile_reports;
create trigger set_profile_reports_updated_at
  before update on public.profile_reports
  for each row execute function public.set_updated_at();

alter table public.profile_reports enable row level security;
revoke all on public.profile_reports from public, anon, authenticated;
grant select, insert, update, delete on public.profile_reports to service_role;

-- Separate platform governance record (distinct from deferred workspace activity logs)
create table if not exists public.platform_admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null,
  target_type text not null,
  target_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_platform_admin_actions_created
  on public.platform_admin_actions (created_at desc);

alter table public.platform_admin_actions enable row level security;
revoke all on public.platform_admin_actions from public, anon, authenticated;
grant select, insert on public.platform_admin_actions to service_role;

-- Account Lifecycle Requests (ACC.10: Temporary deactivation & Permanent deletion requests)
create table if not exists public.account_lifecycle_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (request_type in ('deactivate', 'delete')),
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'active'
    check (status in ('active', 'cancelled', 'completed')),
  requested_at timestamptz not null default timezone('utc', now()),
  processed_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_account_lifecycle_user_status
  on public.account_lifecycle_requests (user_id, status, requested_at desc);

drop trigger if exists set_account_lifecycle_requests_updated_at on public.account_lifecycle_requests;
create trigger set_account_lifecycle_requests_updated_at
  before update on public.account_lifecycle_requests
  for each row execute function public.set_updated_at();

alter table public.account_lifecycle_requests enable row level security;
revoke all on public.account_lifecycle_requests from public, anon;
grant select, insert, update on public.account_lifecycle_requests to authenticated;
grant select, insert, update, delete on public.account_lifecycle_requests to service_role;

drop policy if exists "account_lifecycle_select_own" on public.account_lifecycle_requests;
create policy "account_lifecycle_select_own"
  on public.account_lifecycle_requests for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "account_lifecycle_insert_own" on public.account_lifecycle_requests;
create policy "account_lifecycle_insert_own"
  on public.account_lifecycle_requests for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "account_lifecycle_update_own" on public.account_lifecycle_requests;
create policy "account_lifecycle_update_own"
  on public.account_lifecycle_requests for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 9. Updated Public Card RPC:
--    - Strictly enforces workspace-specific lead_capture_configs (NO personal fallback for workspace cards!)
--    - Enforces visibility_config on the server so hidden fields NEVER leave Postgres
--    - Includes is_verified (strictly approved identity_verifications)
--    - Includes ONLY published_on_profile recommendations
--    - Excludes suspended accounts and inactive/deactivated/pending_deletion workspaces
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
      'title', case when coalesce((p.visibility_config -> 'fields' ->> 'title')::boolean, true) then p.title else null end,
      'organization', case when coalesce((p.visibility_config -> 'fields' ->> 'organization')::boolean, true)
        then coalesce(nullif(trim(p.organization), ''), nullif(trim(cp.company_name), ''))
        else null end,
      'location', case when coalesce((p.visibility_config -> 'fields' ->> 'location')::boolean, true) then p.location else null end,
      'about', case when coalesce((p.visibility_config -> 'sections' ->> 'about')::boolean, true) then p.about else null end,
      'avatar_url', p.avatar_url,
      'cover_url', p.cover_url,
      'vcard_theme', coalesce(us.vcard_theme, 'basic'),
      'visibility_config', coalesce(p.visibility_config, '{}'::jsonb),
      'is_verified', exists (
        select 1
        from public.identity_verifications iv
        where iv.user_id = p.id
          and iv.status = 'approved'
      ),
      'contact', case
        when coalesce((p.visibility_config -> 'sections' ->> 'contact')::boolean, true) then jsonb_build_object(
          'email', case when coalesce((p.visibility_config -> 'fields' ->> 'email')::boolean, true) then ci.email else null end,
          'country_code', case when coalesce((p.visibility_config -> 'fields' ->> 'phone')::boolean, true) then ci.country_code else null end,
          'phone', case when coalesce((p.visibility_config -> 'fields' ->> 'phone')::boolean, true) then ci.phone else null end,
          'address', case when coalesce((p.visibility_config -> 'fields' ->> 'address')::boolean, true) then ci.address else null end,
          'website', case when coalesce((p.visibility_config -> 'fields' ->> 'website')::boolean, true)
            then coalesce(nullif(trim(ci.website), ''), nullif(trim(cp.website_url), ''))
            else null end,
          'additional_emails', case when coalesce((p.visibility_config -> 'fields' ->> 'email')::boolean, true) then coalesce(ci.additional_emails, '[]'::jsonb) else '[]'::jsonb end,
          'additional_phones', case when coalesce((p.visibility_config -> 'fields' ->> 'phone')::boolean, true) then coalesce(ci.additional_phones, '[]'::jsonb) else '[]'::jsonb end
        )
        else jsonb_build_object(
          'email', null, 'country_code', null, 'phone', null, 'address', null, 'website', null,
          'additional_emails', '[]'::jsonb, 'additional_phones', '[]'::jsonb
        )
      end,
      'social_links', case
        when coalesce((p.visibility_config -> 'sections' ->> 'social')::boolean, true) then coalesce(
          (
            select jsonb_agg(
              jsonb_build_object('platform', sl.platform, 'username', sl.username)
              order by sl.created_at asc
            )
            from public.social_links sl
            where sl.user_id = p.id
          ),
          '[]'::jsonb
        )
        else '[]'::jsonb
      end,
      'expertise', jsonb_build_object(
        'services', case when coalesce((p.visibility_config -> 'sections' ->> 'services')::boolean, true) then coalesce(pe.services, '[]'::jsonb) else '[]'::jsonb end,
        'skills', case when coalesce((p.visibility_config -> 'sections' ->> 'skills')::boolean, true) then coalesce(pe.skills, '[]'::jsonb) else '[]'::jsonb end,
        'portfolio_links', case when coalesce((p.visibility_config -> 'sections' ->> 'portfolio')::boolean, true) then coalesce(pe.portfolio_links, '[]'::jsonb) else '[]'::jsonb end,
        'cover_letter', case when coalesce((p.visibility_config -> 'sections' ->> 'coverLetter')::boolean, true) then pe.cover_letter else null end
      ),
      'recommendations', case
        when coalesce((p.visibility_config -> 'sections' ->> 'recommendations')::boolean, true) then coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', rec.id,
                'recommender_name', rec.recommender_name,
                'recommender_position', rec.recommender_position,
                'relationship', rec.relationship,
                'rating', rec.rating,
                'content', rec.content,
                'published_at', rec.published_at
              )
              order by rec.published_at desc nulls last, rec.created_at desc
            )
            from public.recommendations rec
            where rec.owner_user_id = p.id
              and rec.workspace_id is null
              and rec.status = 'published_on_profile'
          ),
          '[]'::jsonb
        )
        else '[]'::jsonb
      end,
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
    left join public.lead_capture_configs lcc
      on lcc.user_id = p.id and lcc.workspace_id is null
    where p.is_public = true
      and p.username_slug is not null
      and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
      and not public.is_user_suspended(p.id)
      and not exists (
        select 1
        from public.account_lifecycle_requests alr
        where alr.user_id = p.id
          and alr.status = 'active'
      )
    limit 1
  ),
  ws_card as (
    select jsonb_build_object(
      'username_slug', wc.username_slug,
      'name', coalesce(nullif(trim(wc.name), ''), w.name),
      'title', case when coalesce((wc.visibility_config -> 'fields' ->> 'title')::boolean, true) then wc.title else null end,
      'organization', case when coalesce((wc.visibility_config -> 'fields' ->> 'organization')::boolean, true) then wc.organization else null end,
      'location', case when coalesce((wc.visibility_config -> 'fields' ->> 'location')::boolean, true) then wc.location else null end,
      'about', case when coalesce((wc.visibility_config -> 'sections' ->> 'about')::boolean, true) then wc.about else null end,
      'avatar_url', coalesce(wc.avatar_url, w.icon_url),
      'cover_url', wc.cover_url,
      'vcard_theme', coalesce(wc.vcard_theme, 'basic-classic'),
      'visibility_config', coalesce(wc.visibility_config, '{}'::jsonb),
      'is_verified', exists (
        select 1
        from public.identity_verifications iv
        where iv.user_id = w.owner_user_id
          and iv.status = 'approved'
      ),
      'contact', case
        when coalesce((wc.visibility_config -> 'sections' ->> 'contact')::boolean, true) then jsonb_build_object(
          'email', case when coalesce((wc.visibility_config -> 'fields' ->> 'email')::boolean, true) then wc.contact_email else null end,
          'country_code', case when coalesce((wc.visibility_config -> 'fields' ->> 'phone')::boolean, true) then coalesce(wc.contact_country_code, '+1') else null end,
          'phone', case when coalesce((wc.visibility_config -> 'fields' ->> 'phone')::boolean, true) then wc.contact_phone else null end,
          'address', case when coalesce((wc.visibility_config -> 'fields' ->> 'address')::boolean, true) then wc.contact_address else null end,
          'website', case when coalesce((wc.visibility_config -> 'fields' ->> 'website')::boolean, true) then wc.contact_website else null end,
          'additional_emails', case when coalesce((wc.visibility_config -> 'fields' ->> 'email')::boolean, true) then coalesce(wc.additional_emails, '[]'::jsonb) else '[]'::jsonb end,
          'additional_phones', case when coalesce((wc.visibility_config -> 'fields' ->> 'phone')::boolean, true) then coalesce(wc.additional_phones, '[]'::jsonb) else '[]'::jsonb end
        )
        else jsonb_build_object(
          'email', null, 'country_code', null, 'phone', null, 'address', null, 'website', null,
          'additional_emails', '[]'::jsonb, 'additional_phones', '[]'::jsonb
        )
      end,
      'social_links', case
        when coalesce((wc.visibility_config -> 'sections' ->> 'social')::boolean, true) then coalesce(wc.social_links, '[]'::jsonb)
        else '[]'::jsonb
      end,
      'expertise', jsonb_build_object(
        'services', case when coalesce((wc.visibility_config -> 'sections' ->> 'services')::boolean, true) then coalesce(wc.services, '[]'::jsonb) else '[]'::jsonb end,
        'skills', case when coalesce((wc.visibility_config -> 'sections' ->> 'skills')::boolean, true) then coalesce(wc.skills, '[]'::jsonb) else '[]'::jsonb end,
        'portfolio_links', case when coalesce((wc.visibility_config -> 'sections' ->> 'portfolio')::boolean, true) then coalesce(wc.portfolio_links, '[]'::jsonb) else '[]'::jsonb end,
        'cover_letter', case when coalesce((wc.visibility_config -> 'sections' ->> 'coverLetter')::boolean, true) then wc.cover_letter else null end
      ),
      'recommendations', case
        when coalesce((wc.visibility_config -> 'sections' ->> 'recommendations')::boolean, true) then coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', rec.id,
                'recommender_name', rec.recommender_name,
                'recommender_position', rec.recommender_position,
                'relationship', rec.relationship,
                'rating', rec.rating,
                'content', rec.content,
                'published_at', rec.published_at
              )
              order by rec.published_at desc nulls last, rec.created_at desc
            )
            from public.recommendations rec
            where rec.workspace_id = wc.workspace_id
              and rec.status = 'published_on_profile'
          ),
          '[]'::jsonb
        )
        else '[]'::jsonb
      end,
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
    -- STRICT WORKSPACE SCOPING: never substitutes owner's personal Lead Capture config
    left join public.lead_capture_configs lcc on lcc.workspace_id = wc.workspace_id
    where wc.is_public = true
      and w.status = 'active'
      and w.archived_at is null
      and wc.username_slug is not null
      and lower(wc.username_slug) = lower(trim(coalesce(p_slug, '')))
      and not public.is_user_suspended(w.owner_user_id)
    limit 1
  )
  select coalesce(
    (select card_json from personal_card),
    (select card_json from ws_card)
  );
$$;

revoke all on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated, service_role;

-- 10. Updated submit_public_lead RPC (strictly service_role-only!):
--     - Uses workspace-specific lead_capture_configs & follow_up_configs (NO personal fallback!)
--     - Writes workspace_id on scheduled_jobs
--     - Automatically creates a linked Contact record inside the same workspace
--     - Excludes suspended owners and inactive workspaces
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
    and not public.is_user_suspended(p.id)
  limit 1;

  -- Fall back to active workspace card slug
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

  -- Strictly load Lead Capture config for THIS card's workspace only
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

  -- Automatically create a synchronized Contact Management entry in the exact workspace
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

  insert into public.notifications (user_id, type, title, body, connection_id)
  values (
    v_owner_id,
    'lead_captured',
    'New Connection Received',
    v_clean_name || ' has shared their contact details with you via ' || v_source_label || '.',
    v_connection_id
  );

  if p_communication_consent then
    -- Strictly load Follow-Up config for THIS card's workspace only (never mixes personal & workspace)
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

-- 11. Server-only Recommendation Preview & Submission RPCs (service_role only, rate-limited)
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
    coalesce(nullif(trim(wc.name), ''), nullif(trim(p.name), ''), 'Avtive Member') as owner_name,
    coalesce(nullif(trim(wc.title), ''), nullif(trim(p.title), '')) as owner_title,
    coalesce(nullif(trim(wc.organization), ''), nullif(trim(p.organization), '')) as owner_organization
  into v_row
  from public.recommendation_requests rr
  left join public.profiles p on p.id = rr.owner_user_id
  left join public.workspace_cards wc on wc.workspace_id = rr.workspace_id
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

  insert into public.notifications (user_id, type, title, body)
  values (
    v_req.owner_user_id,
    'recommendation_submitted',
    'New Recommendation Received',
    v_clean_name || ' submitted a ' || p_rating::text || '-star recommendation awaiting your approval.'
  );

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

-- Register contacts in supabase_realtime idempotently
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'contacts'
    ) then
      alter publication supabase_realtime add table public.contacts;
    end if;
  end if;
end;
$$;
