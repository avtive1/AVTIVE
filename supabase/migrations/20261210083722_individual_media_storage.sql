-- Stage 2: Public Profile Media & Private Card Scans Storage Buckets with User-Scoped RLS

-- 1. Public profile-media bucket for published card images (avatars, covers, QR logos, backgrounds, email banners)
-- Strictly allows JPEG/PNG/WebP only (no SVG to prevent stored XSS) and enforces 5 MB size cap.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  true,
  5242880,
  array[
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "profile_media_public_read" on storage.objects;
create policy "profile_media_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'profile-media');

drop policy if exists "profile_media_insert_own" on storage.objects;
create policy "profile_media_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "profile_media_update_own" on storage.objects;
create policy "profile_media_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  )
  with check (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "profile_media_delete_own" on storage.objects;
create policy "profile_media_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

-- 2. Private card-scans bucket for scanned third-party business card images (strict owner-only access)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'card-scans',
  'card-scans',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "card_scans_select_own" on storage.objects;
create policy "card_scans_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'card-scans'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "card_scans_insert_own" on storage.objects;
create policy "card_scans_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'card-scans'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "card_scans_update_own" on storage.objects;
create policy "card_scans_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'card-scans'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  )
  with check (
    bucket_id = 'card-scans'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "card_scans_delete_own" on storage.objects;
create policy "card_scans_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'card-scans'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );
