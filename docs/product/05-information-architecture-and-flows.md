# 05 · Information Architecture, Sitemap, User Flows

## 1. Information Architecture

### Navigation หลัก (ลดจาก 10 เมนูใน brief → เห็นตลอด 5–6 รายการ)

| Desktop sidebar (≥1024px) | Mobile bottom nav (<640px) | เหตุผล |
|---|---|---|
| **Today** | **Today** | หน้าเริ่มต้นเสมอ — ตอบ "ทำอะไรตอนนี้" |
| **Inbox** (badge เมื่อมีของ) | **Inbox** | capture แล้วจัดทีหลัง |
| **Calendar** | ปุ่ม **+** ตรงกลาง (Quick Add) | ใช้บ่อยที่สุดบนมือถือ |
| **Tasks** | **Calendar** (Agenda เป็นค่าเริ่มต้น) | |
| **Notes** | **More** → Tasks, Notes, Subjects, Focus, Settings | มือถือเน้นจด/ทำ ไม่ใช่จัดระบบ |
| ── **Subjects** (รายวิชาภาคปัจจุบัน, จุดสีวิชา) | | วิชาคือ "โฟลเดอร์" หลักของนักศึกษา |
| ── **Projects** | | |
| Focus (P1), Settings — ล่างสุด | | ใช้ไม่บ่อย |

- **Search / Command palette:** `Ctrl/⌘+K` ทุกหน้า (desktop), ไอคอนค้นหาบน header (มือถือ) — ไม่ต้องเป็นเมนู
- **Quick Add:** `Q` (desktop) / ปุ่ม + (มือถือ) จากทุกหน้า
- **Contextual actions:** เมนู `⋯` และคลิกขวาบนรายการ (มีแล้วใน tree: `ContextMenu.tsx`), swipe บนมือถือ (ขวา = เสร็จ, ซ้าย = เลื่อน)
- **Tablet (640–1023px):** sidebar แบบย่อ (ไอคอน) + panel รายละเอียดแบบ overlay

### ตำแหน่งของฟีเจอร์เดิม
- Universe Gallery (`/`) → แทนด้วย **Today**; รายการ Universe ย้ายไปเป็น **Projects/Subjects**
- Workspace `/u/[id]` (Tree | List | Calendar) → กลายเป็นหน้า Space ที่มีแท็บ Overview | Tasks | Notes | **Plan** (tree เดิม) | Materials
- Task panel (`NodePanel.tsx`) → คงรูปแบบ "panel ขวา / bottom sheet" ใช้ร่วมทั้งแอป
- Settings dialog → หน้า Settings เต็ม (Account, Appearance, Study, Calendar, Integrations, Data, AI)

## 2. Sitemap

```
StudyFlow
├── /onboarding               (ครั้งแรก: Student mode? → ภาคเรียน → เพิ่มวิชา (ข้ามได้))
├── /today                    Overdue · Carry-over · Do first · Schedule วันนี้ · Up next 7 วัน
├── /inbox                    Captures ที่ยังไม่จัด · Bulk triage
├── /calendar                 Day | Week | Month(P1) | Agenda · Filters
├── /tasks                    ทุกงาน: List / Board(P1) · Filter (วิชา, priority, due, สถานะ)
├── /notes                    ทั้งหมด · Lecture · ล่าสุด · Favorites(P1)
│   └── /notes/[id]           Editor เต็มหน้า
├── /subjects                 ภาคปัจจุบัน (การ์ดวิชา) · ภาคก่อน ๆ
│   └── /subjects/[id]        Overview · Tasks · Notes · Exams · Plan · Materials · Class schedule
├── /projects
│   └── /projects/[id]        Overview · Tasks · Notes · Plan
├── /focus (P1)               Timer · Session history · Stats
├── /search                   (หน้าเต็มบนมือถือ; desktop ใช้ command palette)
├── /settings                 Account · Appearance · Study (semester, เวลางาน) · Calendar · Integrations · Data · AI
└── /login, /auth/callback    Supabase Auth
```

## 3. Key User Flows

รูปแบบ: **Action → System response** · Components · Validation · Error · Success

