# 10 · QA Report (MVP week 10)

ผลตรวจตาม Acceptance Criteria ใน [08](08-mvp-roadmap-acceptance.md) — รอบที่ 1, 2026-11-30, branch `week-10-qa`

## Security

| เกณฑ์ | ผล | หลักฐาน |
|---|---|---|
| ผู้ใช้ A อ่าน/แก้/ลบ ข้อมูลผู้ใช้ B ไม่ได้ในทุกตาราง (automated) | ✅ ผ่าน (หลังแก้) | `npm run test:rls` — 104 tests, รัน migrations จริงใน PGlite ครบ 10 ตาราง + storage `note-pdfs` + anon |
| Route handler ทุกตัวตรวจ session ฝั่ง server | ✅ ผ่าน | `/api/notion/sources`, `/api/notion/import` เรียก `requireUser()` (Clerk) |
| ไม่มี secret ของ integration ใน localStorage | ✅ ผ่าน (หลังแก้) | Notion secret ย้ายไป sessionStorage; ค่าเก่าใน localStorage ถูกย้ายและลบตอนเปิดแอป |
| AI ปิดเป็นค่าเริ่มต้น | — | ยังไม่มีฟีเจอร์ AI |

**สิ่งที่พบและแก้แล้ว**
- `task_links`: insert ไม่ตรวจว่า `space_id` เป็นของเรา และ update ไม่ตรวจ `source` / `target` / `space_id` ซ้ำ → ชี้ลิงก์ไปที่ task/space ของคนอื่นได้ (เดา id ได้ + ผูกแถวตัวเองกับข้อมูลคนอื่นผ่าน FK). แก้ใน migration `20261202090000_rls_hardening.sql` — **ต้อง apply กับ Supabase project จริง**
- ตารางที่เพิ่มหลัง Phase 0 ยังได้ default grant ของ `anon` (RLS กันไว้อยู่แล้ว) → revoke ใน migration เดียวกัน
- เซิร์ฟเวอร์ที่ไม่มี Clerk จะไม่ใช้ `NOTION_TOKEN` ของเซิร์ฟเวอร์ใน production (กันเป็น open relay)
- `/api/notion/import` ตรวจรูปแบบ `dataSourceId` ก่อนใส่ใน path ของ Notion API

## Responsive

| เกณฑ์ | ผล | หลักฐาน |
|---|---|---|
| ไม่มี horizontal overflow ที่ 360/375/768/1024/1440px | ✅ ผ่าน | วัด `scrollWidth` ทุกหน้า (Today, Inbox, Calendar, Subjects, Notes, Projects, Plan canvas, Search, Login) ทั้ง 5 ขนาด |
| interactive element ≥ 44×44px บนมือถือ | ✅ ผ่าน (หลังแก้) | เดิม 32–36px (ปุ่มเมนู/ค้นหา, checkbox 20px, segmented 32px). เพิ่ม hit area ≥ 44px ด้วย `::after` เฉพาะ `pointer: coarse` — หน้าตาไม่เปลี่ยน; ตรวจแล้วไม่มี element `absolute` ที่ย้ายตำแหน่ง |
| Navigation เปลี่ยนตามขนาดจอ | ✅ | bottom nav บนมือถือ, rail/sidebar บนจอใหญ่ |

ยังไม่ครอบคลุม: หน้า Subject detail และ Note/Notebook editor (ฐานข้อมูลทดสอบไม่มีวิชา/โน้ต), และ iPad/มือถือจริง

## Accessibility

| เกณฑ์ | ผล | หลักฐาน |
|---|---|---|
| ทุก control มีชื่อสำหรับ screen reader | ✅ | ไม่พบปุ่ม/ลิงก์ที่ไม่มีชื่อในทุกหน้าที่ตรวจ; `<html lang>` ตามภาษา, มี `h1` หน้าละ 1 |
| focus ring ชัดเจน | ✅ | `:focus-visible` outline 2px ทั่วแอป; menu item ใช้พื้นหลังแทน |
| คู่สีผ่าน WCAG AA | ✅ (หลังแก้) | light: `--muted` #6a6d75→#62656d (4.45→5.02 บน sunken), `--danger` #d43f3f→#bd3636 (3.94→4.82), ข้อความ `text-ink/45–60` (2.7–4.4:1) → `text-muted` 26 จุด. dark ผ่านอยู่แล้ว |
| `prefers-reduced-motion` | ✅ | มีใน `globals.css` + ตั้งค่า Motion: off |

เหลือ: placeholder บางช่องยังจางกว่า 4.5:1 (ยอมรับได้สำหรับ placeholder), ยังไม่ได้ทดสอบด้วย screen reader จริง

## Performance
- ค้นหา 10,000 รายการ < 300ms — ✅ unit test (`src/lib/search.test.mts`)
- Today โหลดจาก cache < 1 วินาทีบนมือถือระดับกลาง — ⏳ ยังไม่ได้วัดบนเครื่องจริง

## ยังไม่ได้ตรวจในรอบนี้
- Quick Capture: outbox ตอนปิดเน็ต, NL parser กับประโยคจริง
- Task: soft delete + undo ทุก view, bulk actions
- Notes: autosave flush ตอนปิดแท็บ
- Calendar: ลาก/ยืดด้วยนิ้ว
- Student mode off ไม่เหลือคำว่า Semester/Subject
