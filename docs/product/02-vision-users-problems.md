# 02 · Product Vision, Positioning, Personas, Pain Points

## 1. Product Vision

**StudyFlow** (ชื่อชั่วคราว) — *"Capture your thoughts. Organize your life. Achieve your goals."*

พื้นที่ทำงานส่วนตัวของนักศึกษาที่ตอบคำถามเดียวทุกครั้งที่เปิดแอป: **"ตอนนี้ควรทำอะไร"**
โดยรวม Inbox, Tasks, Notes, ตารางเรียน, วันสอบ และ Focus ไว้ในที่เดียว — และ**ไม่ต้องสร้างระบบเองก่อนเริ่มใช้**

### หลักการที่ใช้ตัดสินใจทุกฟีเจอร์
1. **Capture first, organize later** — จดได้ภายใน 2 วินาที ไม่ต้องเลือกหมวด
2. **Student structure built-in** — Semester → Subject → Assignment/Exam มีให้ตั้งแต่ต้น ไม่ต้องสร้าง database เอง
3. **Show what matters now** — หน้าแรกคือ Today ไม่ใช่ dashboard เต็ม widget
4. **AI assists, never decides** — ทุกอย่างที่ AI เสนอต้องให้ผู้ใช้ยืนยันก่อนบันทึก
5. **Desktop for planning, mobile for capturing & doing** — ออกแบบแยกตามบทบาท ไม่ใช่ย่อขนาด

## 2. Product Positioning

| | |
|---|---|
| **For** | นักศึกษามหาวิทยาลัย (โดยเฉพาะไทย) ที่มีหลายวิชา หลายงานกลุ่ม และวันสอบซ้อนกัน |
| **Who** | ใช้ Notion แล้วเลิกเพราะต้องตั้งค่าเยอะ หรือใช้ Todo + Notes + Calendar แยก 3 แอป |
| **StudyFlow is** | Student productivity workspace ที่มีโครงสร้างวิชา/ภาคเรียนสำเร็จรูป |
| **That** | ทำให้เห็นว่าวันนี้ต้องทำอะไรก่อน และเชื่อม Notes ↔ Tasks ↔ วิชา อัตโนมัติ |
| **Unlike** | Notion (ยืดหยุ่นแต่ต้องสร้างเอง), Todoist/TickTick (เก่ง task แต่ไม่ใช่ที่จดเลคเชอร์), Obsidian/Anytype (เก่ง knowledge แต่ setup สูง) |
| **Our difference** | Subject-centric + Thai-first (ภาษา, ปฏิทิน พ.ศ., ภาคเรียนแบบไทย) + Dependency plan view ที่มีอยู่แล้วจาก TODO UNIVERSE |

## 3. Target User Personas

### Persona A — "มิ้นท์" (Primary)
- นักศึกษาวิศวกรรมคอมพิวเตอร์ ปี 2, ลง 7 วิชา, มี lab report ทุกสัปดาห์ + project กลุ่ม 2 ตัว
- ใช้: LINE จดงาน, Notion (สร้าง template แล้วเลิกใช้หลัง 3 สัปดาห์), Google Calendar ของมหาลัย
- **Goal:** ไม่พลาด deadline, รู้ว่าวันนี้ต้องเริ่มงานไหน
- **Frustration:** "เสียเวลาจัด Notion มากกว่าทำงาน", "จดงานในมือถือไว้แต่ไม่เคยกลับไปจัดต่อ"
- **Success:** เปิดแอปตอนเช้า เห็น 3 อย่างที่ต้องทำ และ deadline ที่ใกล้สุดทันที

### Persona B — "บีม" (Primary)
- ปี 4 ทำ senior project/thesis + ฝึกงาน part-time + รับงาน freelance เล็กน้อย
- งานใหญ่ยาวหลายเดือน ต้องแตกเป็นขั้นตอนที่มีลำดับ (ต้องเก็บ data ก่อน analyze)
- **Goal:** เห็นภาพรวมโปรเจกต์ใหญ่และขั้นตอนถัดไป, กันเวลาทำงานในปฏิทิน
- **Frustration:** งานค้างสะสม, ไม่รู้ว่าจะเลื่อนอะไรได้
- **Success:** Plan view (dependency) + time blocking + ย้ายงานที่ทำไม่ทันได้ด้วยปุ่มเดียว

