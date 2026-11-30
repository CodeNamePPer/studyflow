-- Storage bucket for notebook images: private, one folder per user at note-images/<user id>/<image id>.
-- Mirrors note-pdfs: binaries live in Storage (not base64 in note_pages.items).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-images', 'note-images', false, 20971520, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "note-images: read own" on storage.objects for select to authenticated
  using (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "note-images: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "note-images: update own" on storage.objects for update to authenticated
  using (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'))
  with check (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "note-images: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
