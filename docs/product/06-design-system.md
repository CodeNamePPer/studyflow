# 06 · UX/UI Design Direction & Design System Proposal

## 1. Design Direction: "Highlighter on Paper"

brief ต้องการ **Modern Premium Minimalist** — สงบ ใช้งานได้จริง ข้อมูลแน่นแต่ไม่รก
ข้อเสนอ: UI หลักเป็น **โทนกลาง (paper + ink)** แล้วให้ **สีของวิชา** ทำหน้าที่เหมือน "ปากกาไฮไลต์" ของนักศึกษา — เป็นสีเดียวที่ใช้แยกข้อมูล ไม่ใช้สีเพื่อตกแต่ง

- **One accent rule:** นอกจากสีวิชาและสีสถานะ (เตือน/สำเร็จ) ทั้งแอปมี accent เดียว: **Highlighter yellow** ใช้เฉพาะ "สิ่งที่ต้องสนใจตอนนี้" (เส้นเวลาปัจจุบัน, Do first, วันนี้ในปฏิทิน)
- **Borders น้อย:** แยกส่วนด้วยระยะห่างและพื้นผิว 2 ระดับ ไม่ใส่ขอบทุกการ์ด; ใช้เส้นแบ่ง 1px เฉพาะตาราง/ปฏิทิน
- **Density:** รายการ task สูง 40px (desktop) / 52px (มือถือ, แตะง่าย) — โหมด Compact ใน Settings

### ความสัมพันธ์กับดีไซน์มังงะเดิม
ดีไซน์มังงะ (เส้นหมึก, screentone, SFX) ขัดกับ brief ข้อ "หลีกเลี่ยง animation ที่รบกวน / สีมากเกินจำเป็น"
→ **ข้อเสนอ:** ใช้ระบบใหม่เป็นค่าเริ่มต้น และ **ไม่คงธีมมังงะไว้เป็นตัวเลือก** (ลดภาระดูแล 2 design language) — *ต้องการการตัดสินใจจากคุณ (ดู README)*

## 2. Design Tokens

### Color — Light
| Token | ค่า | ใช้กับ |
|---|---|---|
| `bg` | `#F6F6F4` | พื้นหลังแอป |
| `surface` | `#FFFFFF` | panel, sheet, editor |
| `surface-sunken` | `#EEEEEB` | sidebar, input |
| `text` | `#1D1E22` | ข้อความหลัก |
| `text-muted` | `#6A6D75` | meta, placeholder |
| `border` | `#E2E2DE` | เส้นแบ่ง |
| `primary` (ink) | `#1D1E22` | ปุ่มหลัก (พื้นหมึก ตัวอักษรขาว) |
| `secondary` | `#3D5AFE` → ใช้เฉพาะลิงก์/focus ring | |
| `accent` (highlighter) | `#F5CC2E` | "ตอนนี้/วันนี้/Do first" |
| `success` | `#2E9E6B` | เสร็จ |
| `warning` | `#C97A14` | ใกล้กำหนด |
| `danger` | `#D43F3F` | เลยกำหนด, ลบ |

### Color — Dark
| Token | ค่า |
|---|---|
| `bg` | `#121316` |
| `surface` | `#1A1B1F` |
| `surface-sunken` | `#0E0F11` |
| `text` | `#ECECEE` |
| `text-muted` | `#9B9EA6` |
| `border` | `#2A2C32` |
| `primary` | `#ECECEE` (ปุ่มพื้นสว่าง ตัวอักษรเข้ม) |
| `accent` | `#E2BC2A` |
| `success` / `warning` / `danger` | `#43B884` / `#E0973A` / `#EF6363` |

**Subject palette (10 สี, ผ่าน contrast กับตัวอักษรขาวและดำในทั้ง 2 โหมด):** coral, orange, amber, lime, green, teal, sky, indigo, violet, pink — ใช้เป็นจุด/แถบซ้าย 3px/พื้นอ่อน 12% ไม่ใช้เป็นพื้นเต็มของการ์ด

**ข้อกำหนด:** ข้อความทุกคู่สีผ่าน WCAG AA (4.5:1); ตรวจด้วยเครื่องมืออัตโนมัติใน CI

### Typography
- **ฟอนต์เดียว: IBM Plex Sans Thai** (มี glyph ไทย+ละติน, น้ำหนัก 300–700, ไม่มีหัว อ่านง่ายบนจอ) ผ่าน `next/font/google`
  - เหตุผล: ฟอนต์ปัจจุบัน (Bangers, M PLUS Rounded 1c) **ไม่มีตัวไทย** — ข้อความไทยตอนนี้ fallback เป็นฟอนต์ระบบ
  - ตัวเลือกสำรองที่ต้องทดสอบจริง: Anuphan, Noto Sans Thai
- ตัวเลข: `font-variant-numeric: tabular-nums` ในเวลา/ปฏิทิน/countdown
- Scale (1.2 ratio, line-height ไทยต้องสูงกว่าละติน ~1.6):

| Role | Size / Line-height / Weight |
|---|---|
| Display (หัวหน้า Today) | 28 / 36 / 600 |
| Title | 20 / 28 / 600 |
| Heading (section) | 16 / 24 / 600 |
| Body | 15 / 24 / 400 |
| Small / meta | 13 / 20 / 400 |
| Micro (badge) | 12 / 16 / 500 |

