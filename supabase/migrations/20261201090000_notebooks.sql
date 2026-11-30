-- MVP week 8: handwritten notebooks (pages of ink, optionally over imported PDF pages).
-- Additive only. Ink is stored per page (not in notes.content) so a save sends one small page.

-- ---------- notes: text or notebook ----------
alter table public.notes
  add column format text not null default 'text' check (format in ('text', 'notebook'));
alter table public.notes
  add column if not exists cover text check (cover is null or char_length(cover) <= 250000);

-- ---------- notebook pages ----------
create table public.note_pages (
  id         text primary key,
  user_id    text not null default (auth.jwt() ->> 'sub'),
  note_id    text not null references public.notes (id) on delete cascade,
  order_key  double precision not null default 0,
  template   text not null default 'blank' check (template in ('blank', 'lined', 'grid', 'dotted')),
  paper_color text not null default 'white' check (paper_color in ('white', 'cream', 'yellow', 'sky', 'dark')),
  width      real not null default 595 check (width between 36 and 14400),     -- points
  height     real not null default 842 check (height between 36 and 14400),
  pdf_id     text,                                                            -- pdf_assets.id (no FK: the file may still be uploading)
  pdf_page   integer check (pdf_page is null or pdf_page >= 1),
  strokes    text not null default '',                                        -- encoded ink (src/lib/ink/encode.ts)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(strokes) <= 8000000)
);
create index note_pages_note_id_idx on public.note_pages (note_id);
create index note_pages_user_id_idx on public.note_pages (user_id);

alter table public.note_pages enable row level security;
create policy "note_pages: read own" on public.note_pages for select to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);
create policy "note_pages: insert own" on public.note_pages for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.notes n where n.id = note_pages.note_id and n.user_id = (select auth.jwt() ->> 'sub')));
create policy "note_pages: update own" on public.note_pages for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.notes n where n.id = note_pages.note_id and n.user_id = (select auth.jwt() ->> 'sub')));
create policy "note_pages: delete own" on public.note_pages for delete to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);

-- ---------- imported PDFs (details; the file is in storage at note-pdfs/<user id>/<id>.pdf) ----------
create table public.pdf_assets (
  id         text primary key,
  user_id    text not null default (auth.jwt() ->> 'sub'),
  note_id    text not null references public.notes (id) on delete cascade,
  name       text not null default 'document.pdf' check (char_length(name) <= 200),
  size       bigint not null default 0 check (size >= 0),
  page_count integer not null default 0 check (page_count >= 0),
  created_at timestamptz not null default now()
);
create index pdf_assets_note_id_idx on public.pdf_assets (note_id);
create index pdf_assets_user_id_idx on public.pdf_assets (user_id);

alter table public.pdf_assets enable row level security;
create policy "pdf_assets: read own" on public.pdf_assets for select to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);
create policy "pdf_assets: insert own" on public.pdf_assets for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.notes n where n.id = pdf_assets.note_id and n.user_id = (select auth.jwt() ->> 'sub')));
create policy "pdf_assets: update own" on public.pdf_assets for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.notes n where n.id = pdf_assets.note_id and n.user_id = (select auth.jwt() ->> 'sub')));
create policy "pdf_assets: delete own" on public.pdf_assets for delete to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);

grant select, insert, update, delete on public.note_pages, public.pdf_assets to authenticated;

-- ---------- storage: private bucket, one folder per user ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-pdfs', 'note-pdfs', false, 104857600, array['application/pdf'])
on conflict (id) do nothing;

create policy "note-pdfs: read own" on storage.objects for select to authenticated
  using (bucket_id = 'note-pdfs' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "note-pdfs: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-pdfs' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "note-pdfs: update own" on storage.objects for update to authenticated
  using (bucket_id = 'note-pdfs' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'))
  with check (bucket_id = 'note-pdfs' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "note-pdfs: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'note-pdfs' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));

-- ---------- realtime ----------
alter publication supabase_realtime add table public.note_pages;
