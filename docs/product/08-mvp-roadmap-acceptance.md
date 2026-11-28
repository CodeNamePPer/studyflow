# 08 · MVP Scope, Roadmap, Acceptance Criteria

## 1. MVP Scope

### Phase 0 — Foundation (ต้องทำก่อน MVP)
| งาน | เหตุผล |
|---|---|
| Commit งาน TODO UNIVERSE ปัจจุบันเข้า git | งานทั้งหมดยังไม่ถูก commit — เสี่ยงหาย |
| Design tokens ใหม่ + ฟอนต์ไทย (IBM Plex Sans Thai) | ฟอนต์เดิมไม่มีตัวไทย |
| App shell: sidebar / bottom nav / Quick Add / command palette (โครง) | IA ใหม่ |
| Supabase project + Auth + schema migration (**ต้องได้รับอนุญาต**) | ทุกฟีเจอร์ P0 ขึ้นกับ auth/sync |
| `SupabaseRepository` ตาม interface เดิม + Dexie cache/outbox | ไม่ต้องรื้อ UI |
| นำเข้าข้อมูล TODO UNIVERSE เดิม | ไม่ให้ข้อมูลผู้ใช้หาย |

### Phase 1 — MVP (P0)
| Feature | ขอบเขตใน MVP | ไม่รวมใน MVP |
|---|---|---|
| Authentication | Google + email magic link | รหัสผ่าน, 2FA |
| User workspace | 1 workspace ต่อผู้ใช้ | หลาย workspace, ทีม |
| Smart Inbox | Quick Add ทุกหน้า, rule-based NL (ไทย/อังกฤษ), triage + bulk | voice, image, AI |
| Tasks | CRUD, priority, due, estimate, checklist (subtasks), dependencies (เดิม), archive, postpone, carry-over, bulk | recurring, reminder, tags |
| Notes | โน้ตเดี่ยวผูก Subject/Project, ชนิด lecture/general, autosave + สถานะ, ลิงก์กับ task | backlinks, tags, favorites, file upload |
| Projects | Space type project + Plan view (tree เดิม) | board view |
| Subjects | Semester, Subject (สี/รหัส/คาบเรียน), Assignment, Exam + countdown, Subject page | exam prep generator, materials upload |
| Today | Overdue, carry-over, Do first (กฎ + เหตุผล), schedule วันนี้, เวลาว่าง, up next 7 วัน | weekly review |
| Calendar | Day, Week (เดิม), Agenda; รวมทุก space; คาบเรียน/สอบ/deadline; filters; Google sync (เดิม) | Month, server-side Google OAuth |
| Search | Command palette + หน้าค้นหา, tasks/notes/spaces, ไทยด้วย trigram | semantic search |
| Responsive | Desktop / tablet / mobile layouts ตาม 06 | PWA install, push |

**ตัดออกจากของเดิม:** ระบบธีมมังงะ 4 ธีม, card shape, canvas background, SFX "Done!" (แทนด้วย Light/Dark + density) — *รอการยืนยัน*

### Phase 2 — Productivity Enhancement (P1)
Recurring tasks (series + exceptions) · Reminders + Web Push · PWA + offline เต็มรูปแบบ · Month view · Server-side Google OAuth · Pomodoro / Focus mode / stats · Notes linking (backlinks, tags, favorites) · File attachments (Storage) · Exam prep planner · Weekly review · Scheduling suggestions

### Phase 3 — Intelligent Workspace (P2/P3)
**P2:** AI NL capture fallback · Voice capture · Note summarization · Task breakdown · Smart prioritization/rescheduling · Semantic search · Study analytics · นำเข้าตารางเรียนจากรูป
**P3:** Integrations เพิ่มเติม · Collaboration / shared projects · Automation / custom workflows

> **เงื่อนไขเริ่ม Phase 3:** MVP ใช้งานจริง ≥ 4 สัปดาห์, ไม่มี bug ข้อมูลหาย/ซิงก์ผิด ค้างอยู่, RLS test ผ่าน 100%

## 2. Development Roadmap (ประมาณการ, 1 dev full-time)

| สัปดาห์ | งาน | ผลลัพธ์ที่ตรวจได้ |
|---|---|---|
| 1 | Phase 0: commit, tokens/ฟอนต์, app shell, Supabase local + schema | Login ได้, เห็น shell ใหม่ |
| 2 | SupabaseRepository + cache/outbox + realtime + import ข้อมูลเดิม | แก้บนเครื่อง A เห็นบนเครื่อง B |
| 3 | Inbox + Quick Add + NL parser (ไทย/อังกฤษ) + unit tests | ผ่าน 50 ประโยคทดสอบ |
| 4 | Tasks: priority, due/estimate, checklist, archive, postpone, carry-over, bulk | |
| 5 | Subjects: semester, subject page, class schedule, assignment, exam | |
| 6 | Notes module + ลิงก์ task↔note | |
| 7 | Calendar: day/agenda, รวม space, events, filters; Today + Do first | |
| 8 | Search (trigram RPC) + command palette; responsive pass | |
| 9 | QA: RLS tests, a11y, performance, bug fix, เตรียม deploy | Acceptance criteria ผ่านครบ |

