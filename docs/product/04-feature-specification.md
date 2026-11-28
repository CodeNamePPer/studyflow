# 04 · Feature Specification (8 Modules)

สัญลักษณ์: **[มีแล้ว]** = มีในโค้ดปัจจุบัน (ระบุไฟล์) · **[ปรับ]** = มีแล้วแต่ต้องแก้ · **[ใหม่]** = ต้องสร้าง
Priority: P0 = MVP · P1 = Phase 2 · P2 = Phase 3 (AI) · P3 = หลังจากนั้น

แนวคิดข้อมูลหลัก (ใช้ทุกโมดูล): ผู้ใช้มีแค่ 4 อย่างที่ต้องเข้าใจ — **Space** (วิชา หรือ โปรเจกต์), **Task**, **Note**, **Event** (คาบเรียน/สอบ/นัด)
`Universe` เดิม = `Space` ชนิด `project` (หรือ `subject`)

---

## MODULE 1 — Smart Inbox
**ปัญหาที่แก้:** #5 จัดระบบก่อนจด, #8 จดบนมือถือแล้วไม่กลับมาจัด

| Feature | สถานะ | P | รายละเอียด |
|---|---|---|---|
| Global Quick Add | [ใหม่] | P0 | ปุ่ม `+` ลอย (มือถือ) / `Q` หรือ `Ctrl+Space` (desktop) เปิดได้จากทุกหน้า; ช่องเดียวพิมพ์แล้ว Enter |
| Quick Task / Note / Idea | [ใหม่] | P0 | ค่าเริ่มต้นเป็น Task; สลับเป็น Note ด้วย `Tab` หรือขึ้นต้น `>` ไม่ต้องเลือกวิชา |
| Natural-language date (rule-based) | [ใหม่] | P0 | แยก "พรุ่งนี้ 9 โมง", "ศุกร์หน้า", "tomorrow 3pm", "#SE" (วิชา), "!1" (priority) แบบ offline ไม่ใช้ AI; แสดง chip ที่ตรวจเจอให้ยืนยัน/ลบได้ก่อนบันทึก |
| URL capture | [ปรับ] | P0 | วาง URL → เป็น item พร้อม link (ใช้ `parseLink` เดิม `src/lib/links.ts`; Canva มี preview) |
| Image capture | [ใหม่] | P1 | ถ่าย/เลือกรูป → Supabase Storage |
| Voice capture | [ใหม่] | P2 | Speech-to-text (Web Speech API ก่อน, AI ทีหลัง) |
| Inbox list | [ใหม่] | P0 | item ที่ยังไม่มี Space และยังไม่ถูกจัด; เรียงใหม่สุดก่อน |
| Convert / Triage | [ใหม่] | P0 | ปุ่มต่อ item: ใส่วิชา, ตั้งวัน, แปลง Task↔Note; คีย์ลัด `1–9` เลือกวิชา |
| Bulk organization | [ใหม่] | P0 | เลือกหลายรายการ → ย้ายวิชา / ตั้งวัน / ลบ |

**UX rules:** บันทึกทันทีที่กด Enter (optimistic) · ห้ามมีช่องบังคับนอกจากข้อความ · Inbox count แสดงใน nav เมื่อ > 0 เท่านั้น
**Trade-off:** แยก NL ด้วยกฎ = เร็ว ฟรี ไม่ส่งข้อมูลออก แต่ครอบคลุมรูปประโยคน้อยกว่า AI → ใช้กฎใน MVP, AI เป็นตัวเสริมเมื่อกฎไม่เข้าใจ (P2)

---

## MODULE 2 — Notes & Knowledge
**ปัญหาที่แก้:** #3 โน้ตกระจาย, #7 สลับแอป

| Feature | สถานะ | P | รายละเอียด |
|---|---|---|---|
| Rich text editor (headings, lists, checklists, code, tables, images) | [มีแล้ว] BlockNote `src/components/panel/NoteEditor.tsx` | P0 | ใช้ต่อ — BlockNote รองรับ block เหล่านี้อยู่แล้ว |
| Markdown shortcuts | [มีแล้ว] ใน BlockNote | P0 | `#`, `-`, `[]` ฯลฯ |
| Autosave | [มีแล้ว] debounce 500ms + flush ตอนปิด | P0 | เพิ่มสถานะ "บันทึกแล้ว/กำลังบันทึก/ออฟไลน์" |
| Note เป็น entity แยก | [ใหม่] | P0 | ปัจจุบันโน้ตอยู่ใน task เท่านั้น → สร้าง `notes` ผูก Space ได้ |
| Note types: Lecture / Assignment / Exam prep / General | [ใหม่] | P0 | เป็น field `kind` + template เล็ก ๆ (หัวข้อวันที่, คาบที่) ไม่ใช่ database |
| Link Note ↔ Task | [ปรับ] | P0 | Task ยังมีหน้าโน้ตของตัวเอง (เดิม) + แนบ Note อื่นได้ |
| Tags | [ใหม่] | P1 | ใช้ร่วมกับ task |
| Folders | — | ไม่ทำ | ใช้ Space + tags แทน (ลดการตัดสินใจ) |
| Backlinks / mention `@` | [ใหม่] | P1 | BlockNote รองรับ custom inline content |
| Related notes | [ใหม่] | P2 | จาก AI/semantic search |
| Full-text search | [ใหม่] | P0 | ดู Module Search ใน 05 |
| Favorites / Archive | [ใหม่] | P1 / P0 | archive = soft delete ที่กู้ได้ |
| File attachments | [ปรับ] มีแค่ลิงก์ `Attachments.tsx` | P1 | อัปโหลด PDF/รูปสไลด์ |

