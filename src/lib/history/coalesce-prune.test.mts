// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canCoalesceEntry,
  COALESCE_WINDOW_MS,
  computeEntityDiffs,
  entryMatchesQuery,
  filterHistoryEntries,
  findPrunableEntryIds,
  getPruneCutoffIso,
  HISTORY_RETENTION_DAYS,
  isEntryExpired,
  mergeCoalescedEntry,
  partitionPrunableEntries,
  sortHistoryNewestFirst,
  type HistoryEntry,
} from "./index.ts";
import type { TaskNode } from "../types.ts";

const BASE_MS = Date.parse("2026-12-05T12:00:00.000Z");
const isoAt = (offsetMs: number) => new Date(BASE_MS + offsetMs).toISOString();

function makeTask(id: string, overrides: Partial<TaskNode> = {}): TaskNode {
  return {
    id,
    universeId: "u1",
    kind: "task",
    taskType: "task",
    title: "Task",
    icon: "check",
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
    createdAt: isoAt(-60_000),
    updatedAt: isoAt(0),
    ...overrides,
  };
}

function makeTaskUpdateEntry(
  id: string,
  before: TaskNode,
  after: TaskNode,
  offsetMs: number,
  extra: Partial<HistoryEntry<"task">> = {},
): HistoryEntry<"task"> {
  const ts = isoAt(offsetMs);
  return {
    id,
    timestamp: ts,
    updatedAt: ts,
    action: "update",
    entityType: "task",
    entityId: after.id,
    entityTitle: after.title,
    parentId: after.universeId,
    before,
    after,
    diffs: computeEntityDiffs("task", before, after),
    ...extra,
  };
}

describe("coalescing rapid consecutive edits", () => {
  it("coalesces consecutive updates to the same entity within COALESCE_WINDOW_MS (5000ms)", () => {
    const v1 = makeTask("t1", { title: "A" });
    const v2 = makeTask("t1", { title: "AB" });
    const v3 = makeTask("t1", { title: "ABC", status: "doing" });

    const e1 = makeTaskUpdateEntry("h1", v1, v2, 0);
    const e2 = makeTaskUpdateEntry("h2", v2, v3, COALESCE_WINDOW_MS); // exact boundary = inclusive

    assert.equal(canCoalesceEntry(e1, e2), true);
    const merged = mergeCoalescedEntry(e1, e2);
    assert.ok(merged);
    assert.equal(merged.id, "h1"); // preserves original id
    assert.equal(merged.before?.title, "A"); // preserves original before
    assert.equal(merged.after?.title, "ABC"); // takes latest after
    assert.equal(merged.after?.status, "doing");
    assert.equal(merged.timestamp, e2.timestamp);
    assert.equal(merged.metadata?.coalescedCount, 2);
    assert.deepEqual(
      merged.diffs.map((d) => d.field),
      ["title", "status"],
    );
  });

  it("does NOT coalesce outside the 5s window or with negative time delta", () => {
    const v1 = makeTask("t1", { title: "A" });
    const v2 = makeTask("t1", { title: "B" });
    const v3 = makeTask("t1", { title: "C" });

    const e1 = makeTaskUpdateEntry("h1", v1, v2, 0);
    const tooLate = makeTaskUpdateEntry("h2", v2, v3, COALESCE_WINDOW_MS + 1);
    const earlier = makeTaskUpdateEntry("h3", v2, v3, -100);

    assert.equal(canCoalesceEntry(e1, tooLate), false);
    assert.equal(canCoalesceEntry(e1, earlier), false);
  });

  it("never coalesces across different entities or non-update actions (create/delete/revert)", () => {
    const v1 = makeTask("t1", { title: "A" });
    const v2 = makeTask("t1", { title: "B" });
    const other = makeTask("t2", { title: "Other" });

    const upd = makeTaskUpdateEntry("h1", v1, v2, 0);
    const createEntry = makeTaskUpdateEntry("h0", v1, v2, 0, { action: "create", before: null });
    const deleteEntry = makeTaskUpdateEntry("hd", v2, v2, 500, { action: "delete", after: null });
    const revertEntry = makeTaskUpdateEntry("hr", v2, v1, 500, { action: "revert", revertedFromId: "h1" });
    const otherTaskUpd = makeTaskUpdateEntry("h2", other, { ...other, title: "Other 2" }, 500);

    assert.equal(canCoalesceEntry(undefined, upd), false);
    assert.equal(canCoalesceEntry(createEntry, makeTaskUpdateEntry("h2", v2, v1, 500)), false);
    assert.equal(canCoalesceEntry(upd, deleteEntry), false);
    assert.equal(canCoalesceEntry(upd, revertEntry), false);
    assert.equal(canCoalesceEntry(revertEntry, makeTaskUpdateEntry("h3", v1, v2, 800)), false);
    assert.equal(canCoalesceEntry(upd, otherTaskUpd), false);
  });

  it("returns null when rapid edits self-cancel back to original snapshot (A -> B -> A)", () => {
    const v1 = makeTask("t1", { title: "Original" });
    const v2 = makeTask("t1", { title: "Typo" });

    const e1 = makeTaskUpdateEntry("h1", v1, v2, 0);
    const e2 = makeTaskUpdateEntry("h2", v2, v1, 1200);

    assert.equal(canCoalesceEntry(e1, e2), true);
    assert.equal(mergeCoalescedEntry(e1, e2), null);
  });

  it("accumulates coalescedCount across 3+ consecutive edits", () => {
    const v1 = makeTask("t1", { title: "1" });
    const v2 = makeTask("t1", { title: "12" });
    const v3 = makeTask("t1", { title: "123" });
    const v4 = makeTask("t1", { title: "1234" });

    const e1 = makeTaskUpdateEntry("h1", v1, v2, 0);
    const m1 = mergeCoalescedEntry(e1, makeTaskUpdateEntry("h2", v2, v3, 1000))!;
    const m2 = mergeCoalescedEntry(m1, makeTaskUpdateEntry("h3", v3, v4, 2000))!;
    assert.equal(m2.metadata?.coalescedCount, 3);
    assert.equal(m2.before?.title, "1");
    assert.equal(m2.after?.title, "1234");
  });
});