### Persona C — "พลอย" (Secondary)
- ม.6 เตรียมสอบ TCAS/A-Level, เรียนพิเศษ 4 วิชา
- **Goal:** นับถอยหลังวันสอบ, ติดตามว่าทบทวนไปกี่บทแล้ว
- **Frustration:** แผนอ่านหนังสือในสมุดไม่ยืดหยุ่นเมื่อแผนพัง
- **Success:** Exam planner ที่แตกบทเป็น revision tasks และปรับแผนเมื่อพลาด

### Persona D — "ต้น" (Secondary: Freelancer / personal productivity)
- ใช้โครงสร้าง Project แทน Subject — ทุกอย่างทำงานได้โดยไม่ต้องใช้ฟีเจอร์ "นักศึกษา"
- ข้อกำหนด: โหมดนักศึกษาต้องปิดได้ (ซ่อน Semester/Subject)

## 4. User Pain Point Analysis

| # | Pain point (จาก brief) | สาเหตุเชิง UX | ทางแก้ใน StudyFlow | ระดับ |
|---|---|---|---|---|
| 1 | งานหลายวิชาจัดการไม่ทัน | ไม่มีมุมมองรวมข้ามวิชา | Today + Tasks view รวมทุก Subject, จัดกลุ่มตามวิชาได้ | P0 |
| 2 | ลืมกำหนดส่งและวันสอบ | วันสำคัญอยู่ในหลายที่ ไม่มีแจ้งเตือน | Assignment/Exam เป็นชนิดงานเฉพาะ + countdown + reminder + Google Calendar sync (มีแล้ว) | P0 (reminder P1) |
| 3 | โน้ตกระจัดกระจาย | โน้ตไม่ผูกกับวิชา | Notes ผูก Subject อัตโนมัติ, ค้นหาได้ทั้งหมด | P0 |
| 4 | ไม่รู้ว่าควรเริ่มอะไรก่อน | ไม่มีลำดับความสำคัญที่เห็นชัด | Today จัดลำดับด้วยกฎที่โปร่งใส (deadline × priority × ขนาดงาน) แสดงเหตุผล | P0 (rule-based), P2 (AI) |
| 5 | เสียเวลาจัดระบบมากกว่าทำงาน | ต้องสร้างโครงสร้างเอง | Template-free: Semester/Subject/Assignment มีอยู่แล้ว, Inbox ให้จัดทีหลัง | P0 |
| 6 | งานค้างสะสม | ไม่มีกลไกจัดการงานเลยกำหนด | "Carry over" ตอนเปิดวันใหม่: เลื่อน / ทำวันนี้ / ลบ เป็น bulk action | P0 |
| 7 | สลับแอป Notes/Calendar/Tasks | ข้อมูลอยู่แยกกัน | Task ↔ Note ↔ Calendar อยู่ใน model เดียว, task panel มีโน้ตในตัว (มีแล้ว) | P0 |
| 8 | จดบนมือถือ ไปจัดต่อบน desktop ไม่สะดวก | ไม่มี sync | Supabase Auth + Sync, Inbox บนมือถือ → Triage บน desktop | P0 |

### Insights เพิ่มเติม (สมมติฐาน — ต้องยืนยันด้วย user research)
- นักศึกษาไทยใช้ LINE เป็น "inbox" จริง (ส่งโน้ตหาตัวเอง/Keep) → ควรมีการแชร์เข้าแอปผ่าน Web Share Target (PWA) ในอนาคต
- ตารางเรียนมาจากระบบทะเบียนมหาลัยในรูปแบบตาราง/ภาพ → การนำเข้าตารางเรียนแบบง่ายมีมูลค่าสูง (Phase 2–3)
- **แผนวิจัยที่แนะนำ:** สัมภาษณ์นักศึกษา 6–8 คน (2 คณะขึ้นไป) + diary study 1 สัปดาห์ก่อนปิดขอบเขต MVP