**Trade-off:** ไม่ทำ folder ทำให้ผู้ใช้สาย Notion/Obsidian บางส่วนไม่คุ้น แต่ลด "งานจัดระบบ" ซึ่งเป็น pain #5 โดยตรง

---

## MODULE 3 — Smart Task Management
**ปัญหาที่แก้:** #1, #4, #6

| Feature | สถานะ | P | รายละเอียด |
|---|---|---|---|
| Create / Edit / Delete / Complete | [มีแล้ว] `useUniverseStore`, `NodePanel.tsx`, `CheckButton` | P0 | คงไว้ |
| Status | [ปรับ] มี todo/doing/done | P0 | เพิ่ม `archived` (และ "inbox" = ไม่มี space + ยังไม่ triage) |
| Priority (Urgent/High/Medium/Low) | [ใหม่] | P0 | ค่าเริ่มต้น "ไม่ระบุ" เพื่อไม่บังคับ |
| Due date / Start date | [ปรับ] มี date+start/end time | P0 | แยก `due_at` (กำหนดส่ง) ออกจาก "เวลาที่วางแผนทำ" (scheduled block) — สองอย่างนี้ปัจจุบันปนกันใน field เดียว |
| Estimated duration | [ใหม่] | P0 | ใช้ใน Today/Planning; ค่าเริ่มต้นจาก Settings (มี `defaultDuration` แล้ว) |
| Reminder | [ใหม่] | P1 | Web Push ผ่าน PWA |
| Recurring tasks | [ใหม่] | P1 | ดูการออกแบบด้านล่าง |
| Subtasks | [ใหม่] | P0 | checklist ภายใน task (ไม่ใช่ task เต็มตัว) — ถ้าต้องการลำดับ/วันที่ ให้ใช้ dependency |
| Dependencies | [มีแล้ว] `src/lib/task-logic.ts` (blocked, cycle check) | P0 | คงไว้ แสดงใน Plan view และ "Waiting on…" ใน List |
| Tags | [ใหม่] | P1 | |
| Filter / Sort | [ปรับ] มี filter สถานะ + ค้นชื่อ | P0 | เพิ่ม filter วิชา, priority, due range; sort ตาม due/priority |
| Archive | [ใหม่] | P0 | |
| Postpone / Reschedule | [ปรับ] ลากใน calendar ได้แล้ว | P0 | เมนูด่วน: "พรุ่งนี้ / สัปดาห์หน้า / เลือกวัน" |
| Carry over unfinished | [ใหม่] | P0 | วันใหม่: การ์ด "งานเมื่อวานที่ค้าง N รายการ" → ทำวันนี้ทั้งหมด / เลือกเลื่อน / ปล่อยไว้ |
| Bulk actions | [ใหม่] | P0 | เลือกหลายงาน: complete, move, reschedule, delete |

### การออกแบบ Recurring (ข้อกำหนดสำคัญจาก brief)
- เก็บ **series** (กฎ RRULE + วันเริ่ม + timezone) แยกจาก **occurrence**
- occurrence ถูกสร้าง (materialize) เฉพาะช่วงที่แสดง/ใกล้ถึง
- การ **ข้าม/เลื่อน/ทำเสร็จ** รอบใด ๆ = บันทึก **exception** ของวันนั้น (`original_date` → `new_date` หรือ `skipped`) **ไม่แก้กฎของ series** → รอบถัดไปคำนวณจากกฎเดิมเสมอ
- แก้ไข "รอบนี้ / รอบนี้และถัดไป / ทั้งหมด" แบบ Google Calendar
- ทดสอบด้วย unit test ที่ครอบคลุม: เลื่อนข้ามรอบถัดไป, ข้ามรอบสุดท้ายของเดือน, เปลี่ยน timezone/DST

---

## MODULE 4 — Student Workspace *(จุดต่างหลัก)*
**ปัญหาที่แก้:** #1, #2, #3, #5

