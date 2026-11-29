-- StudyFlow Phase 0: accounts + the data the app already has (projects, tasks, links).
-- Client-generated text ids (nanoid) so tasks can be created offline and synced later.
-- Students features (semesters, notes, events, inbox) arrive in later migrations.

-- ---------- profiles ----------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  settings     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- spaces (a project now; a subject in the MVP) ----------
create table public.spaces (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type        text not null default 'project' check (type in ('project', 'subject')),
  name        text not null check (char_length(name) between 1 and 200),
  description text not null default '',
  icon        text not null default 'sparkles',
  color       text not null default '#3e63dd',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index spaces_user_id_idx on public.spaces (user_id);

-- ---------- tasks (includes each project's Main node, kind = 'main') ----------
create table public.tasks (
  id            text primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id      text not null references public.spaces (id) on delete cascade,
  kind          text not null default 'task' check (kind in ('main', 'task')),
  title         text not null default '',
  icon          text not null default 'list-todo',
  color         text not null default '',
  shape         text check (shape in ('rounded', 'sharp', 'pill', 'bubble')),
  status        text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  date          date,
  start_time    text check (start_time ~ '^\d{2}:\d{2}$'),
  end_time      text check (end_time ~ '^\d{2}:\d{2}$'),
  content       jsonb,
  links         jsonb not null default '[]'::jsonb,
  position_x    double precision not null default 0,
  position_y    double precision not null default 0,
  collapsed     boolean not null default false,
  gcal_event_id text,
  source        jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index tasks_user_id_idx on public.tasks (user_id);
create index tasks_space_id_idx on public.tasks (space_id);
create index tasks_user_date_idx on public.tasks (user_id, date) where date is not null;

-- ---------- task_links (dependencies / grouping on the Plan view) ----------
create table public.task_links (
  id         text primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id   text not null references public.spaces (id) on delete cascade,
  source     text not null references public.tasks (id) on delete cascade,
  target     text not null references public.tasks (id) on delete cascade,
  kind       text not null default 'flow' check (kind in ('flow', 'group')),
  created_at timestamptz not null default now(),
  unique (source, target),
  check (source <> target)
);
create index task_links_user_id_idx on public.task_links (user_id);
create index task_links_space_id_idx on public.task_links (space_id);
create index task_links_source_idx on public.task_links (source);
create index task_links_target_idx on public.task_links (target);

-- ---------- row level security ----------
alter table public.profiles   enable row level security;
alter table public.spaces     enable row level security;
alter table public.tasks      enable row level security;
alter table public.task_links enable row level security;

create policy "profiles: read own"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "spaces: read own"   on public.spaces for select to authenticated using ((select auth.uid()) = user_id);
create policy "spaces: insert own" on public.spaces for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "spaces: update own" on public.spaces for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "spaces: delete own" on public.spaces for delete to authenticated using ((select auth.uid()) = user_id);

-- a task may only point at one of your own spaces (FK checks alone would allow someone else's)
create policy "tasks: read own"   on public.tasks for select to authenticated using ((select auth.uid()) = user_id);
create policy "tasks: insert own" on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.spaces s where s.id = tasks.space_id and s.user_id = (select auth.uid())));
create policy "tasks: update own" on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.spaces s where s.id = tasks.space_id and s.user_id = (select auth.uid())));
create policy "tasks: delete own" on public.tasks for delete to authenticated using ((select auth.uid()) = user_id);

create policy "task_links: read own"   on public.task_links for select to authenticated using ((select auth.uid()) = user_id);
create policy "task_links: insert own" on public.task_links for insert to authenticated
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.tasks t where t.id = task_links.source and t.user_id = (select auth.uid()))
    and exists (select 1 from public.tasks t where t.id = task_links.target and t.user_id = (select auth.uid())));
create policy "task_links: update own" on public.task_links for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "task_links: delete own" on public.task_links for delete to authenticated using ((select auth.uid()) = user_id);

-- only signed-in users touch these tables; anonymous visitors get nothing
revoke all on public.profiles, public.spaces, public.tasks, public.task_links from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.spaces, public.tasks, public.task_links to authenticated;

-- ---------- realtime (desktop <-> mobile) ----------
alter table public.spaces replica identity full;
alter table public.tasks replica identity full;
alter table public.task_links replica identity full;
alter publication supabase_realtime add table public.spaces, public.tasks, public.task_links;
