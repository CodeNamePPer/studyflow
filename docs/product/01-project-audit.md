# 01 · Project Audit (ตรวจสอบระบบเดิม)

> ตรวจจากโค้ดจริงใน `E:\TODOUNIVERSE` เมื่อ 28 พ.ย. 2026 (ทุกข้อในเอกสารนี้อ้างอิงไฟล์ที่มีอยู่จริง ไม่ได้สมมติ)

## 1. ภาพรวม

| หัวข้อ | สถานะปัจจุบัน |
|---|---|
| ชื่อ/คอนเซปต์ | **TODO UNIVERSE** — Todo app สไตล์มังงะ จัดงานเป็น "Universe" (หัวข้อ) ที่มี Main node และ Task แตกกิ่งเป็น tree |
| ขนาดโค้ด | ~5,900 บรรทัด TypeScript/TSX ใน `src/` · ไม่มี test |
| Git | มีแค่ commit แรกจาก create-next-app — **งานทั้งหมดยังไม่ถูก commit** |
| Frontend | Next.js 16.4.6 (App Router, `cacheComponents` + `partialPrefetching`), React 19.3, Tailwind CSS 4 |
| Backend | ไม่มีฐานข้อมูลฝั่ง server · มีเพียง Route Handler 2 ตัวสำหรับ Notion (`src/app/api/notion/*`) |
| Database | IndexedDB ผ่าน Dexie (`src/lib/data/dexie-repository.ts`, schema v2 พร้อม migration จาก v1) · Supabase มีแค่ร่าง `supabase/schema.sql` ยังไม่ได้ apply |
| Authentication | **ไม่มี** — ข้อมูลผูกกับ browser เครื่องเดียว |
| State management | Zustand: `useUniverseStore` (ข้อมูลหลัก, optimistic update), `useSettings` (persist ใน localStorage), `useUI`, `useToast` |
| Libraries หลัก | `@xyflow/react` 13 (tree canvas), `@blocknote/*` 0.57 (block editor; ดึง `@mantine/*` มาด้วย), `dexie` 4, `motion` 14, `lucide-react`, `nanoid` |

### โครงสร้าง route / หน้า

```
/                     Gallery: รายการ Universe (การ์ด), ปุ่ม New / Import / Settings
/u/[id]               Workspace ของ Universe: แท็บ Tree | List | Calendar + Task panel
/api/notion/sources   POST: ค้น Notion data sources (ต้องมี secret)
/api/notion/import    POST: ดึงแถวจาก Notion data source
```

### Data model ปัจจุบัน (`src/lib/types.ts`)

- `Universe` — id, name, description, icon (ชื่อ Lucide), color
- `TaskNode` — kind (`main`|`task`), title, icon, color, shape, status (`todo`|`doing`|`done`), date, startTime, endTime, content (BlockNote JSON), links (Canva/URL), position (x,y บน canvas), collapsed, gcalEventId, source (notion/gcal)
- `TaskEdge` — source → target, kind (`flow` = ต้องทำก่อน, `group` = จัดกลุ่มจากการ import)

## 2. ตารางสรุป Feature (ตามที่ brief กำหนด + ส่วนที่เกี่ยวข้อง)