### F1. เปิดแอปครั้งแรก
- **Flow:** Sign in (Google/อีเมล magic link) → "คุณเป็นนักศึกษาไหม?" → เลือกภาคเรียน (ค่าเริ่มต้นคำนวณจากวันที่: ภาค 2/2569) → เพิ่มวิชา (ชื่อ/รหัส/สี, เพิ่มทีละบรรทัด, **ข้ามได้**) → เข้าหน้า Today ที่มี empty state ชวน "จดงานแรก"
- **Components:** Auth page, Stepper 3 ขั้น, Subject quick-add rows, Empty state
- **Validation:** ชื่อวิชาไม่ว่าง, ไม่ซ้ำในภาคเดียวกัน
- **Error:** login ล้มเหลว → ข้อความบอกสาเหตุ + ลองใหม่; offline → แจ้งว่าต้องออนไลน์ครั้งแรก
- **Success:** ภายใน 60 วินาทีถึงหน้า Today; ถ้ามีข้อมูล TODO UNIVERSE เดิมในเครื่อง → เสนอ "นำเข้าข้อมูลเดิม" (ใช้ backup/normalize เดิม)

### F2. สร้าง Subject ใหม่
- **Flow:** Subjects → "+ วิชา" → กรอกชื่อ (บังคับ), รหัส, สี (เลือกจาก palette 10 สี), คาบเรียน (เพิ่มได้หลายคาบ) → บันทึก → ไปหน้า Subject
- **Components:** Drawer form, Color swatches, Repeating row (วัน/เวลา/ห้อง)
- **Validation:** เวลาจบ > เวลาเริ่ม; เตือน (ไม่บล็อก) ถ้าคาบชนกับวิชาอื่น
- **Error:** บันทึกไม่สำเร็จ → form ยังเปิดอยู่พร้อมข้อมูลเดิม + ปุ่มลองใหม่
- **Success:** toast "เพิ่มวิชาแล้ว"; คาบเรียนปรากฏใน Calendar ทันที

### F3. จด Lecture Notes
- **Flow:** หน้า Subject → "จดเลคเชอร์" (หรือคลิกคาบเรียนใน Calendar → "เปิดโน้ตคาบนี้") → note ใหม่ชื่อ "Lecture · 28 พ.ย." ผูกวิชาอัตโนมัติ → พิมพ์ (autosave)
- **Components:** Note editor (BlockNote เดิม), save indicator, side panel "งานของวิชานี้"
- **Validation:** ไม่มี (ชื่อมีค่าเริ่มต้น)
- **Error:** offline/บันทึกไม่ได้ → indicator "ยังไม่บันทึก · จะลองใหม่" + เก็บใน local queue
- **Success:** indicator "บันทึกแล้ว"; โน้ตขึ้นในแท็บ Notes ของวิชาและค้นหาได้

### F4. สร้าง Assignment
- **Flow:** Quick Add "ส่ง Lab 3 #SE ศุกร์ 23:59 !2" หรือหน้า Subject → "+ งาน" เลือกชนิด Assignment → กรอกกำหนดส่ง, ประมาณเวลา, checklist การส่ง (ติ๊กเลือกรายการสำเร็จรูป)
- **Components:** Task form (field เพิ่มเมื่อ kind=assignment), checklist template
- **Validation:** กำหนดส่งต้องเป็นอนาคต (ถ้าเป็นอดีต → ถามยืนยัน)
- **Error:** วิชาที่พิมพ์ไม่พบ → chip "#SE ?" ให้เลือกวิชาหรือสร้างใหม่
- **Success:** งานขึ้นใน Today (ถ้าใกล้กำหนด) + Calendar marker + sync Google (ถ้าเปิด)

### F5. Quick Capture
- **Flow:** กด + / `Q` → พิมพ์ → Enter
- **Components:** Quick Add sheet (มือถือ: ครึ่งจอ คีย์บอร์ดขึ้นทันที), parsed chips
- **Validation:** ข้อความไม่ว่าง
- **Error:** network error → บันทึกลง local outbox, ขึ้นไอคอน "รอซิงก์" (ข้อมูลไม่หาย)
- **Success:** sheet ปิด + toast "เพิ่มใน Inbox" พร้อมปุ่ม "จัดเลย"; ใช้เวลารวม < 3 วินาที

### F6. สร้าง Task ด้วยภาษาธรรมชาติ
- **Flow:** พิมพ์ "พรุ่งนี้ 9 โมง ส่งงาน Software Engineering" → ระบบแสดง chips: `[ไอคอนปฏิทิน] 29 พ.ย. 09:00` และ `[จุดสีวิชา] Software Engineering` → ผู้ใช้กด Enter ยืนยัน (หรือคลิก × ที่ chip ที่ผิด)
- **Components:** Quick Add + chips (Lucide icon, ไม่ใช้อีโมจิ)
- **Validation:** ถ้าไม่พบวันที่ → **ไม่เดาวัน** (AI safety)
- **Error:** แยกได้ไม่ครบ → เก็บเป็นข้อความล้วน ผู้ใช้แก้ทีหลัง
- **Success:** Task มี title "ส่งงาน Software Engineering", due 29 พ.ย. 09:00, Subject = SE

