// Run with: npm test   (Node's built-in runner; no test library needed)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCapture, type ParseOptions } from "./parse.ts";

// Wednesday 25 November 2026, 10:00
const now = new Date(2026, 10, 25, 10, 0);
const projects = [
  { id: "se", name: "Software Engineering" },
  { id: "stat", name: "Statistics" },
  { id: "db", name: "Database Systems", code: "CS204" },
];
const p = (text: string, opts: ParseOptions = {}) => parseCapture(text, { now, projects, ...opts });

function check(text: string, want: Partial<ReturnType<typeof parseCapture>>, opts?: ParseOptions) {
  const got = p(text, opts);
  for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k as keyof typeof got], v, `${text} -> ${k}`);
}

describe("Thai dates", () => {
  it("วันนี้ / พรุ่งนี้ / มะรืน", () => {
    check("วันนี้ ส่งงาน", { date: "2026-11-25", title: "ส่งงาน" });
    check("พรุ่งนี้ ส่งงาน", { date: "2026-11-26", title: "ส่งงาน" });
    check("มะรืนนี้ ไปหาหมอ", { date: "2026-11-27", title: "ไปหาหมอ" });
  });
  it("weekdays: this week and next week", () => {
    check("ศุกร์นี้ ประชุมกลุ่ม", { date: "2026-11-27", title: "ประชุมกลุ่ม" });
    check("ส่งการบ้าน ศุกร์หน้า", { date: "2026-12-04", title: "ส่งการบ้าน" });
    check("จันทร์หน้า สอบย่อย", { date: "2026-11-30" });
    check("วันอาทิตย์หน้า ไปตลาด", { date: "2026-12-06", title: "ไปตลาด" });
    check("วันพฤหัสบดี lab", { date: "2026-11-26", title: "lab" });
  });
  it("อาทิตย์หน้า means next week, not Sunday", () => {
    check("อาทิตย์หน้า สอบ midterm", { date: "2026-11-30", title: "สอบ midterm" });
  });
  it("numbers and month names", () => {
    check("ส่งรายงาน 12/3", { date: "2027-03-12", title: "ส่งรายงาน" }); // March already passed this year
    check("ส่งรายงาน 12/3/2570", { date: "2027-03-12" }); // Buddhist Era
    check("ส่งรายงาน 12/3/70", { date: "2027-03-12" });
    check("สอบ final 15 ธ.ค.", { date: "2026-12-15", title: "สอบ final" });
    check("สอบ 3 มกราคม 2570", { date: "2027-01-03", title: "สอบ" });
    check("วันที่ 30 พ.ย. ส่งโปรเจกต์", { date: "2026-11-30", title: "ส่งโปรเจกต์" });
  });
  it("relative day counts", () => {
    check("อีก 3 วัน ส่ง proposal", { date: "2026-11-28", title: "ส่ง proposal" });
    check("ในอีกสองวัน ซ้อมพรีเซนต์", { date: "2026-11-27" });
  });
  it("works without spaces", () => {
    check("ส่งงานภายในวันศุกร์", { date: "2026-11-27", title: "ส่งงาน" });
    check("พรุ่งนี้9โมงประชุม", { date: "2026-11-26", startTime: "09:00", title: "ประชุม" });
  });
  it("Thai digits", () => {
    check("พรุ่งนี้ ๙ โมง ประชุม", { date: "2026-11-26", startTime: "09:00", title: "ประชุม" });
  });
  it("rejects impossible dates", () => {
    check("31/2 ทดสอบ", { date: null, title: "31/2 ทดสอบ" });
  });
});

describe("Thai times", () => {
  it("โมง forms", () => {
    check("9 โมง เข้าเรียน", { startTime: "09:00" });
    check("10 โมงครึ่ง เข้าเรียน", { startTime: "10:30", title: "เข้าเรียน" });
    check("1 โมง ประชุม", { startTime: "13:00" });
    check("4 โมงเย็น เตะบอล", { startTime: "16:00", title: "เตะบอล" });
    check("6 โมงเช้า วิ่ง", { startTime: "06:00" });
    check("สองโมงเช้า สอบ", { startTime: "08:00" }); // old-style counting
  });
  it("บ่าย / ทุ่ม / ตี / เที่ยง", () => {
    check("บ่ายโมง ติวเลข", { startTime: "13:00", title: "ติวเลข" });
    check("บ่าย 2 ประชุมกลุ่ม", { startTime: "14:00", title: "ประชุมกลุ่ม" });
    check("บ่ายสามโมงครึ่ง ส่งงาน", { startTime: "15:30" });
    check("อ่านหนังสือ 2 ทุ่มครึ่ง", { startTime: "20:30", title: "อ่านหนังสือ" });
    check("ตี 2 ทำ lab", { startTime: "02:00", title: "ทำ lab" });
    check("เที่ยง กินข้าวกับแม่", { startTime: "12:00", title: "กินข้าวกับแม่" });
    check("เที่ยงคืน ส่งงาน", { startTime: "00:00", title: "ส่งงาน" });
  });
  it("ranges", () => {
    check("9-11 โมง สอบ", { startTime: "09:00", endTime: "11:00", title: "สอบ" });
    check("14:00-16:00 workshop", { startTime: "14:00", endTime: "16:00", title: "workshop" });
    check("เวลา 13.00 ถึง 15.30 น. ติว", { startTime: "13:00", endTime: "15:30", title: "ติว" });
  });
  it("clock with น.", () => {
    check("วันนี้ 14.30 น. ประชุม", { date: "2026-11-25", startTime: "14:30", title: "ประชุม" });
  });
});