describe("30-day auto-prune logic", () => {
  const DAY = 24 * 60 * 60 * 1000;

  it("computes exact 30-day cutoff ISO", () => {
    assert.equal(HISTORY_RETENTION_DAYS, 30);
    const cutoff = getPruneCutoffIso(BASE_MS);
    assert.equal(cutoff, new Date(BASE_MS - 30 * DAY).toISOString());
  });

  it("prunes entries strictly older than 30 days and keeps exact-boundary & newer entries", () => {
    const cutoffMs = BASE_MS - 30 * DAY;
    const expired1 = { id: "old1", timestamp: new Date(cutoffMs - 1).toISOString() };
    const expired2 = { id: "old2", timestamp: new Date(BASE_MS - 45 * DAY).toISOString() };
    const exactBoundary = { id: "edge", timestamp: new Date(cutoffMs).toISOString() };
    const fresh = { id: "fresh", timestamp: new Date(BASE_MS - 29 * DAY).toISOString() };
    const invalidTs = { id: "bad", timestamp: "not-a-date" };

    assert.equal(isEntryExpired(expired1, cutoffMs), true);
    assert.equal(isEntryExpired(exactBoundary, cutoffMs), false);
    assert.equal(isEntryExpired(fresh, cutoffMs), false);
    assert.equal(isEntryExpired(invalidTs, cutoffMs), false);

    const prunable = findPrunableEntryIds([expired1, exactBoundary, fresh, expired2, invalidTs], BASE_MS);
    assert.deepEqual(prunable, ["old1", "old2"]);
  });

  it("partitions HistoryEntry arrays cleanly into keep and pruneIds", () => {
    const t = makeTask("t1");
    const oldEntry = makeTaskUpdateEntry("h_old", t, { ...t, title: "Old" }, -31 * DAY);
    const newEntry = makeTaskUpdateEntry("h_new", t, { ...t, title: "New" }, -5 * DAY);
    const { keep, pruneIds } = partitionPrunableEntries([oldEntry, newEntry], BASE_MS);
    assert.deepEqual(
      keep.map((e) => e.id),
      ["h_new"],
    );
    assert.deepEqual(pruneIds, ["h_old"]);
  });
});

