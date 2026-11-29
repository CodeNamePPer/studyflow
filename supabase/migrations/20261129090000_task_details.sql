-- MVP week 4: priority, time estimate and checklist on tasks. Additive only; existing rows get defaults.

alter table public.tasks
  add column priority     smallint not null default 0 check (priority between 0 and 4),
  add column estimate_min integer check (estimate_min is null or estimate_min between 1 and 1440),
  add column checklist    jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array');

-- Today sorts open tasks by date then priority
create index tasks_user_open_date_priority_idx on public.tasks (user_id, date, priority) where status <> 'done';
