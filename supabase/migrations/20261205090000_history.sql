-- History & Rollback: append-only change log with snapshots, field-level diffs, and non-destructive reverts.
-- No FK on entity_id / parent_id / reverted_from_id so history entries survive entity deletion and 30-day pruning.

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

create index history_entries_user_ts_idx
  on public.history_entries (user_id, timestamp desc);
create index history_entries_user_entity_idx
  on public.history_entries (user_id, entity_type, entity_id, timestamp desc);
create index history_entries_user_action_idx
  on public.history_entries (user_id, action, timestamp desc);

alter table public.history_entries enable row level security;

create policy "history_entries: read own"
  on public.history_entries for select to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);

create policy "history_entries: insert own"
  on public.history_entries for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id);

create policy "history_entries: update own"
  on public.history_entries for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id);

create policy "history_entries: delete own"
  on public.history_entries for delete to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id);

grant select, insert, update, delete on public.history_entries to authenticated;
revoke all on public.history_entries from anon;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.history_entries;