describe("filterHistoryEntries & search", () => {
  const t1 = makeTask("t1", { title: "ส่งการบ้านแคลคูลัส", universeId: "u_math" });
  const t1Done = makeTask("t1", {
    title: "ส่งการบ้านแคลคูลัส",
    universeId: "u_math",
    status: "done",
    checklist: [{ id: "c1", text: "ตรวจคำตอบ", done: true }],
  });

  const eCreate: HistoryEntry = {
    id: "h1",
    timestamp: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    action: "create",
    entityType: "task",
    entityId: "t1",
    entityTitle: t1.title,
    parentId: "u_math",
    before: null,
    after: t1,
    diffs: computeEntityDiffs("task", null, t1),
    metadata: { parentTitle: "Calculus 101" },
  };
  const eUpdate: HistoryEntry = {
    id: "h2",
    timestamp: "2026-12-03T10:00:00.000Z",
    updatedAt: "2026-12-03T10:00:00.000Z",
    action: "update",
    entityType: "task",
    entityId: "t1",
    entityTitle: t1Done.title,
    parentId: "u_math",
    before: t1,
    after: t1Done,
    diffs: computeEntityDiffs("task", t1, t1Done),
    metadata: { parentTitle: "Calculus 101" },
  };
  const eNoteDelete: HistoryEntry = {
    id: "h3",
    timestamp: "2026-12-04T15:00:00.000Z",
    updatedAt: "2026-12-04T15:00:00.000Z",
    action: "delete",
    entityType: "note",
    entityId: "n1",
    entityTitle: "Physics Midterm Summary",
    parentId: "u_phys",
    before: null,
    after: null,
    diffs: [],
    metadata: { subtype: "lecture", parentTitle: "Physics" },
  };

  const all = [eCreate, eNoteDelete, eUpdate];

  it("sorts newest first with deterministic id tie-break", () => {
    const sorted = sortHistoryNewestFirst(all);
    assert.deepEqual(
      sorted.map((e) => e.id),
      ["h3", "h2", "h1"],
    );
  });

  it("filters by entityTypes, actions, entityId, parentId, and date range", () => {
    assert.deepEqual(
      filterHistoryEntries(all, { entityTypes: ["note"] }).map((e) => e.id),
      ["h3"],
    );
    assert.deepEqual(
      filterHistoryEntries(all, { actions: ["create", "delete"] }).map((e) => e.id),
      ["h3", "h1"],
    );
    assert.deepEqual(
      filterHistoryEntries(all, { entityId: "t1" }).map((e) => e.id),
      ["h2", "h1"],
    );
    assert.deepEqual(
      filterHistoryEntries(all, { parentId: "u_phys" }).map((e) => e.id),
      ["h3"],
    );
    assert.deepEqual(
      filterHistoryEntries(all, {
        fromIso: "2026-12-02T00:00:00.000Z",
        toIso: "2026-12-04T00:00:00.000Z",
      }).map((e) => e.id),
      ["h2"],
    );
  });

  it("supports multi-word, case-insensitive, Thai + English search across title, parent, and diff values", () => {
    assert.equal(entryMatchesQuery(eUpdate, "แคลคูลัส ตรวจคำตอบ"), true);
    assert.equal(entryMatchesQuery(eUpdate, "calculus done"), true);
    assert.equal(entryMatchesQuery(eNoteDelete, "PHYSICS midterm"), true);
    assert.equal(entryMatchesQuery(eNoteDelete, "physics chemistry"), false);
    assert.deepEqual(
      filterHistoryEntries(all, { query: "ตรวจคำตอบ" }).map((e) => e.id),
      ["h2"],
    );
  });
});
