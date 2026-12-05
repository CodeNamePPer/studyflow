// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeEntityDiffs,
  diffChecklists,
  getEntityParentId,
  getEntitySubtype,
  getEntityTitle,
  HISTORY_TITLE_MAX,
  truncateTitle,
} from "./index.ts";
import type { ChecklistItem, Note, Semester, StudyEvent, TaskNode, Universe } from "../types.ts";

const T0 = "2026-12-01T10:00:00.000Z";

function makeTask(overrides: Partial<TaskNode> = {}): TaskNode {
  return {
    id: "t1",
    universeId: "u1",
    kind: "task",
    taskType: "task",
    title: "Write lab report",
    icon: "file-text",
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
    position: { x: 100, y: 200 },
    collapsed: false,
    gcalEventId: null,
    source: null,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeUniverse(overrides: Partial<Universe> = {}): Universe {
  return {
    id: "u1",
    type: "subject",
    name: "Software Engineering",
    description: "Core SE course",
    icon: "book-open",
    color: "#2563eb",
    code: "SE101",
    teacher: "Dr. Ada",
    room: "B304",
    semesterId: "sem1",
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    format: "text",
    spaceId: "u1",
    kind: "lecture",
    title: "Week 1 Lecture",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Intro to testing" }] }],
    plainText: "Intro to testing",
    cover: null,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeSemester(overrides: Partial<Semester> = {}): Semester {
  return {
    id: "sem1",
    name: "1/2569",
    startsOn: "2026-08-01",
    endsOn: "2026-12-20",
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<StudyEvent> = {}): StudyEvent {
  return {
    id: "ev1",
    spaceId: "u1",
    kind: "class",
    title: "Lecture",
    weekday: 1,
    date: null,
    startTime: "09:00",
    endTime: "12:00",
    location: "Room 401",
    notes: "",
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

describe("entity helpers", () => {
  it("truncates titles cleanly to HISTORY_TITLE_MAX", () => {
    const long = `   ${"a".repeat(250)}   `;
    const out = truncateTitle(long);
    assert.equal(out.length, HISTORY_TITLE_MAX);
    assert.equal(out, "a".repeat(HISTORY_TITLE_MAX));
  });

  it("extracts titles, parents, and subtypes across all 5 entity types", () => {
    const task = makeTask({ taskType: "assignment", universeId: "u1" });
    assert.equal(getEntityTitle("task", task), "Write lab report");
    assert.equal(getEntityParentId("task", task), "u1");
    assert.equal(getEntitySubtype("task", task), "assignment");

    const uni = makeUniverse({ type: "project", semesterId: null });
    assert.equal(getEntityTitle("universe", uni), "Software Engineering");
    assert.equal(getEntityParentId("universe", uni), null);
    assert.equal(getEntitySubtype("universe", uni), "project");

    const note = makeNote({ format: "notebook", spaceId: "u2" });
    assert.equal(getEntityTitle("note", note), "Week 1 Lecture");
    assert.equal(getEntityParentId("note", note), "u2");
    assert.equal(getEntitySubtype("note", note), "notebook");

    const defaultTextNote = makeNote({ format: undefined });
    assert.equal(getEntitySubtype("note", defaultTextNote), "text");

    const sem = makeSemester();
    assert.equal(getEntityTitle("semester", sem), "1/2569");
    assert.equal(getEntityParentId("semester", sem), null);
    assert.equal(getEntitySubtype("semester", sem), undefined);

    const untitledExam = makeEvent({ kind: "exam", title: "", spaceId: "u1" });
    assert.equal(getEntityTitle("event", untitledExam), "Exam");
    assert.equal(getEntityParentId("event", untitledExam), "u1");
    assert.equal(getEntitySubtype("event", untitledExam), "exam");

    const untitledClass = makeEvent({ kind: "class", title: "" });
    assert.equal(getEntityTitle("event", untitledClass), "Class");

    assert.equal(getEntityTitle("task", null), "");
    assert.equal(getEntityParentId("task", null), null);
    assert.equal(getEntitySubtype("task", null), undefined);
  });
});

describe("diffChecklists", () => {
  it("detects added, removed, toggled, and renamed items accurately", () => {
    const before: ChecklistItem[] = [
      { id: "c1", text: "Outline", done: false },
      { id: "c2", text: "Draft", done: false },
      { id: "c3", text: "Old step", done: true },
    ];
    const after: ChecklistItem[] = [
      { id: "c1", text: "Outline", done: true }, // toggled
      { id: "c2", text: "Final draft", done: true }, // renamed AND toggled
      { id: "c4", text: "Proofread", done: false }, // added
    ];

    const diffs = diffChecklists(before, after);
    assert.deepEqual(
      diffs.map((d) => ({ id: d.id, kind: d.kind })),
      [
        { id: "c1", kind: "toggled" },
        { id: "c2", kind: "renamed" },
        { id: "c2", kind: "toggled" },
        { id: "c3", kind: "removed" },
        { id: "c4", kind: "added" },
      ],
    );

    const renamed = diffs.find((d) => d.id === "c2" && d.kind === "renamed");
    assert.equal(renamed?.beforeText, "Draft");
    assert.equal(renamed?.afterText, "Final draft");

    const toggled = diffs.find((d) => d.id === "c1" && d.kind === "toggled");
    assert.equal(toggled?.beforeDone, false);
    assert.equal(toggled?.afterDone, true);
  });

  it("returns empty array for identical or null/empty checklists", () => {
    assert.deepEqual(diffChecklists(null, undefined), []);
    assert.deepEqual(diffChecklists([], []), []);
    const items: ChecklistItem[] = [{ id: "c1", text: "Step", done: false }];
    assert.deepEqual(diffChecklists(items, [{ id: "c1", text: "Step", done: false }]), []);
  });
});

describe("computeEntityDiffs: task", () => {
  it("returns empty array for no-op updates or non-user fields (position, updatedAt)", () => {
    const a = makeTask();
    const b = makeTask({
      position: { x: 999, y: 888 },
      updatedAt: "2026-12-02T00:00:00.000Z",
      gcalEventId: "gcal_123",
    });
    assert.deepEqual(computeEntityDiffs("task", a, b), []);
    assert.deepEqual(computeEntityDiffs("task", null, null), []);
  });

  it("diffs status, dates/times, title, priority, estimate, universeId, links, collapsed, and checklist", () => {
    const before = makeTask({
      title: "Draft report",
      status: "todo",
      priority: 3,
      universeId: null,
      date: null,
      startTime: null,
      endTime: null,
      estimateMin: 30,
      checklist: [{ id: "c1", text: "Read paper", done: false }],
      links: [],
      collapsed: false,
    });
    const after = makeTask({
      title: "Submit report",
      status: "doing",
      priority: 1,
      universeId: "u1",
      date: "2026-12-10",
      startTime: "14:00",
      endTime: "16:00",
      estimateMin: null,
      checklist: [
        { id: "c1", text: "Read paper", done: true },
        { id: "c2", text: "Export PDF", done: false },
      ],
      links: [{ id: "l1", url: "https://example.com", kind: "link", title: "Spec" }],
      collapsed: true,
    });

    const diffs = computeEntityDiffs("task", before, after);
    const byField = new Map(diffs.map((d) => [d.field, d]));

    assert.equal(byField.get("title")?.kind, "changed");
    assert.equal(byField.get("title")?.before, "Draft report");
    assert.equal(byField.get("title")?.after, "Submit report");

    assert.equal(byField.get("status")?.kind, "changed");
    assert.equal(byField.get("status")?.before, "todo");
    assert.equal(byField.get("status")?.after, "doing");

    assert.equal(byField.get("priority")?.before, 3);
    assert.equal(byField.get("priority")?.after, 1);

    assert.equal(byField.get("universeId")?.kind, "added");
    assert.equal(byField.get("date")?.kind, "added");
    assert.equal(byField.get("date")?.after, "2026-12-10");
    assert.equal(byField.get("startTime")?.kind, "added");
    assert.equal(byField.get("endTime")?.kind, "added");
    assert.equal(byField.get("estimateMin")?.kind, "removed");
    assert.equal(byField.get("links")?.kind, "added");
    assert.equal(byField.get("collapsed")?.before, false);
    assert.equal(byField.get("collapsed")?.after, true);

    const cl = byField.get("checklist");
    assert.ok(cl);
    assert.equal(cl.kind, "changed");
    assert.equal(cl.checklistDiffs?.length, 2);
  });

  it("extracts BlockNote plain text and detects structural-only content changes", () => {
    const before = makeTask({
      content: [{ type: "paragraph", content: [{ type: "text", text: "Line 1" }] }],
    });
    const afterText = makeTask({
      content: [{ type: "paragraph", content: [{ type: "text", text: "Line 1 updated" }] }],
    });
    const d1 = computeEntityDiffs("task", before, afterText);
    assert.equal(d1.length, 1);
    assert.equal(d1[0].field, "content");
    assert.equal(d1[0].before, "Line 1");
    assert.equal(d1[0].after, "Line 1 updated");

    // Same plain text, different block type (heading vs paragraph)
    const afterFormatting = makeTask({
      content: [{ type: "heading", content: [{ type: "text", text: "Line 1" }] }],
    });
    const d2 = computeEntityDiffs("task", before, afterFormatting);
    assert.equal(d2.length, 1);
    assert.equal(d2[0].field, "content");
    assert.equal(d2[0].kind, "changed");
  });

  it("computes create (before=null) and delete (after=null) diffs cleanly", () => {
    const task = makeTask({ title: "New Task", date: "2026-12-12" });
    const createDiffs = computeEntityDiffs("task", null, task);
    assert.ok(createDiffs.some((d) => d.field === "title" && d.kind === "added" && d.after === "New Task"));
    assert.ok(createDiffs.some((d) => d.field === "date" && d.kind === "added" && d.after === "2026-12-12"));
    assert.ok(!createDiffs.some((d) => d.field === "collapsed"));

    const deleteDiffs = computeEntityDiffs("task", task, null);
    assert.ok(deleteDiffs.some((d) => d.field === "title" && d.kind === "removed" && d.before === "New Task"));
  });
});

describe("computeEntityDiffs: universe, note, semester, event", () => {
  it("diffs universe fields accurately", () => {
    const before = makeUniverse();
    const after = makeUniverse({
      name: "SE Lab",
      code: "SE102",
      room: "",
      semesterId: null,
    });
    const diffs = computeEntityDiffs("universe", before, after);
    assert.deepEqual(
      diffs.map((d) => [d.field, d.kind]),
      [
        ["name", "changed"],
        ["code", "changed"],
        ["room", "removed"],
        ["semesterId", "removed"],
      ],
    );
  });

  it("diffs note fields including stripped-content plainText fallback", () => {
    const before = makeNote({ content: undefined, plainText: "Old summary", cover: null });
    const after = makeNote({
      title: "Week 1 Revised",
      kind: "exam",
      content: [{ type: "paragraph", content: [{ type: "text", text: "New summary" }] }],
      plainText: "New summary",
      cover: "navy",
    });
    const diffs = computeEntityDiffs("note", before, after);
    const fields = diffs.map((d) => d.field);
    assert.deepEqual(fields, ["title", "kind", "cover", "content"]);
    assert.equal(diffs.find((d) => d.field === "content")?.before, "Old summary");
    assert.equal(diffs.find((d) => d.field === "content")?.after, "New summary");
  });

  it("diffs semester fields", () => {
    const before = makeSemester();
    const after = makeSemester({ name: "2/2569", startsOn: "2027-01-10", endsOn: "2027-05-01" });
    const diffs = computeEntityDiffs("semester", before, after);
    assert.deepEqual(
      diffs.map((d) => d.field),
      ["name", "startsOn", "endsOn"],
    );
  });

  it("diffs study event fields (class and exam)", () => {
    const before = makeEvent({ weekday: 1, startTime: "09:00", location: "Room 401" });
    const after = makeEvent({ weekday: 3, startTime: "10:00", location: "Room 502", notes: "Chapters 1-3" });
    const diffs = computeEntityDiffs("event", before, after);
    assert.deepEqual(
      diffs.map((d) => [d.field, d.kind]),
      [
        ["weekday", "changed"],
        ["startTime", "changed"],
        ["location", "changed"],
        ["notes", "added"],
      ],
    );
  });
});