| Feature | Current Status | UX Quality | Improvement |
|---|---|---|---|
| **Notes** | **บางส่วน** — มีแค่ "หน้าโน้ต" ของแต่ละ task (BlockNote, autosave 500ms) ไม่มีโน้ตเดี่ยว | Editor ดี (slash menu, checklist) แต่โน้ตถูกซ่อนอยู่ใน task ทำให้จดเลคเชอร์ไม่ได้ | แยก `Note` เป็น entity ของตัวเอง ผูกกับ Subject/Project, tags, backlinks, ค้นหาได้ |
| **Tasks** | **มี** — CRUD, 3 สถานะ, วัน+เวลาเริ่ม/จบ, dependency (lock จนกว่างานก่อนหน้าเสร็จ), สี/รูปทรง/ไอคอน, แนบลิงก์ | Quick-add ใน List ดี, ติ๊กเสร็จได้จากทุก view | ขาด priority, recurring, subtasks, reminder, tags, archive, bulk actions, estimate, postpone/carry-over |
| **Calendar** | **มี** — Week view (3 วันบนมือถือ), คลิกช่องเพื่อสร้าง, ลากย้าย/ยืดเวลา, แรเงานอกเวลางาน, Google Calendar two-way sync | ใช้งานได้จริงแต่**ดูได้ทีละ Universe** เท่านั้น | รวมทุก Subject/Project, เพิ่ม Day/Month/Agenda, ตารางเรียนแบบวนซ้ำ, วันสอบ, filter |
| **Projects** | **มี (ในชื่อ Universe)** — tree canvas + progress | Tree สวยและแปลก แต่ต้องจัดเองเยอะ ไม่เหมาะเป็นหน้าแรก | คง Tree ไว้เป็น "Plan view" ของ Project; ทำ Project/Subject เป็น container มาตรฐาน |
| **Subjects / Semester** | **ไม่มี** | — | โมดูลใหม่ (Module 4) — จุดต่างหลักของผลิตภัณฑ์ |
| **Smart Inbox / Quick Capture** | **ไม่มี** (มีแค่ quick-add ในหน้า List ของ Universe ที่เปิดอยู่) | ต้องเลือก Universe ก่อนจด → ขัดกับ "Capture first" | Global Quick Add + Inbox ที่ไม่ต้องเลือกหมวด |
| **Search** | **บางส่วน** — ค้นชื่อ task ภายใน Universe ที่เปิดอยู่ | ไม่มี global search, ค้นเนื้อหาโน้ตไม่ได้ | Global search + Command palette (Ctrl/⌘+K) |
| **Today / Dashboard** | **บางส่วน** — Gallery แสดงจำนวน "today/overdue" ต่อ Universe | ไม่มีหน้าเดียวที่ตอบว่า "วันนี้ทำอะไร" | หน้า Today ข้ามทุก Subject/Project |
| **Reminders / Notifications** | **ไม่มี** | — | Web Push (PWA) + reminder ต่อ task |
| **Focus / Pomodoro** | **ไม่มี** | — | Phase 2 |
| **AI** | **ไม่มี** | — | Phase 3 (มี rule-based NL parser ภาษาไทยก่อนใน MVP) |
| **User Settings** | **มี** — 4 themes, accent สีอิสระ, card shape, canvas bg, animation level, lock flow, เวลางาน, ระยะ task, วันเริ่มสัปดาห์, 12/24 ชม. | ครบมาก แต่หลายอย่างเป็น "ของตกแต่ง" มากกว่าช่วยงาน | ลดเหลือ Light/Dark + accent + density; ย้าย customization ไปที่สี Subject |
| **File Attachments** | **บางส่วน** — แนบได้แค่ลิงก์ (Canva แสดง preview embed, URL ทั่วไป) | ดีสำหรับ Canva | อัปโหลดไฟล์จริงผ่าน Supabase Storage (PDF, รูปสไลด์) |
| **Integrations** | **มี** — Google Calendar (two-way, ผ่าน GIS token ในเบราว์เซอร์), Notion import (token → route handler), Canva link preview | ตั้งค่าง่ายพอใช้ แต่ token Google หมดทุก ~1 ชม. | ย้าย OAuth ไปฝั่ง server (refresh token) เมื่อมี auth |
| **Mobile** | **มี (responsive)** — bottom bar, task panel เป็น bottom sheet, calendar 3 วัน | ดีสำหรับเว็บ แต่ tree canvas ใช้นิ้วยาก, ไม่มี PWA/offline install | Mobile-first IA: bottom nav + FAB capture, PWA |
| **Authentication / Sync** | **ไม่มี** | ใช้ข้ามเครื่องไม่ได้ (ปัญหาข้อ 8 ของ brief) | Supabase Auth + sync (P0) |
| **Backup** | **มี** — export/import JSON (Settings → Data) | ใช้ได้ | ใช้เป็นเส้นทางย้ายข้อมูลเข้า Supabase |

## 3. รายละเอียดด้านเทคนิค

### Architecture
- เป็น SPA ฝั่ง client ที่รันใน Next.js: ทุกหน้าหลักเป็น Client Component (`Gallery`, `UniverseScreen` ครอบด้วย `Suspense` เพราะ `useParams` + cacheComponents)
- **จุดแข็ง:** มี `Repository` interface (`src/lib/data/repository.ts`) แยก storage ออกจาก UI แล้ว → ย้ายไป Supabase ได้โดยไม่รื้อ UI
- Business logic แยกเป็น pure function: `src/lib/task-logic.ts` (blocked set, cycle check, collapse), `src/lib/time.ts` (วัน/เวลา), `src/lib/icons.tsx` (icon + emoji migration)
- Integrations แยกโฟลเดอร์ `src/lib/integrations/` (google, gcal-sync, notion-client, notion-server)

### Responsive / Mobile
- Breakpoints: `<640` มือถือ (bottom sheet), `<1024` แท็บเล็ต (bottom bar), `≥1024` desktop (toolbar บน, minimap)
- ใช้ `dvh`, safe-area inset, `interactiveWidget: resizes-content`
- ตรวจด้วย browser จริงที่ 375 / 768 / desktop แล้ว ไม่มี horizontal overflow

