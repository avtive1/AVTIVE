-- Forward-only migration: enforce owner-only connection approval.
-- Public Lead Capture submissions must remain `pending` until the authenticated
-- profile owner explicitly clicks Accept or Reject in the Avtive dashboard.
-- Removes the ability for legacy public response tokens to accept/reject a connection.

update public.connections
set response_token_hash = null
where status = 'pending'
  and response_token_hash is not null;

create or replace function public.respond_to_connection(
  p_token_hash text,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return jsonb_build_object(
    'status', 'owner_only',
    'message', 'Only the profile owner can accept or reject connection requests from their dashboard.'
  );
end;
$$;

revoke all on function public.respond_to_connection(text, text)
  from public, anon, authenticated, service_role;
