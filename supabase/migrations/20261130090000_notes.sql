-- MVP week 6: notes as their own entity (lecture / assignment / exam prep / general),
-- optionally inside a subject or project, and links between notes and tasks.
-- Additive only: a task keeps its own note page in tasks.content.

-- ---------- notes ----------
create table public.notes (
  id         text primary key,
  user_id    text not null default (auth.jwt() ->> 'sub'),
  space_id   text references public.spaces (id) on delete cascade,   -- null = not in a subject/project yet
  kind       text not null default 'general' check (kind in ('lecture', 'assignment', 'exam', 'general')),
  title      text not null default '' check (char_length(title) <= 200),
  content    jsonb,                                                   -- BlockNote document
  plain_text text not null default '',                                -- text of content, for lists and search
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_user_updated_idx on public.notes (user_id, updated_at desc);
create index notes_space_id_idx on public.notes (space_id) where space_id is not null;

alter table public.notes enable row level security;
create policy "notes: read own"   on public.notes for select to authenticated using ((select auth.jwt() ->> 'sub') = user_id);
create policy "notes: insert own" on public.notes for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and (notes.space_id is null
      or exists (select 1 from public.spaces s where s.id = notes.space_id and s.user_id = (select auth.jwt() ->> 'sub'))));
create policy "notes: update own" on public.notes for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and (notes.space_id is null
      or exists (select 1 from public.spaces s where s.id = notes.space_id and s.user_id = (select auth.jwt() ->> 'sub'))));
create policy "notes: delete own" on public.notes for delete to authenticated using ((select auth.jwt() ->> 'sub') = user_id);

-- ---------- note <-> task links ----------
-- the app uses "<note id>_<task id>" as the id, so linking the same pair twice is the same row
create table public.note_task_links (
  id         text primary key,
  user_id    text not null default (auth.jwt() ->> 'sub'),
  note_id    text not null references public.notes (id) on delete cascade,
  task_id    text not null references public.tasks (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (note_id, task_id)
);
create index note_task_links_user_id_idx on public.note_task_links (user_id);
create index note_task_links_task_id_idx on public.note_task_links (task_id);

alter table public.note_task_links enable row level security;
create policy "note_task_links: read own" on public.note_task_links for select to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);
create policy "note_task_links: insert own" on public.note_task_links for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.notes n where n.id = note_task_links.note_id and n.user_id = (select auth.jwt() ->> 'sub'))
    and exists (select 1 from public.tasks t where t.id = note_task_links.task_id and t.user_id = (select auth.jwt() ->> 'sub')));
create policy "note_task_links: update own" on public.note_task_links for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.notes n where n.id = note_task_links.note_id and n.user_id = (select auth.jwt() ->> 'sub'))
    and exists (select 1 from public.tasks t where t.id = note_task_links.task_id and t.user_id = (select auth.jwt() ->> 'sub')));
create policy "note_task_links: delete own" on public.note_task_links for delete to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);

grant select, insert, update, delete on public.notes, public.note_task_links to authenticated;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.notes, public.note_task_links;