| Feature | สถานะ | P | รายละเอียด |
|---|---|---|---|
| Semester | [ใหม่] | P0 | ปีการศึกษา + ภาค (1/2/ฤดูร้อน), วันเริ่ม/จบ; มี "ภาคปัจจุบัน" |
| Subject (Space type=subject) | [ปรับ] จาก Universe | P0 | รหัสวิชา, ชื่อ, สี (สีวิชาใช้ทั่วทั้งแอป), อาจารย์, ห้อง, คำอธิบาย |
| Subject page | [ใหม่] | P0 | แท็บ: ภาพรวม (งานถัดไป + สอบ + โน้ตล่าสุด) · Tasks · Notes · Plan (tree เดิม) · Materials |
| Class schedule | [ใหม่] | P0 | คาบเรียนวนรายสัปดาห์ต่อวิชา (วัน, เวลา, ห้อง) → แสดงใน Calendar |
| Assignment | [ปรับ] เป็น Task ชนิด `assignment` | P0 | due, priority, สถานะ, ไฟล์แนบ, **submission checklist** (subtasks สำเร็จรูป: ตรวจรูปแบบ, ใส่ชื่อ, อัปโหลด) |
| Exam | [ใหม่] Event ชนิด `exam` | P0 | วัน/เวลา/ห้อง/ขอบเขตเนื้อหา, countdown |
| Exam prep plan | [ใหม่] | P1 | ระบุบท → สร้าง revision tasks กระจายถึงวันสอบ (ผู้ใช้ยืนยัน) + progress |
| Materials | [ปรับ] จาก links | P1 | ลิงก์ (มี) + ไฟล์ (ใหม่) |
| Semester dashboard | [ใหม่] | P0 | รวมในหน้า Today/Subjects: วิชาที่ลง, งานที่ใกล้ส่ง, สอบที่ใกล้, % ความคืบหน้าต่อวิชา (ไม่ใช่เกรด) |
| Student mode on/off | [ใหม่] | P0 | ปิดแล้วซ่อน Semester/Subject → เหลือ Projects (สำหรับ freelancer) |

**Trade-off:** การทำ Assignment เป็น Task ชนิดพิเศษ (ไม่ใช่ตารางแยก) ทำให้ทุก view ของ Task ใช้กับ Assignment ได้ทันที แต่ต้องดูแลไม่ให้ field เฉพาะทางทำให้ฟอร์ม Task รก → แสดง field เฉพาะเมื่อ kind=assignment

---

## MODULE 5 — Calendar & Daily Planner
**ปัญหาที่แก้:** #2, #4, #7

| Feature | สถานะ | P | รายละเอียด |
|---|---|---|---|
| Week view + drag/resize + click to create | [มีแล้ว] `CalendarView.tsx` | P0 | ขยายให้รวมทุก Space (ตอนนี้ดูได้ทีละ Universe) |
| 3-day mobile view | [มีแล้ว] | P0 | |
| Day / Month / Agenda view | [ใหม่] | Day, Agenda: P0 · Month: P1 | Agenda = มุมมองหลักบนมือถือ |
| Working hours shading | [มีแล้ว] Settings → Tasks | P0 | |
| Class schedule / Exams / Deadlines | [ใหม่] | P0 | Deadline แสดงเป็น marker บนแถว all-day ไม่ใช่ block เวลา |
| Time blocking | [ปรับ] ลาก task ลงปฏิทินได้แล้ว | P0 | ลาก task จากแถบ "ยังไม่ได้จัดเวลา" ลงช่องเวลา |
| Filters | [ใหม่] | P0 | ตามวิชา/ชนิด (คาบเรียน, งาน, สอบ, Google) |
| Google Calendar | [มีแล้ว] two-way sync | P0 | ย้ายเป็น server-side OAuth (P1) เพื่อไม่ต้อง reconnect ทุกชั่วโมง |
| Daily planner (Today) | [ใหม่] | P0 | ดู 05-IA: Overdue · Today · Up next · เวลาว่างวันนี้ · ความคืบหน้าวันนี้ |
| Available time | [ใหม่] | P0 | = เวลางาน − คาบเรียน − event อื่น → แสดงชั่วโมงว่างวันนี้ |

---

## MODULE 6 — Smart Planning
**ปัญหาที่แก้:** #4, #6

