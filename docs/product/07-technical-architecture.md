# 07 · Technical Architecture, Database, API, Security

## 1. หลักการ: คง Stack เดิม เพิ่มเฉพาะที่จำเป็น

| ชั้น | ปัจจุบัน | ข้อเสนอ | เหตุผล |
|---|---|---|---|
| Framework | Next.js 16 App Router + React 19 | **คงไว้** | ทำงานดี; route handler ใช้เป็น backend-for-frontend ได้ |
| Styling | Tailwind 4 + CSS variables (`themes.ts`) | **คงไว้**, เปลี่ยน token เป็นชุดใหม่ | กลไก theme ปัจจุบันรองรับ Light/Dark อยู่แล้ว |
| State | Zustand | **คงไว้** | เบาและพอสำหรับ local cache + UI state |
| Local storage | Dexie (IndexedDB) | **คงไว้ แต่เปลี่ยนบทบาท** เป็น cache + outbox (คิวงานที่ยังไม่ส่ง) | รองรับ offline capture ได้ทันที |
| Editor | BlockNote | **คงไว้** | ครอบคลุม block ตาม brief แล้ว |
| Plan view | React Flow | **คงไว้** (เฉพาะแท็บ Plan) | ทรัพย์สินที่ทำให้แตกต่าง |
| Backend | ไม่มี (มีแค่ Notion route) | **Supabase**: Postgres + Auth + RLS + Storage + Realtime | ตามแผนเดิมของโปรเจกต์ และแก้ pain #8 |
| AI | — | Server route → ผู้ให้บริการ LLM (Phase 3) | API key อยู่ฝั่ง server เท่านั้น |

**Dependencies ใหม่ที่จำเป็น (ต้องขออนุมัติก่อนติดตั้ง):**
- `@supabase/supabase-js`, `@supabase/ssr` — P0 (auth + data)
- RRULE library (เช่น `rrule`) — P1 เมื่อทำ recurring
- ไม่เพิ่ม UI library ใหม่ (ใช้ Tailwind + component เดิม)

## 2. Architecture Overview

```
Browser (Next.js client)
 ├─ UI (Today / Inbox / Calendar / Notes / Subjects / Plan)
 ├─ Zustand stores ──► Repository interface (มีแล้ว: src/lib/data/repository.ts)
 │                       ├─ DexieCache  (อ่านเร็ว, offline)          ◄── มีแล้ว
 │                       └─ SupabaseRepository (source of truth)     ◄── ใหม่
 ├─ Outbox (Dexie table): mutation ที่ยังไม่ถึง server → retry อัตโนมัติ
 └─ Realtime subscription (Supabase) → อัปเดต cache เมื่ออุปกรณ์อื่นแก้

Next.js server (route handlers, ตรวจ session ทุกครั้ง)
 ├─ /api/notion/*      (มีแล้ว → เพิ่ม auth + อ่าน secret จากฐานข้อมูลที่เข้ารหัส)
 ├─ /api/google/*      (P1: OAuth code flow + refresh token แทน token ในเบราว์เซอร์)
 ├─ /api/ai/*          (P2: parse, breakdown, summarize — opt-in, rate limit)
 └─ /api/push/*        (P1: Web Push subscription + ส่ง reminder ผ่าน scheduled job)

Supabase
 ├─ Postgres + RLS (ทุกตารางมี user_id)
 ├─ Auth (Google, email magic link)
 ├─ Storage (bucket attachments/{user_id}/...)
 └─ Edge Function / pg_cron (P1: reminders, recurring materialization)
```

## 3. Database Architecture Proposal

ปรับจาก entity ใน brief ให้เหลือเท่าที่ requirements ต้องการ (ร่างปัจจุบันอยู่ที่ `supabase/schema.sql` — **ยังไม่สร้าง migration จนกว่าจะได้รับอนุญาต**)

