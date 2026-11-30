// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Note, TaskNode, Universe } from "./types.ts";
import { fold, highlightRanges, queryTerms, search, snippet } from "./search.ts";

const NOW = Date.parse("2026-11-30T12:00:00.000Z");
const t = "2026-11-30T00:00:00.000Z";

const space = (id: string, name: string, extra: Partial<Universe> = {}): Universe => ({
  id,
  type: "subject",
  name,
  description: "",
  icon: "book-open",
  color: "#000",
  code: "",
  teacher: "",
  room: "",
  semesterId: null,
  createdAt: t,
  updatedAt: t,
  ...extra,
});

const task = (id: string, title: string, extra: Partial<TaskNode> = {}): TaskNode => ({
  id,
  universeId: null,
  kind: "task",
  taskType: "task",
  title,
  icon: "",
  color: "",
  shape: null,
  status: "todo",
  priority: 0,
  estimateMin: null,
  checklist: [],
  date: null,
  startTime: null,
  endTime: null,
  content: null,
  links: [],
  position: { x: 0, y: 0 },
  collapsed: false,
  gcalEventId: null,
  source: null,
  createdAt: t,
  updatedAt: t,
  ...extra,
});

const note = (id: string, title: string, plainText = "", extra: Partial<Note> = {}): Note => ({
  id,
  spaceId: null,
  kind: "general",
  title,
  plainText,
  createdAt: t,
  updatedAt: t,
  ...extra,
});

const ids = (r: ReturnType<typeof search>) => r.hits.map((h) => h.doc.id);

describe("fold", () => {
  it("lowercases and drops Latin accents", () => {
    assert.equal(fold("Café RÉSUMÉ"), "cafe resume");
  });
  it("treats ำ and ํา as the same", () => {
    assert.equal(fold("ทำงาน"), fold("ทํางาน"));
  });
  it("puts a Thai tone mark typed before its vowel after it", () => {
    // ที่ typed as ท + ่ + ี
    assert.equal(fold("ท่ี"), fold("ที่"));
  });
  it("drops zero-width characters", () => {
    assert.equal(fold("ส่ง​งาน"), "ส่งงาน");
  });
  it("splits a query into folded words", () => {
    assert.deepEqual(queryTerms("  SE   ส่งงาน "), ["se", "ส่งงาน"]);
  });
});