### Performance
- โหลด**ข้อมูลทั้งหมด**เข้า memory ตอนเปิดแอป (`init()` ใน store) — ใช้ได้ดีหลักร้อย–พัน task แต่จะช้าลงเมื่อข้อมูลโตและเมื่อมีหลายเครื่อง
- เนื้อหาโน้ต (BlockNote JSON) เก็บอยู่ใน record ของ task → ทุกครั้งที่ list task ก็ลากเนื้อหาโน้ตมาด้วย
- BlockNote โหลดแบบ dynamic (`ssr:false`) ดีแล้ว; React Flow node เป็น `memo`
- ไม่มี virtualization ใน List view

### Error handling
- เขียนข้อมูลแบบ optimistic แล้วแจ้ง toast เมื่อ IndexedDB ล้มเหลว — **แต่ไม่ rollback state**
- ไม่มี React Error Boundary; ถ้า BlockNote เจอ JSON เสียจะพังทั้ง panel
- Integration errors แปลงเป็นข้อความที่อ่านเข้าใจ (เช่น Notion 401/404/429) ✓

### Security (ประเด็นที่ต้องแก้ก่อน deploy จริง)
1. **Notion secret เก็บใน localStorage** แล้วส่งผ่าน header → เสี่ยงหากมี XSS; ควรย้ายไปเก็บฝั่ง server (เข้ารหัส) หลังมี auth
2. Route `/api/notion/*` **ไม่มีการยืนยันตัวตนและไม่มี rate limit** — ถ้า deploy สาธารณะจะกลายเป็น proxy ไปยัง Notion
3. Google access token อยู่ใน `sessionStorage` (อายุ ~1 ชม.) — ยอมรับได้สำหรับ local แต่ควรเปลี่ยนเป็น server-side OAuth
4. ไม่มี Content-Security-Policy; Canva iframe สร้างจาก regex เฉพาะ `canva.com/design/...` ✓; ลิงก์ภายนอกใช้ `rel="noreferrer"` ✓
5. ยังไม่มี RLS เพราะยังไม่มีฐานข้อมูล server (ร่าง RLS มีใน `supabase/schema.sql`)

### Accessibility
- มี `:focus-visible`, role/aria บน control ที่ทำเอง (radio, checkbox, tablist), รองรับ `prefers-reduced-motion` และ Animation Off ✓
- Tree canvas ใช้คีย์บอร์ดได้จำกัด; contrast ของ theme ยังไม่ได้ตรวจตามเกณฑ์ WCAG

### Design ปัจจุบัน
- สไตล์มังงะ: เส้นหมึกหนา, screentone, SFX "Done!" — มีเอกลักษณ์ชัด **แต่ขัดกับทิศทาง "Modern Premium Minimalist" ใน brief**
- **ฟอนต์ไม่รองรับภาษาไทย**: Bangers และ M PLUS Rounded 1c ไม่มี glyph ไทย → ข้อความไทย fallback เป็นฟอนต์ระบบ (ตัวอักษรไม่สม่ำเสมอ) — ต้องแก้ในระบบใหม่

## 4. สิ่งที่มีแล้วและควร "นำกลับมาใช้" (ห้ามสร้างซ้ำ)

| ของเดิม | ไฟล์ | นำไปใช้ใน StudyFlow |
|---|---|---|
| Repository pattern + Dexie | `src/lib/data/*` | เป็น local cache/outbox เมื่อต่อ Supabase |
| Migration/normalize ข้อมูลเก่า | `src/lib/data/normalize.ts` | ใช้แปลงข้อมูล Universe → Project/Subject |
| Dependency logic | `src/lib/task-logic.ts` | Task Dependencies (Module 3) |
| Week calendar + drag/resize | `src/components/views/CalendarView.tsx` | ฐานของ Module 5 |
| List view แบ่ง Overdue/Today/Upcoming | `src/components/views/ListView.tsx` | ฐานของหน้า Today/Tasks |
| BlockNote editor + autosave | `src/components/panel/NoteEditor.tsx` | Notes module |
| Google Calendar sync | `src/lib/integrations/google.ts`, `gcal-sync.ts` | คงไว้ (ปรับ OAuth ภายหลัง) |
| Notion import + mapping UI | `src/components/integrations/NotionSection.tsx` | คงไว้ ใช้ import เข้า Subject/Project |
| Canva/link attachments | `src/lib/links.ts`, `Attachments.tsx` | คงไว้ + เพิ่ม file upload |
| Theme ผ่าน CSS variables | `src/lib/themes.ts`, `ThemeApplier.tsx` | ใช้กลไกเดิมกับ token ชุดใหม่ (Light/Dark) |
| Lucide icon set + resolver | `src/lib/icons.tsx` | คงไว้ |