### F7. จัดตารางเรียน
- **Flow:** Settings → Study หรือหน้า Subject → Class schedule → เพิ่มคาบ (วัน/เวลา/ห้อง/สัปดาห์ที่เรียน) — P2: นำเข้าจากรูปตารางเรียนด้วย AI (ผู้ใช้ตรวจก่อนบันทึก)
- **Components:** Weekly grid editor, list ของคาบ
- **Validation:** อยู่ในช่วงวันของภาคเรียน; เตือนคาบชน
- **Error/Success:** เหมือน F2; Calendar แสดงคาบวนทุกสัปดาห์ถึงวันจบภาค

### F8. วางแผนสอบ
- **Flow:** หน้า Subject → "+ สอบ" (วัน/เวลา/ห้อง/ขอบเขต) → "สร้างแผนทบทวน?" → ใส่หัวข้อ/บท (บรรทัดละ 1) → ระบบเสนอกระจาย task ทบทวนถึงวันก่อนสอบตามเวลาว่าง → ผู้ใช้ปรับ/ยืนยัน
- **Components:** Exam form, Revision planner preview (list แบบลากได้), countdown badge
- **Validation:** วันสอบต้องอยู่ในอนาคต; เตือนถ้าเวลาว่างไม่พอ
- **Error:** เวลาว่างไม่พอ → แสดงชั่วโมงที่ขาด + ตัวเลือก (เริ่มเร็วขึ้น / ลดหัวข้อ)
- **Success:** Today แสดง "สอบ Stat อีก 5 วัน · ทบทวนแล้ว 2/6 บท"

### F9. ทำงานไม่ทัน deadline
- **Flow:** เลย due → งานย้ายไปหมวด Overdue (สีเตือน) → ตอนเปิดแอปวันใหม่: การ์ด "ค้าง 3 งาน" → [ทำวันนี้ทั้งหมด] [เลือกวันใหม่] [ทำเครื่องหมายว่าเสร็จ/ยกเลิก]
- **Components:** Carry-over card, bulk reschedule sheet
- **Validation:** เลื่อนงาน recurring = exception รอบเดียว (ไม่แตะรอบถัดไป)
- **Error:** —
- **Success:** ไม่มีงานค้างที่ถูกลืม; ประวัติการเลื่อนเก็บไว้ (ใช้ใน weekly review)

### F10. ค้นหาโน้ตเก่า
- **Flow:** `Ctrl+K` → พิมพ์คำ (ไทย/อังกฤษ) → ผลลัพธ์จัดกลุ่ม Tasks / Notes / Subjects พร้อมข้อความที่ตรง (highlight) → Enter เปิด
- **Components:** Command palette, result groups, filter chips (วิชา, ชนิด)
- **Validation:** ค้นตั้งแต่ 2 ตัวอักษร (ภาษาไทยไม่มีการเว้นวรรค → ใช้ trigram ไม่ใช่ word index)
- **Error:** ไม่พบ → แนะนำล้าง filter / สร้างโน้ตชื่อนี้
- **Success:** ผลลัพธ์ภายใน 300ms สำหรับข้อมูล ~10,000 รายการ

### F11. เริ่ม Focus Session (P1)
- **Flow:** จาก task → "Focus" → เต็มจอ: ชื่องาน, checklist, timer 25:00 → จบรอบ → "พัก 5 นาที" → บันทึก session ผูก task/วิชา
- **Error:** ปิดแท็บกลางคัน → session บันทึกเวลาที่ทำไปแล้ว
- **Success:** เวลาสะสมแสดงใน task และสถิติวิชา

### F12. สลับจาก Desktop ไป Mobile
- **Flow:** แก้งานบน desktop → เปิดมือถือ (login บัญชีเดียวกัน) → ข้อมูลล่าสุดแสดงภายในไม่กี่วินาที (realtime) → จดบนมือถือตอน offline → กลับมาออนไลน์ → sync
- **Components:** Sync status (ข้างชื่อผู้ใช้), conflict toast
- **Error:** แก้ฟิลด์เดียวกันสองเครื่อง → ใช้ค่าล่าสุด (last-write-wins ต่อ field) + toast "อัปเดตจากอุปกรณ์อื่น"; โน้ตชนกัน → เก็บสำเนา "(conflict)" ไม่ทิ้งข้อมูล
- **Success:** ไม่มีข้อมูลหายในทุกกรณี