**ความเสี่ยงหลัก:** (1) sync/conflict ซับซ้อนกว่าที่ประเมิน → จำกัด offline ใน MVP ไว้ที่ capture + แก้ task, (2) NL parser ภาษาไทยมีรูปแบบมาก → เริ่มจากชุดประโยคที่เก็บจากผู้ใช้จริง, (3) ขอบเขตงอกจากความต้องการ customization → ยึด "ฟีเจอร์ต้องแก้ pain point ที่ระบุ"

## 3. Acceptance Criteria

### Quick Capture
- [ ] เปิด Quick Add ได้จากทุกหน้า (`Q`/`Ctrl+Space` บน desktop, ปุ่ม + บนมือถือ)
- [ ] สร้าง task ได้โดยไม่ต้องเปิดหน้า Tasks และไม่ต้องเลือกวิชา
- [ ] item ใหม่ปรากฏใน Inbox ทันที (< 100ms, optimistic)
- [ ] มี loading/error state; เมื่อ network error ข้อมูลอยู่ใน outbox และซิงก์เองเมื่อออนไลน์ — **ไม่สูญหาย** (ทดสอบด้วยการปิดเน็ต)
- [ ] "พรุ่งนี้ 9 โมง ส่งงาน SE" → due = พรุ่งนี้ 09:00, subject = SE (ถ้ามี), ผู้ใช้เห็นและยืนยันก่อนบันทึก; ข้อความที่ไม่มีวันที่ → due ว่าง

### Task Management
- [ ] สร้าง แก้ไข ลบ (soft delete + undo) และ complete ได้ทุก view
- [ ] กรองตาม priority, due date, วิชา, สถานะ; เรียงตาม due/priority
- [ ] งานที่เลยกำหนดแสดงใน Overdue และ carry-over card ตอนเริ่มวันใหม่
- [ ] Bulk: เลือก ≥ 2 งาน → complete/move/reschedule/delete ได้ในครั้งเดียว
- [ ] (P1) เลื่อน/ข้าม recurring 1 รอบ → รอบถัดไปยังตรงตามกฎเดิม (unit tests ครอบคลุม)

### Notes
- [ ] Autosave ภายใน 1 วินาทีหลังหยุดพิมพ์ และ flush ก่อนเปลี่ยนหน้า/ปิดแท็บ
- [ ] เปลี่ยนหน้าระหว่างพิมพ์แล้วกลับมา ข้อมูลครบ
- [ ] ค้นหาโน้ตด้วยคำไทยและอังกฤษได้ (ทั้งชื่อและเนื้อหา)
- [ ] ผูกกับ Subject/Project และ task ได้; แสดงในหน้า Subject

### Student Workspace
- [ ] สร้าง Subject พร้อมคาบเรียน → คาบแสดงใน Calendar ทุกสัปดาห์จนจบภาค
- [ ] Exam แสดง countdown ใน Today และหน้า Subject
- [ ] ปิด Student mode แล้ว UI ไม่เหลือคำว่า Semester/Subject

### Calendar & Today
- [ ] Calendar รวมงาน/คาบ/สอบ/Google ของทุก space; filter ได้
- [ ] ลากย้าย/ยืดเวลาได้ทั้งเมาส์และนิ้ว
- [ ] Today แสดงเหตุผลของ "Do first" ทุกรายการ

### Responsive
- [ ] ใช้งานได้ที่ 360, 375, 768, 1024, 1440px โดยไม่มี horizontal overflow
- [ ] ทุก interactive element ≥ 44×44px บนมือถือ และใช้ด้วย touch ได้
- [ ] Navigation เปลี่ยนตามขนาดจอ (bottom nav / sidebar ไอคอน / sidebar เต็ม)

### Accessibility & Performance
- [ ] คีย์บอร์ดเข้าถึงทุก action หลัก, focus ring ชัดเจน, คู่สีผ่าน WCAG AA
- [ ] `prefers-reduced-motion` ปิด motion ที่ไม่จำเป็น
- [ ] Today โหลด (จาก cache) < 1 วินาทีบนมือถือระดับกลาง; ค้นหา < 300ms ที่ 10,000 รายการ

### Security
- [ ] ผู้ใช้ A อ่าน/แก้/ลบ ข้อมูลผู้ใช้ B ไม่ได้ในทุกตาราง (automated RLS tests)
- [ ] Route handler ทุกตัวตรวจ session ฝั่ง server
- [ ] ไม่มี secret ของ integration อยู่ใน localStorage
- [ ] AI ปิดเป็นค่าเริ่มต้นและไม่เขียนข้อมูลโดยไม่มีการยืนยัน