describe("English", () => {
  it("days and times", () => {
    check("submit lab fri 11:59pm", { date: "2026-11-27", startTime: "23:59", title: "submit lab" });
    check("call mom tomorrow at 3pm", { date: "2026-11-26", startTime: "15:00", title: "call mom" });
    check("meeting next monday 9am", { date: "2026-11-30", startTime: "09:00", title: "meeting" });
    check("pay rent mar 1", { date: "2027-03-01", title: "pay rent" });
    check("in 2 days review", { date: "2026-11-27", title: "review" });
    check("noon lunch", { startTime: "12:00", title: "lunch" });
    check("plan next week", { date: "2026-11-30", title: "plan" });
  });
  it("doesn't read 'month' as Monday", () => {
    check("budget for the month", { date: null, title: "budget for the month" });
  });
});

describe("projects", () => {
  it("#tag by acronym, prefix and word", () => {
    check("ส่งการบ้าน #SE", { projectId: "se", title: "ส่งการบ้าน" });
    check("#soft อ่านบท 2", { projectId: "se", title: "อ่านบท 2" });
    check("#stat quiz", { projectId: "stat", title: "quiz" });
  });
  it("an unknown tag is left in the title", () => {
    check("#xyz งาน", { projectId: null, title: "#xyz งาน" });
  });
  it("a project named in plain text is suggested but kept in the title", () => {
    check("พรุ่งนี้ 9 โมง ส่งงาน Software Engineering", {
      date: "2026-11-26",
      startTime: "09:00",
      projectId: "se",
      title: "ส่งงาน Software Engineering",
    });
  });
});

describe("priority", () => {
  it("!1 to !4", () => {
    check("ส่งรายงาน !1 พรุ่งนี้", { priority: 1, date: "2026-11-26", title: "ส่งรายงาน" });
    check("!3 read notes", { priority: 3, title: "read notes" });
    check("no priority here", { priority: 0 });
  });
  it("ignores !5 and words like wow!1", () => {
    check("ทดสอบ !5", { priority: 0, title: "ทดสอบ !5" });
    check("wow!1 nice", { priority: 0 });
  });
});

describe("safety", () => {
  it("never invents a date", () => {
    check("ซื้อนม", { date: null, startTime: null, title: "ซื้อนม" });
    check("บทที่ 9 อ่านให้จบ", { date: null, startTime: null, title: "บทที่ 9 อ่านให้จบ" });
    check("release version 3.10", { startTime: null, title: "release version 3.10" });
  });
  it("a time alone means today, and says so", () => {
    check("ประชุม 3pm", { date: "2026-11-25", startTime: "15:00", dateInferred: true });
    check("พรุ่งนี้ 3pm ประชุม", { dateInferred: false });
  });
  it("switched-off chips keep their words", () => {
    check("พรุ่งนี้ ส่งงาน", { date: null, title: "พรุ่งนี้ ส่งงาน" }, { skip: ["date"] });
    check("ส่งการบ้าน #SE", { projectId: null, title: "ส่งการบ้าน #SE" }, { skip: ["project"] });
  });
});

describe("subject codes", () => {
  it("#code picks the subject and leaves the title clean", () => {
    check("ส่ง lab 3 #cs204 ศุกร์", { projectId: "db", title: "ส่ง lab 3" });
  });
  it("a code written as a word is suggested but kept", () => {
    check("พรุ่งนี้ 9 โมง ส่งงาน CS204", { projectId: "db", title: "ส่งงาน CS204", date: "2026-11-26", startTime: "09:00" });
  });
  it("part of a longer word doesn't count", () => {
    check("อ่าน CS2045 notes", { projectId: null });
  });
});
