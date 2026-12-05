-- StudyFlow Diagram Studio: diagram node kinds & metadata on public.tasks,
-- plus freeform diagram links, handle anchors, inline labels, and edge styling/animation on public.task_links.
-- Idempotent and additive: existing tasks, task_links, and RLS policies continue working unchanged.

-- ---------- public.tasks: extend kind check + add diagram jsonb ----------
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.tasks'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ~* '\ykind\y'
  loop
    execute format('alter table public.tasks drop constraint if exists %I', c.conname);
  end loop;
end
$$;

alter table public.tasks
  add constraint tasks_kind_check
  check (kind in ('main', 'task', 'shape', 'group', 'text'));

alter table public.tasks
  add column if not exists diagram jsonb;

-- ---------- public.task_links: extend kind check + add handle, label, style columns ----------
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.task_links'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ~* '\ykind\y'
  loop
    execute format('alter table public.task_links drop constraint if exists %I', c.conname);
  end loop;
end
$$;

alter table public.task_links
  add constraint task_links_kind_check
  check (kind in ('flow', 'group', 'diagram'));

alter table public.task_links
  add column if not exists source_handle text,
  add column if not exists target_handle text,
  add column if not exists label text not null default '',
  add column if not exists style jsonb;

alter table public.task_links
  drop constraint if exists task_links_source_handle_check,
  drop constraint if exists task_links_target_handle_check,
  drop constraint if exists task_links_label_length_check;

alter table public.task_links
  add constraint task_links_source_handle_check
    check (source_handle is null or source_handle in ('top', 'right', 'bottom', 'left')),
  add constraint task_links_target_handle_check
    check (target_handle is null or target_handle in ('top', 'right', 'bottom', 'left')),
  add constraint task_links_label_length_check
    check (char_length(label) <= 80);
