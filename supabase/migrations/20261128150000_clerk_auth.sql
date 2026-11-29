-- Sign-in moves from Supabase Auth to Clerk (Google + GitHub).
-- Supabase trusts Clerk session tokens through its Clerk third-party auth integration;
-- the token's `sub` claim is the Clerk user id (e.g. "user_2abc…"), which is text, not a uuid.
-- So user_id columns become text, stop pointing at auth.users, and RLS reads auth.jwt()->>'sub'.
-- Existing rows keep their old Supabase user id (as text) and stay unreachable until reassigned.

-- ---------- drop old policies (they reference the uuid columns) ----------
drop policy "profiles: read own"     on public.profiles;
drop policy "profiles: update own"   on public.profiles;
drop policy "spaces: read own"       on public.spaces;
drop policy "spaces: insert own"     on public.spaces;
drop policy "spaces: update own"     on public.spaces;
drop policy "spaces: delete own"     on public.spaces;
drop policy "tasks: read own"        on public.tasks;
drop policy "tasks: insert own"      on public.tasks;
drop policy "tasks: update own"      on public.tasks;
drop policy "tasks: delete own"      on public.tasks;
drop policy "task_links: read own"   on public.task_links;
drop policy "task_links: insert own" on public.task_links;
drop policy "task_links: update own" on public.task_links;
drop policy "task_links: delete own" on public.task_links;

-- ---------- Supabase Auth no longer creates users ----------
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- ---------- drop foreign keys to auth.users ----------
do $$
declare r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where confrelid = 'auth.users'::regclass
      and conrelid in ('public.profiles'::regclass, 'public.spaces'::regclass,
                       'public.tasks'::regclass, 'public.task_links'::regclass)
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

-- ---------- uuid -> text (Clerk ids) ----------
alter table public.profiles   alter column id      type text using id::text;
alter table public.spaces     alter column user_id type text using user_id::text;
alter table public.tasks      alter column user_id type text using user_id::text;
alter table public.task_links alter column user_id type text using user_id::text;

alter table public.profiles   alter column id      set default (auth.jwt() ->> 'sub');
alter table public.spaces     alter column user_id set default (auth.jwt() ->> 'sub');
alter table public.tasks      alter column user_id set default (auth.jwt() ->> 'sub');
alter table public.task_links alter column user_id set default (auth.jwt() ->> 'sub');

-- ---------- row level security on the Clerk user id ----------
create policy "profiles: read own"   on public.profiles for select to authenticated using ((select auth.jwt() ->> 'sub') = id);
create policy "profiles: insert own" on public.profiles for insert to authenticated with check ((select auth.jwt() ->> 'sub') = id);
create policy "profiles: update own" on public.profiles for update to authenticated
  using ((select auth.jwt() ->> 'sub') = id) with check ((select auth.jwt() ->> 'sub') = id);
grant insert on public.profiles to authenticated;

create policy "spaces: read own"   on public.spaces for select to authenticated using ((select auth.jwt() ->> 'sub') = user_id);
create policy "spaces: insert own" on public.spaces for insert to authenticated with check ((select auth.jwt() ->> 'sub') = user_id);
create policy "spaces: update own" on public.spaces for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id) with check ((select auth.jwt() ->> 'sub') = user_id);
create policy "spaces: delete own" on public.spaces for delete to authenticated using ((select auth.jwt() ->> 'sub') = user_id);

-- a task is either in the Inbox (no space) or in one of your own spaces
create policy "tasks: read own"   on public.tasks for select to authenticated using ((select auth.jwt() ->> 'sub') = user_id);
create policy "tasks: insert own" on public.tasks for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and (tasks.space_id is null
      or exists (select 1 from public.spaces s where s.id = tasks.space_id and s.user_id = (select auth.jwt() ->> 'sub'))));
create policy "tasks: update own" on public.tasks for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and (tasks.space_id is null
      or exists (select 1 from public.spaces s where s.id = tasks.space_id and s.user_id = (select auth.jwt() ->> 'sub'))));
create policy "tasks: delete own" on public.tasks for delete to authenticated using ((select auth.jwt() ->> 'sub') = user_id);

create policy "task_links: read own"   on public.task_links for select to authenticated using ((select auth.jwt() ->> 'sub') = user_id);
create policy "task_links: insert own" on public.task_links for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.tasks t where t.id = task_links.source and t.user_id = (select auth.jwt() ->> 'sub'))
    and exists (select 1 from public.tasks t where t.id = task_links.target and t.user_id = (select auth.jwt() ->> 'sub')));
create policy "task_links: update own" on public.task_links for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id) with check ((select auth.jwt() ->> 'sub') = user_id);
create policy "task_links: delete own" on public.task_links for delete to authenticated using ((select auth.jwt() ->> 'sub') = user_id);
