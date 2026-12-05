-- TODO UNIVERSE: draft Supabase schema (not applied yet).
-- Mirrors src/lib/types.ts (data model v2). camelCase fields map to snake_case columns in the adapter.

create table public.universes (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  description text not null default '',
  icon        text not null default 'sparkles',   -- Lucide icon name (see src/lib/icons.tsx)
  color       text not null default '#e63946',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create type public.task_status as enum ('todo', 'doing', 'done');
create type public.node_kind as enum ('main', 'task', 'shape', 'group', 'text');
create type public.card_shape as enum ('rounded', 'sharp', 'pill', 'bubble');
create type public.edge_kind as enum ('flow', 'group', 'diagram');

create table public.tasks (
  id            text primary key,
  universe_id   text not null references public.universes (id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind          public.node_kind not null default 'task',
  title         text not null,
  icon          text not null default 'list-todo',
  color         text not null default '',          -- '' = theme default
  shape         public.card_shape,                  -- null = default from settings
  status        public.task_status not null default 'todo',
  date          date,
  start_time    time,
  end_time      time,
  content       jsonb,                              -- BlockNote document
  links         jsonb not null default '[]'::jsonb, -- [{id, url, kind: 'canva'|'link', title}]
  position_x    double precision not null default 0,
  position_y    double precision not null default 0,
  collapsed     boolean not null default false,
  diagram       jsonb,                              -- DiagramNodeMeta for shape/group/text nodes
  gcal_event_id text,
  source        jsonb,                              -- {type: 'notion'|'gcal', id, url}
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on public.tasks (universe_id);
create index on public.tasks (user_id, date);
-- one Main node per universe
create unique index tasks_one_main on public.tasks (universe_id) where kind = 'main';

create table public.task_links (
  id            text primary key,
  universe_id   text not null references public.universes (id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source        text not null references public.tasks (id) on delete cascade,
  target        text not null references public.tasks (id) on delete cascade,
  kind          public.edge_kind not null default 'flow',  -- flow = target waits for source; diagram = freeform link
  source_handle text check (source_handle is null or source_handle in ('top', 'right', 'bottom', 'left')),
  target_handle text check (target_handle is null or target_handle in ('top', 'right', 'bottom', 'left')),
  label         text not null default '' check (char_length(label) <= 80),
  style         jsonb,                              -- {pathType, strokeStyle, color, markerStart, markerEnd, flowAnimation}
  created_at    timestamptz not null default now(),
  unique (source, target),
  check (source <> target)
);
create index on public.task_links (universe_id);

-- Row level security: each user only sees their own data.
alter table public.universes  enable row level security;
alter table public.tasks      enable row level security;
alter table public.task_links enable row level security;

create policy "own universes" on public.universes
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own tasks" on public.tasks
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own task links" on public.task_links
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- History & Rollback (applied via supabase/migrations/20261205090000_history.sql; uses Clerk JWT sub in production).
create table public.history_entries (
  id               text primary key,
  user_id          text not null default (auth.jwt() ->> 'sub'),
  timestamp        timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  action           text not null check (action in ('create', 'update', 'delete', 'revert')),
  entity_type      text not null check (entity_type in ('task', 'universe', 'note', 'semester', 'event')),
  entity_id        text not null,
  entity_title     text not null default '' check (char_length(entity_title) <= 200),
  parent_id        text,
  before_snapshot  jsonb,
  after_snapshot   jsonb,
  diffs            jsonb not null default '[]'::jsonb,
  reverted_from_id text,
  metadata         jsonb
);
create index history_entries_user_ts_idx on public.history_entries (user_id, timestamp desc);
create index history_entries_user_entity_idx on public.history_entries (user_id, entity_type, entity_id, timestamp desc);
alter table public.history_entries enable row level security;
create policy "history_entries: read own" on public.history_entries for select to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);
create policy "history_entries: insert own" on public.history_entries for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id);
create policy "history_entries: update own" on public.history_entries for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id);
create policy "history_entries: delete own" on public.history_entries for delete to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);