| ตาราง | หน้าที่ | หมายเหตุ |
|---|---|---|
| `profiles` | ชื่อ, timezone, student_mode, settings (jsonb) | 1:1 กับ `auth.users`; settings ย้ายจาก localStorage |
| `semesters` | ปีการศึกษา, ภาค (1/2/summer), start/end, is_current | |
| `spaces` | **Subject หรือ Project** (`type`), code, name, color, icon, semester_id (nullable), archived_at | แทน `universes` เดิม — รวม 2 แนวคิดในตารางเดียวเพื่อไม่ต้องทำ UI ซ้ำ |
| `tasks` | title, kind (`task`/`assignment`), status (`todo`/`doing`/`done`), priority (0–4), due_at, scheduled_start/end, estimate_min, space_id (null = Inbox), triaged_at, content (jsonb, หน้าโน้ตของงาน), checklist (jsonb = subtasks), position_x/y, collapsed, series_id, original_date, archived_at, deleted_at, version | ฟิลด์ deps/position มาจาก TaskNode เดิม |
| `task_links` | source → target, kind (`flow`/`group`) | = `TaskEdge` เดิม |
| `task_series` | rrule, dtstart, timezone, template (jsonb) | P1 recurring |
| `task_exceptions` | series_id, original_date, action (`skip`/`move`/`done`), new_date | รอบเดียวไม่กระทบรอบอื่น |
| `notes` | title, kind (`lecture`/`assignment`/`exam`/`general`), content (jsonb), plain_text (สำหรับค้นหา), space_id, favorite, archived_at, deleted_at | content แยกจาก list query |
| `note_task_links` | note_id ↔ task_id | |
| `tags`, `task_tags`, `note_tags` | | P1 |
| `events` | kind (`class`/`exam`/`personal`), title, space_id, starts_at, ends_at, rrule (คาบเรียนรายสัปดาห์), location, scope (jsonb สำหรับขอบเขตสอบ) | |
| `captures` | raw_text, url, attachment_id, parsed (jsonb), converted_to_type/id | Inbox item ดิบ (ก่อนเป็น task/note) — เก็บต้นฉบับไว้ตรวจย้อนหลัง |
| `attachments` | storage_path หรือ url, kind (`file`/`canva`/`link`), owner (task/note/space) | ต่อยอด `links` เดิม |
| `reminders` | task_id/event_id, remind_at, channel, sent_at | P1 |
| `study_sessions` | task_id, space_id, started_at, ended_at, kind (`focus`/`break`) | P1 |
| `integrations` | provider, encrypted credentials (Supabase Vault), settings | ย้าย Notion secret/Google refresh token มาเก็บที่นี่ |
| `ai_requests` | feature, tokens, created_at (**ไม่เก็บเนื้อหา**) | P2, สำหรับ rate limit/ค่าใช้จ่าย |

**ข้อกำหนดทุกตาราง:** PK `uuid` (หรือ `text` nanoid เพื่อให้สร้าง id ฝั่ง client แบบ offline ได้ — แนะนำ uuid v7 ที่สร้างฝั่ง client), `user_id uuid not null default auth.uid()`, `created_at`, `updated_at` (trigger), `deleted_at` (soft delete สำหรับ tasks/notes/spaces), FK `on delete cascade` ภายใต้ user เดียวกัน

**Indexes หลัก:**
- `tasks (user_id, status, due_at)`, `tasks (user_id, space_id)`, `tasks (user_id) where space_id is null and triaged_at is null` (Inbox)
- `events (user_id, starts_at)`
- **ค้นหาภาษาไทย:** Postgres full-text ไม่ตัดคำไทย → ใช้ `pg_trgm` GIN index บน `tasks.title`, `notes.title`, `notes.plain_text`; ภาษาอังกฤษใช้ `tsvector` เสริม; P2 เพิ่ม `pgvector` สำหรับ semantic search

**Migration ที่ปลอดภัย:** ใช้ Supabase CLI migrations (ไฟล์ใน `supabase/migrations/`), ทุก migration ต้องย้อนกลับได้, ทดสอบบน local Supabase หรือ branch ก่อน, **ไม่รันกับ production โดยไม่ได้รับอนุญาต**

### การย้ายข้อมูลจาก TODO UNIVERSE
มีเส้นทางอยู่แล้ว: Backup JSON (`exportAll`) → normalize (`src/lib/data/normalize.ts`) → mapping: Universe → `spaces(type=project)`, Main node → overview ของ space (เนื้อหาโน้ตย้ายเป็น note), TaskNode → `tasks`, TaskEdge → `task_links`

## 4. Synchronization

| ความต้องการ | วิธี | สถานะใน MVP |
|---|---|---|
| Desktop ↔ Mobile | Supabase Realtime (postgres changes filter `user_id`) → merge เข้า Dexie cache | P0 |
| Optimistic updates | มีแล้ว (store อัปเดตก่อน) + **เพิ่ม rollback** เมื่อ server ปฏิเสธ | P0 |
| Error recovery | Outbox ใน Dexie: mutation (id, table, op, payload, base_version) → retry แบบ exponential backoff | P0 (เฉพาะ capture + แก้ task) |
| Conflict handling | `version` ต่อ record; field-level last-write-wins สำหรับ task; **note content: ถ้า version ไม่ตรง → เก็บทั้งสองเป็น "conflict copy"** ไม่ทับ | P0 (task) / P1 (note) |
| Offline mode เต็มรูปแบบ | อ่านจาก cache + เขียนเข้า outbox ได้ทุกหน้า + PWA service worker | **P1** |

