-- MVP week 3: Inbox. A task may exist without a project (space_id null) until it's sorted.

alter table public.tasks alter column space_id drop not null;

-- re-create the write policies: a task is either in the Inbox or in one of your own spaces
drop policy "tasks: insert own" on public.tasks;
drop policy "tasks: update own" on public.tasks;

create policy "tasks: insert own" on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id
    and (tasks.space_id is null
      or exists (select 1 from public.spaces s where s.id = tasks.space_id and s.user_id = (select auth.uid()))));

create policy "tasks: update own" on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id
    and (tasks.space_id is null
      or exists (select 1 from public.spaces s where s.id = tasks.space_id and s.user_id = (select auth.uid()))));

-- the Inbox list: your unsorted tasks, newest first
create index tasks_inbox_idx on public.tasks (user_id, created_at desc) where space_id is null;
