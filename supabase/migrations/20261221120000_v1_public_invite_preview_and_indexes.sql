-- ============================================================================
-- AVTIVE V1 — Forward-Only Migration #16:
-- Performance Indexes for High-Concurrency Workspaces/Connections/Cron Jobs
-- and Enriched Authenticated Invitation Preview Metadata (`invited_email`,
-- `department_name`).
--
-- Strictly additive & forward-only: preserves all existing users & records.
-- ============================================================================

-- 1. Partial & composite indexes for 100+ concurrent user query hot paths
create index if not exists idx_workspace_invitations_ws_created_at
  on public.workspace_invitations (workspace_id, created_at desc);

create index if not exists idx_scheduled_jobs_pending_due
  on public.scheduled_jobs (scheduled_for asc)
  where status = 'pending';

create index if not exists idx_connections_ws_meeting_at
  on public.connections (workspace_id, meeting_at desc)
  where workspace_id is not null;

create index if not exists idx_connections_personal_meeting_at
  on public.connections (user_id, meeting_at desc)
  where workspace_id is null;

create index if not exists idx_contacts_ws_created_at
  on public.contacts (workspace_id, created_at desc)
  where workspace_id is not null;

create index if not exists idx_contacts_personal_created_at
  on public.contacts (user_id, created_at desc)
  where workspace_id is null;

-- 2. Enrich `get_workspace_invitation_preview` with `invited_email` and `department_name`
--    while keeping strict `security definer`, fixed `search_path = ''`, and zero hash exposure.
create or replace function public.get_workspace_invitation_preview(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_user_email text;
  v_inv record;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  select lower(trim(email))
  into v_user_email
  from auth.users
  where id = v_uid;

  select
    i.id,
    i.workspace_id,
    i.email,
    i.role,
    i.department_name,
    i.status,
    i.expires_at,
    w.name as workspace_name,
    w.description as workspace_description,
    w.icon_url as workspace_icon_url,
    w.status as workspace_status,
    w.archived_at
  into v_inv
  from public.workspace_invitations i
  join public.workspaces w on w.id = i.workspace_id
  where i.token_hash = trim(coalesce(p_token_hash, ''));

  if not found or v_inv.archived_at is not null or coalesce(v_inv.workspace_status, 'active') <> 'active' then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_inv.status <> 'pending' then
    return jsonb_build_object(
      'status', v_inv.status,
      'workspace_name', v_inv.workspace_name,
      'role', v_inv.role
    );
  end if;

  if v_inv.expires_at <= timezone('utc', now()) then
    return jsonb_build_object(
      'status', 'expired',
      'workspace_name', v_inv.workspace_name,
      'role', v_inv.role
    );
  end if;

  return jsonb_build_object(
    'status', 'pending',
    'workspace_id', v_inv.workspace_id,
    'workspace_name', v_inv.workspace_name,
    'workspace_description', v_inv.workspace_description,
    'workspace_icon_url', v_inv.workspace_icon_url,
    'role', v_inv.role,
    'department_name', v_inv.department_name,
    'invited_email', v_inv.email,
    'expires_at', v_inv.expires_at,
    'email_matches', (v_user_email is not null and lower(trim(v_inv.email)) = v_user_email)
  );
end;
$$;

revoke all on function public.get_workspace_invitation_preview(text) from public, anon;
grant execute on function public.get_workspace_invitation_preview(text) to authenticated, service_role;
