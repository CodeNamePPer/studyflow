-- Notebook page items (text boxes, images).
-- Stored as a jsonb array on note_pages so items inherit the page row's RLS policies,
-- realtime updates, and per-page autosave without extra round-trips or joins.

alter table public.note_pages
  add column if not exists items jsonb not null default '[]'::jsonb;

alter table public.note_pages
  drop constraint if exists note_pages_items_valid;

alter table public.note_pages
  add constraint note_pages_items_valid
  check (jsonb_typeof(items) = 'array' and octet_length(items::text) <= 2000000);
