-- Business Card Platform User Matching & External Contact Handle Support
-- Strictly additive migration preserving all existing tables, rows, RLS policies, and company tables.

-- 1. Add nullable contact_handle to existing public.connections (no duplicate contacts table)
alter table public.connections
  add column if not exists contact_handle text;

-- 2. Deterministic phone normalizer mirroring TypeScript normalizePhone(value, countryCode)
-- Retains actual country-code digits, never invents missing country codes, and avoids duplicating country codes.
create or replace function public.normalize_phone_for_match(
  p_phone text,
  p_country_code text default null
)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_trimmed text := trim(coalesce(p_phone, ''));
  v_has_plus boolean;
  v_has_double_zero boolean;
  v_digits text;
  v_cc_digits text;
  v_combined text;
begin
  if v_trimmed = '' then
    return null;
  end if;

  v_has_plus := left(v_trimmed, 1) = '+';
  v_has_double_zero := (not v_has_plus) and left(v_trimmed, 2) = '00';
  v_digits := regexp_replace(v_trimmed, '[^0-9]', '', 'g');

  if v_has_double_zero then
    v_digits := substr(v_digits, 3);
  end if;

  if v_digits = '' then
    return null;
  end if;

  -- Explicit international prefix printed in phone value: retain without duplicating country_code
  if v_has_plus or v_has_double_zero then
    if length(v_digits) < 7 or length(v_digits) > 15 then
      return null;
    end if;
    return '+' || v_digits;
  end if;

  v_cc_digits := regexp_replace(trim(coalesce(p_country_code, '')), '[^0-9]', '', 'g');
  if left(v_cc_digits, 2) = '00' then
    v_cc_digits := substr(v_cc_digits, 3);
  end if;

  if length(v_cc_digits) between 1 and 4 then
    if left(v_digits, length(v_cc_digits)) = v_cc_digits
       and (length(v_digits) - length(v_cc_digits)) >= 7 then
      if length(v_digits) < 7 or length(v_digits) > 15 then
        return null;
      end if;
      return '+' || v_digits;
    end if;

    v_combined := v_cc_digits || v_digits;
    if length(v_combined) < 7 or length(v_combined) > 15 then
      return null;
    end if;
    return '+' || v_combined;
  end if;

  -- No country code present: never invent one
  if length(v_digits) < 7 or length(v_digits) > 15 then
    return null;
  end if;
  return v_digits;
end;
$$;

revoke all on function public.normalize_phone_for_match(text, text) from public, anon;
grant execute on function public.normalize_phone_for_match(text, text) to authenticated, service_role;

-- 3. Partial functional indexes for fast exact contact matching
create index if not exists idx_contact_information_email_lower
  on public.contact_information (lower(trim(email)))
  where email is not null;

create index if not exists idx_contact_information_normalized_phone
  on public.contact_information (public.normalize_phone_for_match(phone, country_code))
  where phone is not null;

-- 4. Narrowly scoped authenticated RPC matching a scanned business card to an exact public Avtive profile.
-- Enforces authentication, rate limiting, caller exclusion, public-visibility rules, and allowlisted output only.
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
  v_now timestamptz := timezone('utc', now());
  v_rate_key text;
  v_hits integer;
  v_slug text := nullif(lower(trim(coalesce(p_avtive_slug, ''))), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_phone text := public.normalize_phone_for_match(p_phone, null);
  v_matched_name text;
  v_matched_title text;
  v_matched_org text;
  v_matched_slug text;
  v_matched_avatar text;
begin
  if v_caller_id is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;

  -- Anti-enumeration sliding-window rate limit: max 30 lookups per 15 minutes per user
  v_rate_key := 'card-match:' || v_caller_id::text;
  insert into public.public_rate_limits (bucket_key, window_start, hit_count)
  values (v_rate_key, v_now, 1)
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

  if v_hits > 30 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  -- Priority 1: Explicit Avtive profile slug
  if v_slug is not null and v_slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' then
    select
      coalesce(nullif(trim(p.name), ''), 'Avtive Member'),
      coalesce(nullif(trim(p.title), ''), ''),
      coalesce(nullif(trim(p.organization), ''), nullif(trim(cp.company_name), ''), ''),
      p.username_slug,
      p.avatar_url
    into v_matched_name, v_matched_title, v_matched_org, v_matched_slug, v_matched_avatar
    from public.profiles p
    left join public.company_profiles cp on cp.user_id = p.id
    where p.is_public = true
      and p.id <> v_caller_id
      and p.username_slug is not null
      and p.username_slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'
      and lower(p.username_slug) = v_slug
    limit 1;
  end if;

  -- Priority 2: Exact normalized email from contact_information
  if v_matched_slug is null and v_email is not null then
    select
      coalesce(nullif(trim(p.name), ''), 'Avtive Member'),
      coalesce(nullif(trim(p.title), ''), ''),
      coalesce(nullif(trim(p.organization), ''), nullif(trim(cp.company_name), ''), ''),
      p.username_slug,
      p.avatar_url
    into v_matched_name, v_matched_title, v_matched_org, v_matched_slug, v_matched_avatar
    from public.contact_information ci
    join public.profiles p on p.id = ci.user_id
    left join public.company_profiles cp on cp.user_id = p.id
    where p.is_public = true
      and p.id <> v_caller_id
      and p.username_slug is not null
      and p.username_slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'
      and ci.email is not null
      and lower(trim(ci.email)) = v_email
    limit 1;
  end if;

  -- Priority 3: Exact normalized phone from contact_information (phone + country_code)
  if v_matched_slug is null and v_phone is not null then
    select
      coalesce(nullif(trim(p.name), ''), 'Avtive Member'),
      coalesce(nullif(trim(p.title), ''), ''),
      coalesce(nullif(trim(p.organization), ''), nullif(trim(cp.company_name), ''), ''),
      p.username_slug,
      p.avatar_url
    into v_matched_name, v_matched_title, v_matched_org, v_matched_slug, v_matched_avatar
    from public.contact_information ci
    join public.profiles p on p.id = ci.user_id
    left join public.company_profiles cp on cp.user_id = p.id
    where p.is_public = true
      and p.id <> v_caller_id
      and p.username_slug is not null
      and p.username_slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'
      and ci.phone is not null
      and public.normalize_phone_for_match(ci.phone, ci.country_code) = v_phone
    limit 1;
  end if;

  if v_matched_slug is null then
    return jsonb_build_object('status', 'not_found');
  end if;

  return jsonb_build_object(
    'status', 'matched',
    'profile', jsonb_build_object(
      'name', v_matched_name,
      'title', v_matched_title,
      'organization', v_matched_org,
      'usernameSlug', v_matched_slug,
      'profileUrl', '/p/' || v_matched_slug,
      'avatarUrl', v_matched_avatar
    )
  );
end;
$$;

revoke all on function public.match_public_profile_from_card(text, text, text) from public, anon;
grant execute on function public.match_public_profile_from_card(text, text, text) to authenticated, service_role;
