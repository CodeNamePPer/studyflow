// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Semester, StudyEvent, TaskNode, Universe } from "./types.ts";
import { agendaDays, calendarItems, INBOX_KEY, taskKind, visibleItems, visibleTasks } from "./calendar.ts";

const T = "2026-11-01T00:00:00.000Z";
const space = (id: string, type: Universe["type"], extra: Partial<Universe> = {}): Universe => ({
  id,
  type,
  name: `${id} name`,
  description: "",
  icon: "book-open",
  color: "#123456",
  code: "",
  teacher: "",
  room: "R1",
  semesterId: null,
  createdAt: T,
  updatedAt: T,
  ...extra,
});
const ev = (p: Partial<StudyEvent> & Pick<StudyEvent, "id" | "spaceId" | "kind">): StudyEvent => ({
  title: "",
  weekday: null,
  date: null,
  startTime: null,
  endTime: null,
  location: "",
  notes: "",
  createdAt: T,
  updatedAt: T,
  ...p,
});
const task = (p: Partial<TaskNode>): TaskNode =>
  ({
    id: "t",
    universeId: null,
    kind: "task",
    taskType: "task",
    title: "t",
    icon: "list-todo",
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
    createdAt: T,
    updatedAt: T,
    ...p,
  }) as TaskNode;

const universes = { se: space("se", "subject", { code: "SE101", semesterId: "s1" }), p: space("p", "project") };
const semesters: Record<string, Semester> = { s1: { id: "s1", name: "1/2569", startsOn: "2026-11-01", endsOn: "2026-11-30", createdAt: T, updatedAt: T } };
// 2026-11-30 is a Monday (weekday 1); 2026-12-07 is the Monday after the semester ends
const events = [
  ev({ id: "c1", spaceId: "se", kind: "class", weekday: 1, startTime: "09:00", endTime: "12:00" }),
  ev({ id: "x1", spaceId: "se", kind: "exam", date: "2026-12-01", title: "Midterm", location: "Hall" }),
  ev({ id: "x2", spaceId: "gone", kind: "exam", date: "2026-12-01" }),
];

describe("calendarItems", () => {
  const dates = ["2026-11-30", "2026-12-01", "2026-12-07"];
  const items = calendarItems(dates, events, universes, semesters);

  it("repeats a class on its weekday, only inside the semester", () => {
    const classes = items.filter((i) => i.kind === "class");
    assert.deepEqual(classes.map((i) => i.id), ["c1@2026-11-30"]);
    assert.equal(classes[0].title, "SE101");
    assert.equal(classes[0].location, "R1");
  });

  it("adds exams of existing subjects, titled with the code", () => {
    const exams = items.filter((i) => i.kind === "exam");
    assert.deepEqual(exams.map((i) => [i.id, i.title, i.location]), [["x1", "SE101 · Midterm", "Hall"]]);
  });
});

describe("filters", () => {
  const tasks = [
    task({ id: "inbox", date: "2026-11-30" }),
    task({ id: "proj", universeId: "p", date: "2026-11-30" }),
    task({ id: "g", universeId: "p", date: "2026-11-30", source: { type: "gcal", id: "e" } }),
    task({ id: "nodate", universeId: "p" }),
    task({ id: "main", universeId: "p", kind: "main", date: "2026-11-30" }),
  ];
  const items = calendarItems(["2026-11-30", "2026-12-01"], events, universes, semesters);

  it("shows dated tasks only, never the Main node", () =>
    assert.deepEqual(visibleTasks(tasks, { hiddenSpaces: [], hiddenKinds: [] }).map((n) => n.id), ["inbox", "proj", "g"]));
  it("Google tasks are their own kind", () => {
    assert.equal(taskKind(tasks[2]), "google");
    assert.deepEqual(visibleTasks(tasks, { hiddenSpaces: [], hiddenKinds: ["google"] }).map((n) => n.id), ["inbox", "proj"]);
  });
  it("hides a space, or the Inbox", () => {
    assert.deepEqual(visibleTasks(tasks, { hiddenSpaces: ["p"], hiddenKinds: [] }).map((n) => n.id), ["inbox"]);
    assert.deepEqual(visibleTasks(tasks, { hiddenSpaces: [INBOX_KEY], hiddenKinds: [] }).map((n) => n.id), ["proj", "g"]);
  });
  it("hides classes, exams or a subject", () => {
    assert.deepEqual(visibleItems(items, { hiddenSpaces: [], hiddenKinds: ["class"] }).map((i) => i.kind), ["exam"]);
    assert.deepEqual(visibleItems(items, { hiddenSpaces: ["se"], hiddenKinds: [] }), []);
  });
});

describe("agendaDays", () => {
  it("groups by day, skips empty days, all-day first then by time", () => {
    const tasks = [
      task({ id: "late", date: "2026-11-30", startTime: "15:00" }),
      task({ id: "due", date: "2026-11-30" }),
      task({ id: "next", date: "2026-12-02", startTime: "08:00" }),
    ];
    const items = calendarItems(["2026-11-30"], events, universes, semesters);
    const days = agendaDays(["2026-11-30", "2026-12-01", "2026-12-02"], tasks, items);
    assert.deepEqual(
      days.map((d) => [d.date, d.entries.map((e) => e.key)]),
      [
        ["2026-11-30", ["due", "c1@2026-11-30", "late"]],
        ["2026-12-02", ["next"]],
      ],
    );
  });
});