describe("search", () => {
  const se = space("se", "Software Engineering", { code: "SE101", teacher: "อ.สมชาย" });
  const universes = [se, space("p1", "บ้าน", { type: "project" })];
  const nodes = [
    task("t1", "ส่งงาน SE บทที่ 3", { universeId: "se" }),
    task("t2", "อ่านหนังสือสอบ", { universeId: "se", checklist: [{ id: "c", text: "ทบทวน design patterns", done: false }] }),
    task("t3", "Buy milk"),
    task("t4", "ส่งงานเก่า", { status: "done" }),
    task("m", "Software Engineering", { kind: "main", universeId: "se" }),
    task("t5", "Week plan", {
      content: [{ type: "paragraph", content: [{ type: "text", text: "Review the sprint backlog" }], children: [] }],
    }),
  ];
  const notes = [
    note("n1", "Lecture 4", "การออกแบบซอฟต์แวร์ แบบ MVC และ design patterns", { spaceId: "se" }),
    note("n2", "สูตรอาหาร", "ผัดกะเพรา"),
  ];
  const src = { universes, nodes, notes };

  it("finds Thai text inside a title without spaces", () => {
    assert.deepEqual(ids(search(src, "งาน", { now: NOW })).slice(0, 2).sort(), ["t1", "t4"]);
  });

  it("finds Thai text in a note's body", () => {
    assert.deepEqual(ids(search(src, "ออกแบบ", { now: NOW })), ["n1"]);
    assert.deepEqual(ids(search(src, "กะเพรา", { now: NOW })), ["n2"]);
  });

  it("finds English case-insensitively in titles, checklists and task pages", () => {
    assert.deepEqual(ids(search(src, "MILK", { now: NOW })), ["t3"]);
    assert.deepEqual(ids(search(src, "patterns", { now: NOW })).sort(), ["n1", "t2"]);
    assert.deepEqual(ids(search(src, "backlog", { now: NOW })), ["t5"]);
  });

  it("needs every word, and ranks title matches above body matches", () => {
    assert.deepEqual(ids(search(src, "design MVC", { now: NOW })), ["n1"]);
    const r = search(src, "design", { now: NOW });
    assert.equal(r.hits.find((h) => h.doc.id === "t2")?.matchedIn, "body");
  });

  it("finds a space by name, code or teacher, and skips the project's Main node", () => {
    assert.deepEqual(ids(search(src, "software", { now: NOW })), ["se"]);
    assert.deepEqual(ids(search(src, "se101", { now: NOW })), ["se"]);
    assert.deepEqual(ids(search(src, "สมชาย", { now: NOW })), ["se"]);
  });

  it("lets a word match the item's space, but not on its own", () => {
    // "se101" alone is the subject; with another word it narrows to that subject's items
    assert.deepEqual(ids(search(src, "se101 อ่าน", { now: NOW })), ["t2"]);
  });

  it("ranks finished tasks lower and can leave them out", () => {
    assert.deepEqual(ids(search(src, "ส่งงาน", { now: NOW })), ["t1", "t4"]);
    assert.deepEqual(ids(search(src, "ส่งงาน", { now: NOW, includeDone: false })), ["t1"]);
  });

  it("filters by kind and by space", () => {
    assert.deepEqual(ids(search(src, "design", { now: NOW, kinds: ["note"] })), ["n1"]);
    assert.deepEqual(ids(search(src, "ส่งงาน", { now: NOW, spaceId: "se" })), ["t1"]);
    assert.deepEqual(ids(search(src, "ส่งงาน", { now: NOW, spaceId: null })), ["t4"]);
  });

  it("returns nothing for an empty query, and reports the total before the limit", () => {
    assert.equal(search(src, "   ").total, 0);
    const r = search(src, "a", { now: NOW, limit: 1 });
    assert.equal(r.hits.length, 1);
    assert.ok(r.total > 1);
  });

  it("sees an edit (the store replaces the object)", () => {
    const list = [task("x", "old name")];
    assert.equal(search({ universes: [], nodes: list, notes: [] }, "new").total, 0);
    list[0] = { ...list[0], title: "new name" };
    assert.equal(search({ universes: [], nodes: list, notes: [] }, "new").total, 1);
  });

  it("answers in under 300 ms across 10,000 items", () => {
    const words = ["ส่งงาน", "อ่านหนังสือ", "สอบกลางภาค", "meeting", "report", "lab", "การบ้าน", "project", "สรุป", "quiz"];
    const many: TaskNode[] = [];
    const manyNotes: Note[] = [];
    for (let i = 0; i < 7000; i++) many.push(task(`k${i}`, `${words[i % 10]} ${i}`, { updatedAt: t }));
    for (let i = 0; i < 3000; i++)
      manyNotes.push(note(`q${i}`, `โน้ต ${i}`, `${words[(i * 7) % 10]} `.repeat(80) + `บทที่ ${i}`));
    const big = { universes, nodes: many, notes: manyNotes };
    search(big, "warm up"); // first search builds the cache
    const start = performance.now();
    for (const q of ["ส่ง", "สอบกลาง", "report 12", "บทที่ 299", "ไม่มีคำนี้"]) search(big, q, { limit: 50 });
    const per = (performance.now() - start) / 5;
    assert.ok(per < 300, `took ${per.toFixed(1)} ms per search`);
  });
});

describe("highlighting", () => {
  it("marks every match in the original text", () => {
    assert.deepEqual(highlightRanges("Design and design", ["design"]), [
      [0, 6],
      [11, 17],
    ]);
  });

  it("maps folded matches back to accented and Thai text", () => {
    assert.deepEqual(highlightRanges("Café menu", ["cafe"]), [[0, 4]]);
    const s = "พรุ่งนี้ ส่งงาน SE";
    const [r] = highlightRanges(s, ["ส่งงาน"]);
    assert.equal(s.slice(r[0], r[1]), "ส่งงาน");
  });

  it("merges overlapping matches", () => {
    assert.deepEqual(highlightRanges("abcdef", ["abc", "cde"]), [[0, 5]]);
  });

  it("cuts a one-line snippet around the first match", () => {
    const text = `${"intro ".repeat(40)}\nthe important design note\n${"outro ".repeat(40)}`;
    const s = snippet(text, ["design"], 60);
    assert.ok(s.text.startsWith("…"));
    assert.ok(!s.text.includes("\n"));
    const [r] = s.ranges;
    assert.equal(s.text.slice(r[0], r[1]), "design");
  });

  it("falls back to the start of the text when nothing matches", () => {
    assert.deepEqual(snippet("short text", ["zzz"]), { text: "short text", ranges: [] });
  });
});