| Feature | สถานะ | P | รายละเอียด |
|---|---|---|---|
| Priority recommendation ("Do first") | [ใหม่] | P0 (กฎ) / P2 (AI) | คะแนน = ความใกล้ deadline × priority × (blocked? 0) + โบนัสถ้าเป็นงานที่ปลดล็อกงานอื่น; แสดง **เหตุผลเป็นข้อความ** |
| Deadline awareness | [ใหม่] | P0 | เตือนเมื่อ (ชั่วโมงที่ต้องใช้รวม) > (เวลาว่างก่อน deadline) |
| Estimated duration / Daily workload | [ใหม่] | P0 | แถบ "งานวันนี้ 5.5 ชม. / ว่าง 3 ชม." |
| Scheduling suggestions | [ใหม่] | P1 | เสนอช่องเวลาว่างให้ task — **ผู้ใช้กดยืนยันทีละรายการหรือทั้งหมด** |
| Unfinished rescheduling | [ใหม่] | P0 (carry over) / P1 (แนะนำวัน) | |
| Weekly review | [ใหม่] | P1 | ทุกวันอาทิตย์: เสร็จกี่งาน, ค้างอะไร, สัปดาห์หน้ามีสอบ/ส่งอะไร |

ตัวอย่าง (จาก brief: งาน 5 รายการ, ว่าง 3 ชม.) — ระบบแสดง:
> 1. **รายงาน Lab 3 (SE)** — ส่งพรุ่งนี้ 09:00 · ~1.5 ชม. · *ทำก่อนเพราะใกล้กำหนดที่สุด*
> 2. **อ่านบท 4 (Stat)** — สอบอีก 3 วัน · ~1 ชม. · *เป็นขั้นแรกของแผนสอบ*
> 3. ~~สไลด์ presentation~~ — ส่งอีก 6 วัน · *เลื่อนได้* → [เลื่อนไปพฤหัส] [คงไว้]
> เหลือเวลา 30 นาที: แนะนำงานสั้น "ส่งอีเมลถามอาจารย์" (15 นาที)

---

## MODULE 7 — Focus & Productivity *(Phase 2)*

| Feature | สถานะ | P | รายละเอียด |
|---|---|---|---|
| Pomodoro timer (25/5, ปรับได้) | [ใหม่] | P1 | เริ่มจาก task/วิชา; ทำงานต่อแม้สลับแท็บ (ใช้เวลาจริง ไม่ใช่ interval นับ) |
| Focus mode | [ใหม่] | P1 | เต็มจอ แสดงแค่ task ปัจจุบัน + checklist + timer |
| Session history / Daily focus time / Weekly stats | [ใหม่] | P1 | เก็บใน `study_sessions` |
| Study streak | [ใหม่] | P1 | แสดงเล็ก ๆ ในสถิติเท่านั้น ไม่มี badge/คะแนน |
| Break reminder | [ใหม่] | P1 | เสียงเบา + notification |

**หลักการ:** ไม่มี gamification ที่รบกวน — ไม่มีเลเวล/XP (สอดคล้องกับการตัดระบบ XP ออกจาก TODO UNIVERSE แล้ว)

---

## MODULE 8 — AI Assistant *(Phase 3)*

| Feature | P | รายละเอียด |
|---|---|---|
| Natural-language capture (AI fallback) | P2 | เมื่อตัวแยกกฎไม่มั่นใจ → ส่งข้อความ (เท่านั้น) ให้ AI แปลงเป็น JSON ตาม schema → แสดงผลให้ยืนยัน |
| Voice to task | P2 | |
| Smart organization (แนะนำวิชา/แท็ก) | P2 | แนะนำใน Inbox triage — ไม่ย้ายเอง |
| Note summarization | P2 | สรุปโน้ตที่ผู้ใช้เลือก → เป็นบล็อกใหม่ที่ผู้ใช้กด "แทรก" |
| Task breakdown | P2 | งานใหญ่ → subtasks ที่แก้ไขได้ก่อนบันทึก |
| Smart / semantic search | P2 | pgvector embeddings |
| Study assistant (อธิบายจากเอกสาร) | P3 | ต้องมีระบบไฟล์ + การยินยอมก่อน |

### AI Safety (ข้อบังคับ)
1. AI **ไม่เขียนข้อมูลเอง** — ทุกผลลัพธ์เป็น "ข้อเสนอ" ในหน้าจอยืนยัน
2. AI **ห้ามสร้าง deadline ที่ผู้ใช้ไม่ได้ให้ข้อมูล** — ถ้าไม่พบวันที่ ฟิลด์ต้องว่าง (บังคับด้วย schema + ตรวจซ้ำฝั่ง server)
3. ต้องเปิดใช้ AI เองใน Settings (opt-in) พร้อมคำอธิบายว่าข้อมูลใดถูกส่งไปยังผู้ให้บริการ
4. ส่งเฉพาะข้อมูลขั้นต่ำที่จำเป็น (เช่น ข้อความที่จด ไม่ส่งทั้ง workspace)
5. เรียก AI ผ่าน server route เท่านั้น (API key ไม่อยู่ในเบราว์เซอร์), มี rate limit ต่อผู้ใช้, log เฉพาะ metadata
