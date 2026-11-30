-- MVP QA: close gaps found by the RLS tests (supabase/tests/rls.test.mts).

-- ---------- task_links: space and both tasks must be yours, on insert and on update ----------
-- Before: insert never checked space_id, and update never re-checked source / target / space_id,
-- so a link could be pointed at someone else's task or space (row stayed yours, but it probed
-- their ids and tied your row to their data through the foreign keys).
drop policy "task_links: insert own" on public.task_links;
drop policy "task_links: update own" on public.task_links;

create policy "task_links: insert own" on public.task_links for insert to authenticated
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.spaces s where s.id = task_links.space_id and s.user_id = (select auth.jwt() ->> 'sub'))
    and exists (select 1 from public.tasks t where t.id = task_links.source and t.user_id = (select auth.jwt() ->> 'sub'))
    and exists (select 1 from public.tasks t where t.id = task_links.target and t.user_id = (select auth.jwt() ->> 'sub')));

create policy "task_links: update own" on public.task_links for update to authenticated
  using ((select auth.jwt() ->> 'sub') = user_id)
  with check ((select auth.jwt() ->> 'sub') = user_id
    and exists (select 1 from public.spaces s where s.id = task_links.space_id and s.user_id = (select auth.jwt() ->> 'sub'))
    and exists (select 1 from public.tasks t where t.id = task_links.source and t.user_id = (select auth.jwt() ->> 'sub'))
    and exists (select 1 from public.tasks t where t.id = task_links.target and t.user_id = (select auth.jwt() ->> 'sub')));

-- ---------- anonymous visitors: no table privileges at all ----------
-- Phase 0 did this for its tables; tables added since got Supabase's default grants to anon.
-- RLS already returned nothing to anon (every policy is "to authenticated"); this is belt and braces.
revoke all on public.semesters, public.events, public.notes, public.note_task_links,
  public.note_pages, public.pdf_assets from anon;