> **ข้อความที่ใช้สื่อสาร:** MVP = "จดได้แม้ออฟไลน์ แล้วซิงก์เมื่อกลับมาออนไลน์" — **ยังไม่อ้างว่าเป็น offline-first** จนกว่า P1 จะผ่านการทดสอบ conflict

## 5. API Requirements

ส่วนใหญ่ client อ่าน/เขียนตรงผ่าน `supabase-js` ภายใต้ RLS (ไม่ต้องเขียน REST เอง) — server route ใช้เฉพาะงานที่ต้องการ secret หรือเรียกบริการภายนอก

| Endpoint | Method | หน้าที่ | Auth | Phase |
|---|---|---|---|---|
| `/auth/callback` | GET | รับ OAuth/magic link ของ Supabase | – | P0 |
| `/api/notion/sources` | POST | (มีแล้ว) ค้น data source | session + rate limit | P0 (เพิ่ม auth) |
| `/api/notion/import` | POST | (มีแล้ว) ดึงแถว | session | P0 (เพิ่ม auth) |
| `/api/integrations/notion` | PUT/DELETE | บันทึก/ลบ secret (เข้ารหัส) | session | P1 |
| `/api/google/connect`, `/api/google/callback` | GET | OAuth code flow + refresh token | session | P1 |
| `/api/google/sync` | POST | sync ฝั่ง server | session | P1 |
| `/api/push/subscribe` | POST | บันทึก Web Push subscription | session | P1 |
| `/api/ai/parse` | POST | ข้อความ → JSON (title, due?, subject?) | session + opt-in + rate limit | P2 |
| `/api/ai/breakdown`, `/api/ai/summarize` | POST | | เหมือนกัน | P2 |
| RPC `search(q, filters)` | Postgres function | ค้น tasks/notes/spaces (trigram) | RLS | P0 |
| RPC `today_view(date)` | Postgres function | รวม overdue/today/carry-over + คะแนน "Do first" | RLS | P0 (หรือคำนวณฝั่ง client จาก cache) |

ทุก endpoint: validate input ด้วย schema (เช่น zod — **ไม่ติดตั้งจนกว่าจะอนุมัติ**; ตัวเลือกคือ validate ด้วยมือ), คืน error เป็น `{ error: string }` ภาษาที่ผู้ใช้อ่านเข้าใจ (รูปแบบเดียวกับ Notion route เดิม)

## 6. Security Considerations

1. **RLS ทุกตาราง** — policy `using (auth.uid() = user_id) with check (auth.uid() = user_id)`; ตรวจ FK ข้าม user ด้วย trigger หรือ policy (กันการผูก task เข้ากับ space ของคนอื่น)
2. **ตรวจสิทธิ์ฝั่ง server** — route handler ทุกตัวสร้าง Supabase server client จาก cookie แล้วเช็ก `getUser()`; ไม่เชื่อ `user_id` จาก body
3. **Secrets** — Notion secret และ Google refresh token เก็บใน Supabase Vault/คอลัมน์เข้ารหัส; **เลิกเก็บใน localStorage** (ปัญหาที่พบในการ audit)
4. **Storage** — bucket private, path `{user_id}/...`, policy อ่าน/เขียนเฉพาะเจ้าของ, signed URL อายุสั้น
5. **Rate limiting** — ต่อผู้ใช้สำหรับ `/api/notion/*`, `/api/ai/*`
6. **CSP & headers** — `Content-Security-Policy` (frame-src เฉพาะ canva.com; connect-src เฉพาะ supabase/google/notion), `Referrer-Policy`, `X-Content-Type-Options`
7. **AI privacy** — opt-in, ส่งข้อมูลขั้นต่ำ, ไม่เก็บ prompt/response, แจ้งชื่อผู้ให้บริการใน Settings
8. **Input sanitization** — BlockNote JSON validate โครงสร้างก่อน render; URL attachments อนุญาตเฉพาะ http/https
9. **Account** — ลบบัญชี = ลบข้อมูลทั้งหมด (cascade) + export ก่อนลบได้ (มี export อยู่แล้ว)
10. **ทดสอบ RLS** — test อัตโนมัติ: user A อ่าน/แก้/ลบ ข้อมูล user B ไม่ได้ในทุกตาราง
