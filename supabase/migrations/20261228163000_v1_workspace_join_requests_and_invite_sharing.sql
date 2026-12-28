-- Additive migration: Owner-controlled workspace invite-link sharing & join-request approval queue
-- Does NOT alter any existing applied migration or delete data.

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS allow_member_invite_sharing boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS share_invite_token_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS workspaces_share_invite_token_hash_uidx
  ON public.workspaces (share_invite_token_hash)
  WHERE share_invite_token_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.workspace_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  requested_role text NOT NULL DEFAULT 'member'
    CHECK (requested_role IN ('member', 'viewer')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'revoked')),
  message text,
  reviewed_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS workspace_join_requests_pending_uidx
  ON public.workspace_join_requests (workspace_id, user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS workspace_join_requests_workspace_status_idx
  ON public.workspace_join_requests (workspace_id, status, created_at DESC);

ALTER TABLE public.workspace_join_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Applicants and workspace admins can view join requests" ON public.workspace_join_requests;
CREATE POLICY "Applicants and workspace admins can view join requests"
  ON public.workspace_join_requests
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1
      FROM public.workspace_members wm
      WHERE wm.workspace_id = workspace_join_requests.workspace_id
        AND wm.user_id = auth.uid()
        AND wm.role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS "Authenticated users can submit own pending join request" ON public.workspace_join_requests;
CREATE POLICY "Authenticated users can submit own pending join request"
  ON public.workspace_join_requests
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND NOT EXISTS (
      SELECT 1
      FROM public.workspace_members wm
      WHERE wm.workspace_id = workspace_join_requests.workspace_id
        AND wm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Workspace owners and admins can review join requests" ON public.workspace_join_requests;
CREATE POLICY "Workspace owners and admins can review join requests"
  ON public.workspace_join_requests
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM public.workspace_members wm
      WHERE wm.workspace_id = workspace_join_requests.workspace_id
        AND wm.user_id = auth.uid()
        AND wm.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    status IN ('accepted', 'rejected', 'revoked', 'expired')
  );

CREATE OR REPLACE FUNCTION public.approve_workspace_join_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_req record;
  v_actor_role text;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('status', 'unauthorized');
  END IF;

  SELECT *
  INTO v_req
  FROM public.workspace_join_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;

  SELECT role
  INTO v_actor_role
  FROM public.workspace_members
  WHERE workspace_id = v_req.workspace_id
    AND user_id = v_actor;

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RETURN jsonb_build_object('status', 'forbidden');
  END IF;

  IF v_req.status <> 'pending' THEN
    RETURN jsonb_build_object('status', v_req.status);
  END IF;

  IF v_req.expires_at < now() THEN
    UPDATE public.workspace_join_requests
    SET status = 'expired', updated_at = now()
    WHERE id = v_req.id;
    RETURN jsonb_build_object('status', 'expired');
  END IF;

  UPDATE public.workspace_join_requests
  SET status = 'accepted',
      reviewed_by = v_actor,
      reviewed_at = now(),
      updated_at = now()
  WHERE id = v_req.id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_req.workspace_id, v_req.user_id, v_req.requested_role)
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  RETURN jsonb_build_object(
    'status', 'accepted',
    'workspace_id', v_req.workspace_id,
    'user_id', v_req.user_id,
    'role', v_req.requested_role
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_workspace_join_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_req record;
  v_actor_role text;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('status', 'unauthorized');
  END IF;

  SELECT *
  INTO v_req
  FROM public.workspace_join_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;

  SELECT role
  INTO v_actor_role
  FROM public.workspace_members
  WHERE workspace_id = v_req.workspace_id
    AND user_id = v_actor;

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RETURN jsonb_build_object('status', 'forbidden');
  END IF;

  IF v_req.status <> 'pending' THEN
    RETURN jsonb_build_object('status', v_req.status);
  END IF;

  UPDATE public.workspace_join_requests
  SET status = 'rejected',
      reviewed_by = v_actor,
      reviewed_at = now(),
      updated_at = now()
  WHERE id = v_req.id;

  RETURN jsonb_build_object(
    'status', 'rejected',
    'workspace_id', v_req.workspace_id,
    'user_id', v_req.user_id
  );
END;
$$;
