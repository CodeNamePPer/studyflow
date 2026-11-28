# StudyFlow — Product Documentation

> สถานะ: **ร่างเพื่อขออนุมัติ** (28 พ.ย. 2026) · ยังไม่มีการแก้ไข source code, ไม่มี migration, ไม่ได้ติดตั้ง dependency ใด ๆ
> ฐานที่ตรวจสอบ: โค้ด TODO UNIVERSE ปัจจุบันใน repository นี้

## สารบัญ (19 deliverables)

| # | Deliverable | เอกสาร |
|---|---|---|
| — | Project Audit | [01-project-audit.md](01-project-audit.md) |
| 1 | Product Vision | [02 §1](02-vision-users-problems.md) |
| 2 | Product Positioning | [02 §2](02-vision-users-problems.md) |
| 3 | Target User Personas | [02 §3](02-vision-users-problems.md) |
| 4 | User Pain Point Analysis | [02 §4](02-vision-users-problems.md) |
| 5 | Competitor Analysis | [03 §1–6](03-competitor-analysis.md) |
| 6 | Product Differentiation Strategy | [03 §7](03-competitor-analysis.md) |
| 7 | Feature Specification | [04](04-feature-specification.md) |
| 8 | Information Architecture | [05 §1](05-information-architecture-and-flows.md) |
| 9 | Sitemap | [05 §2](05-information-architecture-and-flows.md) |
| 10 | User Flow | [05 §3](05-information-architecture-and-flows.md) |
| 11 | UX/UI Design Direction | [06 §1](06-design-system.md) |
| 12 | Design System Proposal | [06 §2–5](06-design-system.md) |
| 13 | Database Architecture Proposal | [07 §3](07-technical-architecture.md) |
| 14 | Technical Architecture | [07 §1–2, §4](07-technical-architecture.md) |
| 15 | API Requirements | [07 §5](07-technical-architecture.md) |
| 16 | Security Considerations | [07 §6](07-technical-architecture.md) |
| 17 | MVP Scope | [08 §1](08-mvp-roadmap-acceptance.md) |
| 18 | Development Roadmap | [08 §2](08-mvp-roadmap-acceptance.md) |
| 19 | Acceptance Criteria | [08 §3](08-mvp-roadmap-acceptance.md) |

## สรุปสำหรับผู้บริหาร

**สิ่งที่มีอยู่แล้ว (TODO UNIVERSE):** Tasks พร้อม dependency, มุมมอง Tree / List / Week calendar (ลากย้ายได้), หน้าโน้ตแบบ block ในแต่ละงาน, Google Calendar two-way sync, Notion import, Canva preview, ธีม/การปรับแต่ง, responsive — ทั้งหมดเก็บใน browser (IndexedDB) **ไม่มี login และไม่มี sync ข้ามเครื่อง**

**ช่องว่างใหญ่ที่สุดเทียบกับ brief:** (1) ไม่มี Auth/Sync, (2) ไม่มีโครงสร้างนักศึกษา (Semester/Subject/Exam), (3) โน้ตไม่ใช่ entity ของตัวเอง, (4) ไม่มี Inbox/Quick capture ทั่วแอป, (5) ไม่มีหน้า Today และ global search, (6) ฟอนต์ไม่รองรับภาษาไทย

**ข้อเสนอหลัก:**
1. **ไม่รื้อ stack** — คง Next.js 16 / Zustand / Dexie / BlockNote / React Flow; เพิ่ม Supabase ผ่าน `Repository` interface ที่มีอยู่แล้ว
2. **ทุกอย่างเป็น 4 แนวคิด:** Space (วิชาหรือโปรเจกต์) · Task · Note · Event — Universe เดิมกลายเป็น Space
3. **หน้าแรก = Today** ที่บอก "Do first" พร้อมเหตุผล (กฎที่โปร่งใสก่อน AI)
4. **Thai-first** เป็นจุดต่าง: NL capture ภาษาไทยแบบ offline, ปฏิทินไทย, ฟอนต์ไทย
5. **Tree view เดิมกลายเป็น "Plan" tab** ของวิชา/โปรเจกต์ — ทรัพย์สินที่คู่แข่งด้าน task ไม่มี
6. **AI มาทีหลัง (Phase 3), opt-in, ไม่เขียนข้อมูลเอง**

## Trade-offs สำคัญ

| การตัดสินใจ | ได้ | เสีย |
|---|---|---|
| Subject + Project เป็นตาราง `spaces` เดียว | UI/โค้ดใช้ร่วมกัน, freelancer ใช้ได้ | ต้องซ่อน field เฉพาะนักศึกษาตามชนิด |
| NL parser แบบกฎก่อน AI | เร็ว, ฟรี, ไม่ส่งข้อมูลออก, ทำงาน offline | เข้าใจประโยคได้น้อยกว่า |
| ไม่ทำ folder ในโน้ต | ลดงานจัดระบบ (pain #5) | ผู้ใช้สาย Notion/Obsidian อาจไม่คุ้น |
| Offline เต็มรูปแบบเลื่อนเป็น P1 | MVP เร็วขึ้น ~2–3 สัปดาห์, ความเสี่ยง sync ต่ำลง | MVP จดได้ offline แต่บางหน้าต้องออนไลน์ |
| เลิกธีมมังงะ | ตรงตาม brief, ดูแล design เดียว | สูญเอกลักษณ์ที่สร้างไว้ และการปรับแต่งที่คุณเคยขอ |

## ต้องการการตัดสินใจจากคุณก่อนเริ่ม implement

1. **ทิศทางดีไซน์:** เปลี่ยนเป็น Minimal "Highlighter on Paper" เต็มรูปแบบ (แนะนำ) หรือคงมังงะเป็นธีมเสริม?
2. **ชื่อ/แบรนด์:** ใช้ชื่อ StudyFlow แทน TODO UNIVERSE หรือไม่?
3. **Supabase:** อนุญาตให้สร้าง Supabase project, migration และติดตั้ง `@supabase/supabase-js` + `@supabase/ssr` หรือไม่?
4. **AI provider (Phase 3):** ใช้ผู้ให้บริการใด และยอมรับการส่งข้อความที่ผู้ใช้เลือกไปประมวลผลภายนอกหรือไม่?
5. **Git:** ให้ commit งาน TODO UNIVERSE ปัจจุบันก่อนเริ่ม Phase 0 หรือไม่? (ตอนนี้ยังไม่ถูก commit)
6. **User research:** ต้องการให้เตรียมแบบสัมภาษณ์นักศึกษา 6–8 คนก่อนล็อกขอบเขต MVP หรือไม่?

## แหล่งข้อมูลคู่แข่ง
ดูลิงก์ประกอบแต่ละข้อใน [03-competitor-analysis.md](03-competitor-analysis.md) — ราคาจากเว็บรีวิวขัดกันหลายจุด ต้องตรวจกับหน้า pricing ทางการก่อนใช้งานจริง