- หลีกเลี่ยง ALL CAPS (ไม่มีผลกับไทยและทำให้อังกฤษอ่านยาก)

### Spacing / Radius / Elevation
- Spacing scale (4px base): `2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64`
- Radius: `6` (input, button), `10` (panel, card, sheet), `999` (pill, avatar)
- Elevation: 2 ระดับเท่านั้น — `raised` (`0 1px 2px rgb(0 0 0/.06), 0 2px 8px rgb(0 0 0/.06)`) สำหรับ popover/menu, `overlay` สำหรับ modal/sheet
- Hit target ขั้นต่ำ 44×44px บนมือถือ

## 3. Components

ทุก component มี state: default · hover · focus-visible (ring 2px `secondary`) · active · disabled · loading (ถ้าทำงาน async)

| Component | รายละเอียดสำคัญ | แหล่งที่มา |
|---|---|---|
| Button | primary / secondary (outline บาง) / ghost / danger; loading = spinner แทนไอคอนซ้าย, ปุ่มไม่เปลี่ยนความกว้าง | ปรับจาก `MangaButton.tsx` |
| Input / Textarea | label ด้านบน, helper/error ใต้ช่อง, ไม่ใช้ placeholder แทน label | ปรับจาก `Pickers.tsx` (`inputClass`) |
| Dropdown / Select | ค้นหาได้เมื่อ > 7 ตัวเลือก | ใหม่ |
| Modal | ใช้เฉพาะการยืนยันที่ย้อนกลับไม่ได้ | ปรับจาก `Dialog.tsx` |
| Drawer / Side panel | รายละเอียด task/note; มือถือเป็น bottom sheet | ปรับจาก `NodePanel.tsx` |
| Tooltip / Popover | tooltip เฉพาะปุ่มไอคอน; popover สำหรับ date/time picker | ใหม่ |
| Tabs | underline indicator เคลื่อนด้วย motion (มีแล้วใน `TopBar.tsx`) | ปรับ |
| Badge | สถานะ, countdown ("อีก 3 วัน"), จำนวน | ใหม่ |
| Task row / Task card | checkbox วงกลม (มีแล้ว `CheckButton`), ชื่อ, chips วิชา/กำหนด/priority, ขวาสุดเป็นเวลา | ปรับจาก `ListView.tsx` |
| Note card | ชื่อ, 2 บรรทัดแรก, วิชา, แก้ไขล่าสุด | ใหม่ |
| Calendar event | แถบสีวิชาซ้าย, ชื่อ, เวลา; class/exam/task/Google ต่างกันที่ไอคอนเล็ก ไม่ใช่สี | ปรับจาก `CalendarView.tsx` |
| Command menu | `Ctrl/⌘+K`; หมวด: Actions, Tasks, Notes, Subjects | ใหม่ |
| Toast | ขวาล่าง (desktop) / เหนือ bottom nav (มือถือ); มีปุ่ม Undo สำหรับลบ/complete | ปรับจาก `Toaster.tsx` |
| Empty state | 1 ประโยคบอกว่าทำอะไรได้ + 1 ปุ่ม; ไม่ใช้ภาพประกอบใหญ่ | ใหม่ |
| Loading state | skeleton แถวสำหรับ list; ไม่มี spinner เต็มหน้า | ใหม่ |

ไอคอน: Lucide ทั้งหมด (คงจาก `src/lib/icons.tsx`) ขนาด 16/20, stroke 1.75–2

## 4. Motion

| เหตุการณ์ | Motion | ระยะเวลา |
|---|---|---|
| Task completed | วงกลมเติมสี + check วาดเส้น, ข้อความขีดฆ่า, แถวเลื่อนลงกลุ่ม "เสร็จแล้ว" (layout animation, มีแล้วใน ListView) | 180–250ms |
| Modal / Sheet | fade + slide 8px (desktop) / slide-up (มือถือ) | 200ms |
| Sidebar collapse | width transition | 180ms |
| Drag & drop | ยกการ์ด (shadow raised + scale 1.02), drop zone ไฮไลต์ | ตามนิ้ว |
| Page transition | crossfade เนื้อหา (ไม่ slide ทั้งหน้า) | 150ms |
| Save confirmation | ไอคอน cloud → check ใน save indicator | 150ms |
| Toast | slide-in จากล่าง | 200ms |

- easing: `cubic-bezier(0.2, 0, 0, 1)`
- ตัด: SFX เต็มจอ, ตราประทับ "Done", pulse วนซ้ำ (จากธีมมังงะเดิม)
- รองรับ `prefers-reduced-motion` + ตัวเลือก "ลดการเคลื่อนไหว" (มีกลไกแล้ว: `data-motion` บน `<html>`)

## 5. Responsive Rules
- **Mobile (<640):** bottom nav + FAB, รายการเต็มจอ, รายละเอียดเป็น bottom sheet, swipe actions, Calendar เริ่มที่ Agenda
- **Tablet (640–1023):** sidebar ไอคอน, 2 คอลัมน์ (list + detail overlay)
- **Desktop (≥1024):** sidebar เต็ม, 3 คอลัมน์ได้ (nav · list · detail), keyboard shortcuts ทุก action หลัก
- ห้าม horizontal overflow; ตรวจที่ 360 / 375 / 768 / 1024 / 1440px
