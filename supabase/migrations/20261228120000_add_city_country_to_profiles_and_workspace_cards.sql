-- Forward-only additive migration: add separate nullable city and country columns
-- to public.profiles and public.workspace_cards without modifying existing location values.
-- Also update public.get_public_card(text) to expose city/country and compose display location
-- as "City, Country" (falling back to legacy location when city/country are unset).
-- Review before applying to production.

alter table public.profiles
  add column if not exists city text,
  add column if not exists country text;

alter table public.workspace_cards
  add column if not exists city text,
  add column if not exists country text;

comment on column public.profiles.city is 'Separate city field for the user profile location (optional). Preserves legacy location column.';
comment on column public.profiles.country is 'Separate country field for the user profile location (optional). Preserves legacy location column.';
comment on column public.workspace_cards.city is 'Separate city field for workspace card location (optional). Preserves legacy location column.';
comment on column public.workspace_cards.country is 'Separate country field for workspace card location (optional). Preserves legacy location column.';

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
      'city', case when coalesce((p.visibility_config -> 'fields' ->> 'location')::boolean, true) then nullif(trim(p.city), '') else null end,
      'country', case when coalesce((p.visibility_config -> 'fields' ->> 'location')::boolean, true) then nullif(trim(p.country), '') else null end,
      'location', case when coalesce((p.visibility_config -> 'fields' ->> 'location')::boolean, true)
        then coalesce(
          nullif(concat_ws(', ', nullif(trim(p.city), ''), nullif(trim(p.country), '')), ''),
          nullif(trim(p.location), '')
        )
        else null end,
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
      and nullif(trim(coalesce(p.username_slug, '')), '') is not null
      and lower(p.username_slug) = lower(trim(coalesce(p_slug, '')))
      and not public.is_user_suspended(p.id)
      and not exists (
        select 1
        from public.account_lifecycle_requests alr
        where alr.user_id = p.id
          and alr.status = 'active'
      )
      -- Mandatory 100% profile completion gate (matches calculateProfileCompletion + empty-string safe org fallback)
      and nullif(trim(coalesce(p.name, '')), '') is not null
      and nullif(trim(coalesce(p.title, '')), '') is not null
      and coalesce(nullif(trim(p.organization), ''), nullif(trim(cp.company_name), '')) is not null
      and nullif(trim(coalesce(p.about, '')), '') is not null
      and nullif(trim(coalesce(p.avatar_url, '')), '') is not null
      and exists (
        select 1
        from public.social_links sl
        where sl.user_id = p.id
          and nullif(trim(coalesce(sl.platform, '')), '') is not null
          and nullif(trim(coalesce(sl.username, '')), '') is not null
      )
      and nullif(trim(coalesce(ci.email, '')), '') is not null
      and (
        nullif(trim(coalesce(ci.phone, '')), '') is not null
        or nullif(trim(coalesce(ci.address, '')), '') is not null
      )
      and (
        (case when jsonb_typeof(pe.skills) = 'array' then jsonb_array_length(pe.skills) else 0 end)
        + (case when jsonb_typeof(pe.services) = 'array' then jsonb_array_length(pe.services) else 0 end)
      ) > 0
    limit 1
  ),
  ws_card as (
    select jsonb_build_object(
      'username_slug', wc.username_slug,
      'name', coalesce(nullif(trim(wc.name), ''), w.name),
      'title', case when coalesce((wc.visibility_config -> 'fields' ->> 'title')::boolean, true) then wc.title else null end,
      'organization', case when coalesce((wc.visibility_config -> 'fields' ->> 'organization')::boolean, true) then wc.organization else null end,
      'city', case when coalesce((wc.visibility_config -> 'fields' ->> 'location')::boolean, true) then nullif(trim(wc.city), '') else null end,
      'country', case when coalesce((wc.visibility_config -> 'fields' ->> 'location')::boolean, true) then nullif(trim(wc.country), '') else null end,
      'location', case when coalesce((wc.visibility_config -> 'fields' ->> 'location')::boolean, true)
        then coalesce(
          nullif(concat_ws(', ', nullif(trim(wc.city), ''), nullif(trim(wc.country), '')), ''),
          nullif(trim(wc.location), '')
        )
        else null end,
      'about', case when coalesce((wc.visibility_config -> 'sections' ->> 'about')::boolean, true) then wc.about else null end,
      'avatar_url', coalesce(nullif(trim(wc.avatar_url), ''), nullif(trim(w.icon_url), '')),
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
    left join public.lead_capture_configs lcc on lcc.workspace_id = wc.workspace_id
    where wc.is_public = true
      and w.status = 'active'
      and w.archived_at is null
      and nullif(trim(coalesce(wc.username_slug, '')), '') is not null
      and lower(wc.username_slug) = lower(trim(coalesce(p_slug, '')))
      and not public.is_user_suspended(w.owner_user_id)
      -- Mandatory 100% profile completion gate (matches calculateProfileCompletion for workspace cards)
      and nullif(trim(coalesce(wc.name, '')), '') is not null
      and nullif(trim(coalesce(wc.title, '')), '') is not null
      and nullif(trim(coalesce(wc.organization, '')), '') is not null
      and nullif(trim(coalesce(wc.about, '')), '') is not null
      and nullif(trim(coalesce(wc.avatar_url, '')), '') is not null
      and (case when jsonb_typeof(wc.social_links) = 'array' then jsonb_array_length(wc.social_links) else 0 end) > 0
      and nullif(trim(coalesce(wc.contact_email, '')), '') is not null
      and (
        nullif(trim(coalesce(wc.contact_phone, '')), '') is not null
        or nullif(trim(coalesce(wc.contact_address, '')), '') is not null
      )
      and (
        (case when jsonb_typeof(wc.skills) = 'array' then jsonb_array_length(wc.skills) else 0 end)
        + (case when jsonb_typeof(wc.services) = 'array' then jsonb_array_length(wc.services) else 0 end)
      ) > 0
    limit 1
  )
  select coalesce(
    (select card_json from personal_card),
    (select card_json from ws_card)
  );
$$;

revoke all on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated, service_role;
