-- Milestone 2A — Phase 2B: Private Resumes Storage Bucket & RLS
-- Stores uploaded onboarding CVs privately scoped to `<auth.uid()>/<filename>`.
-- Never expose public URLs or allow unauthenticated access.

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'resumes',
  'resumes',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "resumes_select_own" on storage.objects;
create policy "resumes_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resumes'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "resumes_insert_own" on storage.objects;
create policy "resumes_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resumes'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "resumes_update_own" on storage.objects;
create policy "resumes_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'resumes'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  )
  with check (
    bucket_id = 'resumes'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );

drop policy if exists "resumes_delete_own" on storage.objects;
create policy "resumes_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'resumes'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
  );
