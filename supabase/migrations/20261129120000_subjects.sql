-- MVP week 5: semesters, subject details on spaces, assignments, and class / exam events.
-- Additive only: existing spaces stay projects, existing tasks stay plain tasks.

-- ---------- semesters ----------
create table public.semesters (
  id         text primary key,
  user_id    text not null default (auth.jwt() ->> 'sub'),
  name       text not null check (char_length(name) between 1 and 60),
  starts_on  date not null,
  ends_on    date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index semesters_user_id_idx on public.semesters (user_id);

alter table public.semesters enable row level security;
create policy "semesters: read own"   on public.semesters for select to authenticated using ((select auth.jwt() ->> 'sub') = user_id);
create policy "semesters: insert own" on public.semesters for insert to authenticated with check ((select auth.jwt() ->> 'sub') = user_id);
create policy "semesters: update own" on public.semesters for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id) with check ((select auth.jwt() ->> 'sub') = user_id);
create policy "semesters: delete own" on public.semesters for delete to authenticated using ((select auth.jwt() ->> 'sub') = user_id);

-- ---------- subject details on spaces (type = 'subject' already exists) ----------
alter table public.spaces
  add column code        text not null default '' check (char_length(code) <= 20),
  add column teacher     text not null default '' check (char_length(teacher) <= 120),
  add column room        text not null default '' check (char_length(room) <= 120),
  add column semester_id text references public.semesters (id) on delete set null;
create index spaces_semester_id_idx on public.spaces (semester_id) where semester_id is not null;

-- a space may only point at one of your own semesters
drop policy "spaces: insert own" on public.spaces;
drop policy "spaces: update own" on public.spaces;
create policy "spaces: insert own" on public.spaces for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and (spaces.semester_id is null
      or exists (select 1 from public.semesters m where m.id = spaces.semester_id and m.user_id = (select auth.jwt() ->> 'sub'))));
create policy "spaces: update own" on public.spaces for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and (spaces.semester_id is null
      or exists (select 1 from public.semesters m where m.id = spaces.semester_id and m.user_id = (select auth.jwt() ->> 'sub'))));

-- ---------- assignments are tasks of their own type ----------
alter table public.tasks
  add column task_type text not null default 'task' check (task_type in ('task', 'assignment'));

-- ---------- events: weekly classes and one-off exams of a subject ----------
create table public.events (
  id         text primary key,
  user_id    text not null default (auth.jwt() ->> 'sub'),
  space_id   text not null references public.spaces (id) on delete cascade,
  kind       text not null check (kind in ('class', 'exam')),
  title      text not null default '' check (char_length(title) <= 200),
  weekday    smallint check (weekday between 0 and 6),   -- class: 0 = Sunday
  date       date,                                        -- exam
  start_time text check (start_time ~ '^\d{2}:\d{2}$'),
  end_time   text check (end_time ~ '^\d{2}:\d{2}$'),
  location   text not null default '' check (char_length(location) <= 120),
  notes      text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'class' and weekday is not null and start_time is not null) or (kind = 'exam' and date is not null))
);
create index events_user_id_idx on public.events (user_id);
create index events_space_id_idx on public.events (space_id);
create index events_user_exam_date_idx on public.events (user_id, date) where kind = 'exam';

alter table public.events enable row level security;
create policy "events: read own"   on public.events for select to authenticated using ((select auth.jwt() ->> 'sub') = user_id);
create policy "events: insert own" on public.events for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.spaces s where s.id = events.space_id and s.user_id = (select auth.jwt() ->> 'sub')));
create policy "events: update own" on public.events for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.spaces s where s.id = events.space_id and s.user_id = (select auth.jwt() ->> 'sub')));
create policy "events: delete own" on public.events for delete to authenticated using ((select auth.jwt() ->> 'sub') = user_id);

grant select, insert, update, delete on public.semesters, public.events to authenticated;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.semesters, public.events;
