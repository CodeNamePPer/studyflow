// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TaskEdge, TaskNode } from "./types.ts";
import { freeMinutes, rankDoFirst } from "./planning.ts";

const T = "2026-11-01T00:00:00.000Z";
let seq = 0;
const task = (p: Partial<TaskNode> = {}): TaskNode => ({
  id: p.id ?? `t${++seq}`,
  universeId: "p1",
  kind: "task",
  taskType: "task",
  title: p.title ?? "task",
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
});
const edge = (source: string, target: string, kind: TaskEdge["kind"] = "flow"): TaskEdge => ({
  id: `${source}-${target}`,
  universeId: "p1",
  source,
  target,
  kind,
  createdAt: T,
});

const today = "2026-11-29";
const opts = (extra: Partial<Parameters<typeof rankDoFirst>[1]> = {}) => ({ today, nowTime: "10:00", blocked: new Set<string>(), edges: [], ...extra });

describe("rankDoFirst", () => {
  it("puts overdue before today before tomorrow", () => {
    const list = [task({ id: "tom", date: "2026-11-30" }), task({ id: "late", date: "2026-11-27" }), task({ id: "now", date: today })];
    assert.deepEqual(rankDoFirst(list, opts()).map((r) => r.node.id), ["late", "now", "tom"]);
  });

  it("gives every pick at least one reason", () => {
    const ranked = rankDoFirst([task({ date: "2026-11-27" }), task({ date: today, startTime: "14:00" }), task({ status: "doing" })], opts());
    assert.equal(ranked.length, 3);
    for (const r of ranked) assert.ok(r.reasons.length > 0);
    assert.deepEqual(ranked[0].reasons, [{ kind: "overdue", date: "2026-11-27" }]);
    assert.deepEqual(ranked[1].reasons, [{ kind: "dueToday", time: "14:00" }]);
  });

  it("a time that already passed today counts as overdue", () => {
    const [r] = rankDoFirst([task({ date: today, startTime: "08:00", endTime: "09:00" })], opts());
    assert.deepEqual(r.reasons, [{ kind: "overdueToday", time: "09:00" }]);
  });

  it("an urgent task due tomorrow beats a plain one due today", () => {
    const ranked = rankDoFirst([task({ id: "plain", date: today }), task({ id: "urgent", date: "2026-11-30", priority: 1 })], opts());
    assert.equal(ranked[0].node.id, "urgent");
    assert.deepEqual(ranked[0].reasons[0], { kind: "priority", level: 1 });
  });

  it("never shows blocked or done tasks, or the Main node", () => {
    const list = [task({ id: "b", date: today }), task({ id: "d", date: today, status: "done" }), task({ id: "m", kind: "main", date: today })];
    assert.deepEqual(rankDoFirst(list, opts({ blocked: new Set(["b"]) })), []);
  });

  it("skips tasks with nothing pressing about them", () => {
    assert.deepEqual(rankDoFirst([task(), task({ date: "2026-12-31" }), task({ priority: 4 })], opts()), []);
  });

  it("adds a bonus for work it unlocks, and says so", () => {
    const a = task({ id: "a", date: "2026-12-05" });
    const b = task({ id: "b", date: "2026-12-05" });
    const kid1 = task({ id: "k1" });
    const kid2 = task({ id: "k2" });
    const doneKid = task({ id: "k3", status: "done" });
    const edges = [edge("a", "k1"), edge("a", "k2"), edge("a", "k3"), edge("b", "k1", "group")];
    const ranked = rankDoFirst([a, b, kid1, kid2, doneKid], opts({ edges, blocked: new Set(["k1", "k2"]) }));
    assert.equal(ranked[0].node.id, "a");
    assert.deepEqual(ranked[0].reasons.at(-1), { kind: "unlocks", n: 2 });
    assert.ok(!ranked[1].reasons.some((r) => r.kind === "unlocks"));
  });

  it("returns at most three by default", () => {
    const list = Array.from({ length: 6 }, () => task({ date: today }));
    assert.equal(rankDoFirst(list, opts()).length, 3);
    assert.equal(rankDoFirst(list, opts({ limit: 5 })).length, 5);
  });

  it("caps how much lateness counts", () => {
    const [a, b] = rankDoFirst([task({ date: "2026-10-01" }), task({ date: "2026-11-01" })], opts());
    assert.equal(a.score, 140);
    assert.equal(b.score, 140);
  });
});

describe("freeMinutes", () => {
  const day = { dayStart: "08:00", dayEnd: "18:00" };
  it("whole working day when nothing is booked", () => assert.equal(freeMinutes({ ...day, nowTime: "07:00", busy: [] }), 600));
  it("only what's left after now", () => assert.equal(freeMinutes({ ...day, nowTime: "16:30", busy: [] }), 90));
  it("nothing after the day ends", () => assert.equal(freeMinutes({ ...day, nowTime: "19:00", busy: [] }), 0));
  it("subtracts busy blocks and counts overlaps once", () => {
    const busy = [
      { start: "09:00", end: "11:00" },
      { start: "10:00", end: "12:00" },
      { start: "13:00", end: "14:00" },
    ];
    assert.equal(freeMinutes({ ...day, nowTime: "08:00", busy }), 600 - 180 - 60);
  });
  it("ignores the parts of blocks outside the window", () => {
    const busy = [
      { start: "06:00", end: "09:00" },
      { start: "17:30", end: "20:00" },
      { start: "10:00", end: "11:00" },
    ];
    assert.equal(freeMinutes({ ...day, nowTime: "10:30", busy }), 450 - 30 - 30);
  });
});
