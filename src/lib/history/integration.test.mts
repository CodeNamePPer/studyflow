// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createHistoryController,
  fromHistoryRow,
  HISTORY_TITLE_MAX,
  normalizeHistoryEntry,
  toHistoryRow,
  type HistoryEntry,
  type HistoryRepoPort,
  type LiveEntityState,
  type RevertPlan,
} from "./index.ts";
import type { Note, NoteTaskLink, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "../types.ts";

class InMemoryRepo implements HistoryRepoPort {
  semesters = new Map<string, Semester>();
  universes = new Map<string, Universe>();
  nodes = new Map<string, TaskNode>();
  edges = new Map<string, TaskEdge>();
  events = new Map<string, StudyEvent>();
  notes = new Map<string, Note>();
  noteLinks = new Map<string, NoteTaskLink>();
  history = new Map<string, HistoryEntry>();

  callLog: string[] = [];
  failNextPutHistory = false;

  async listHistory(limit?: number): Promise<HistoryEntry[]> {
    const all = [...this.history.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return limit && limit > 0 ? all.slice(0, limit) : all;
  }
  async putHistoryEntry(entry: HistoryEntry): Promise<void> {
    this.callLog.push(`putHistory:${entry.entityType}:${entry.action}:${entry.entityId}`);
    if (this.failNextPutHistory) {
      this.failNextPutHistory = false;
      throw new Error("Simulated persistence failure");
    }
    this.history.set(entry.id, structuredClone(entry));
  }
  async deleteHistoryEntries(ids: string[]): Promise<void> {
    this.callLog.push(`deleteHistory:${ids.join(",")}`);
    for (const id of ids) this.history.delete(id);
  }
  async pruneHistoryBefore(cutoffIso: string): Promise<string[]> {
    this.callLog.push(`pruneHistoryBefore:${cutoffIso}`);
    const removed: string[] = [];
    for (const [id, entry] of this.history) {
      if (entry.timestamp < cutoffIso) {
        this.history.delete(id);
        removed.push(id);
      }
    }
    return removed;
  }

  async putSemester(semester: Semester): Promise<void> {
    this.callLog.push(`putSemester:${semester.id}`);
    this.semesters.set(semester.id, structuredClone(semester));
  }
  async deleteSemester(id: string): Promise<void> {
    this.callLog.push(`deleteSemester:${id}`);
    this.semesters.delete(id);
  }
  async putUniverse(universe: Universe): Promise<void> {
    this.callLog.push(`putUniverse:${universe.id}`);
    this.universes.set(universe.id, structuredClone(universe));
  }
  async deleteUniverse(id: string): Promise<void> {
    this.callLog.push(`deleteUniverse:${id}`);
    this.universes.delete(id);
  }
  async putNodes(nodes: TaskNode[]): Promise<void> {
    this.callLog.push(`putNodes:${nodes.map((n) => n.id).join(",")}`);
    for (const n of nodes) this.nodes.set(n.id, structuredClone(n));
  }
  async deleteNodes(ids: string[]): Promise<void> {
    this.callLog.push(`deleteNodes:${ids.join(",")}`);
    for (const id of ids) this.nodes.delete(id);
  }
  async putEdges(edges: TaskEdge[]): Promise<void> {
    this.callLog.push(`putEdges:${edges.map((e) => e.id).join(",")}`);
    for (const e of edges) this.edges.set(e.id, structuredClone(e));
  }
  async putEvents(events: StudyEvent[]): Promise<void> {
    this.callLog.push(`putEvents:${events.map((e) => e.id).join(",")}`);
    for (const e of events) this.events.set(e.id, structuredClone(e));
  }
  async deleteEvents(ids: string[]): Promise<void> {
    this.callLog.push(`deleteEvents:${ids.join(",")}`);
    for (const id of ids) this.events.delete(id);
  }
  async getNote(id: string): Promise<Note | undefined> {
    const n = this.notes.get(id);
    return n ? structuredClone(n) : undefined;
  }
  async putNotes(notes: Note[]): Promise<void> {
    this.callLog.push(`putNotes:${notes.map((n) => n.id).join(",")}`);
    for (const n of notes) this.notes.set(n.id, structuredClone(n));
  }
  async deleteNotes(ids: string[]): Promise<void> {
    this.callLog.push(`deleteNotes:${ids.join(",")}`);
    for (const id of ids) this.notes.delete(id);
  }
  async putNoteLinks(links: NoteTaskLink[]): Promise<void> {
    this.callLog.push(`putNoteLinks:${links.map((l) => l.id).join(",")}`);
    for (const l of links) this.noteLinks.set(l.id, structuredClone(l));
  }
}

function createHarness(startMs = Date.parse("2026-12-05T12:00:00.000Z")) {
  let clockMs = startMs;
  let idSeq = 0;
  const repo = new InMemoryRepo();
  const state: LiveEntityState & { history: HistoryEntry[] } = {
    universes: {},
    nodes: {},
    edges: {},
    semesters: {},
    events: {},
    notes: {},
    noteLinks: {},
    history: [],
  };

  const applyRevertMutations = (plan: RevertPlan) => {
    const { mutations } = plan;
    for (const s of mutations.putSemesters) state.semesters[s.id] = s;
    for (const u of mutations.putUniverses) state.universes[u.id] = u;
    for (const n of mutations.putNodes) state.nodes[n.id] = n;
    for (const e of mutations.putEdges) state.edges[e.id] = e;
    for (const ev of mutations.putEvents) state.events[ev.id] = ev;
    for (const nt of mutations.putNotes) state.notes[nt.id] = { ...nt, content: undefined };
    for (const l of mutations.putNoteLinks) state.noteLinks[l.id] = l;
    for (const id of mutations.deleteSemesters) delete state.semesters[id];
    for (const id of mutations.deleteUniverses) {
      delete state.universes[id];
      for (const [k, n] of Object.entries(state.nodes)) if (n.universeId === id) delete state.nodes[k];
    }
    for (const id of mutations.deleteNodes) delete state.nodes[id];
    for (const id of mutations.deleteEvents) delete state.events[id];
    for (const id of mutations.deleteNotes) delete state.notes[id];
  };

  const errors: unknown[] = [];
  const controller = createHistoryController({
    repo: () => repo,
    getState: () => state,
    setHistory: (history) => {
      state.history = history;
    },
    applyRevertMutations,
    now: () => new Date(clockMs).toISOString(),
    id: () => `id_${++idSeq}`,
    onError: (err) => errors.push(err),
  });

  return {
    repo,
    state,
    controller,
    errors,
    advanceMs: (ms: number) => {
      clockMs += ms;
    },
    nowIso: () => new Date(clockMs).toISOString(),
  };
}

function makeTask(id: string, overrides: Partial<TaskNode> = {}): TaskNode {
  const ts = "2026-12-05T12:00:00.000Z";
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
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeUniverse(id: string, overrides: Partial<Universe> = {}): Universe {
  const ts = "2026-12-05T12:00:00.000Z";
  return {
    id,
    type: "project",
    name: "Project Alpha",
    description: "",
    icon: "rocket",
    color: "#111111",
    code: "",
    teacher: "",
    room: "",
    semesterId: null,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe("codec: normalizeHistoryEntry, toHistoryRow, fromHistoryRow", () => {
  it("round-trips a HistoryEntry through Supabase row format and enforces 200-char title limit", () => {
    const t = makeTask("t1", { title: "x".repeat(250) });
    const entry: HistoryEntry<"task"> = {
      id: "h1",
      timestamp: "2026-12-05T10:00:00.000Z",
      updatedAt: "2026-12-05T10:00:05.000Z",
      action: "revert",
      entityType: "task",
      entityId: "t1",
      entityTitle: "x".repeat(250),
      parentId: "u1",
      before: null,
      after: t,
      diffs: [
        {
          field: "checklist",
          kind: "added",
          before: [],
          after: [{ id: "c1", text: "Do it", done: false }],
          checklistDiffs: [{ id: "c1", text: "Do it", kind: "added", afterText: "Do it", afterDone: false }],
        },
      ],
      revertedFromId: "h0",
      metadata: { subtype: "task", parentTitle: "Project Alpha", coalescedCount: 2 },
    };

    const row = toHistoryRow(entry);
    assert.equal(typeof row.entity_title, "string");
    assert.equal((row.entity_title as string).length, HISTORY_TITLE_MAX);
    assert.equal(row.reverted_from_id, "h0");

    const back = fromHistoryRow(row);
    assert.equal(back.id, entry.id);
    assert.equal(back.action, "revert");
    assert.equal(back.entityType, "task");
    assert.equal(back.entityTitle.length, HISTORY_TITLE_MAX);
    assert.equal(back.revertedFromId, "h0");
    assert.equal(back.diffs[0].checklistDiffs?.[0].text, "Do it");
    assert.equal(back.metadata?.coalescedCount, 2);
  });

  it("safely normalizes malformed/legacy records without throwing", () => {
    const out = normalizeHistoryEntry({
      id: "h_bad",
      action: "invalid",
      entityType: "invalid",
      entityId: "e1",
      timestamp: "bad",
      diffs: "not-an-array",
    });
    assert.equal(out.action, "update");
    assert.equal(out.entityType, "task");
    assert.deepEqual(out.diffs, []);
    assert.equal(out.before, null);
    assert.equal(out.after, null);
  });
});

describe("controller + repository integration", () => {
  it("records, coalesces rapid edits, and deletes self-cancelled A->B->A entries from both memory and repo", async () => {
    const h = createHarness();
    const uni = makeUniverse("u1");
    h.state.universes[uni.id] = uni;

    const v1 = makeTask("t1", { title: "Draft" });
    const v2 = makeTask("t1", { title: "Draft 2" });
    const v3 = makeTask("t1", { title: "Draft 3" });

    // No-op update is ignored
    const noop = await h.controller.record({ action: "update", entityType: "task", entityId: "t1", before: v1, after: v1 });
    assert.equal(noop, null);
    assert.equal(h.state.history.length, 0);

    // Edit 1 -> Edit 2 within 2s coalesces into 1 entry
    const e1 = await h.controller.record({ action: "update", entityType: "task", entityId: "t1", before: v1, after: v2 });
    assert.ok(e1);
    h.advanceMs(2_000);
    const e2 = await h.controller.record({ action: "update", entityType: "task", entityId: "t1", before: v2, after: v3 });
    assert.ok(e2);
    assert.equal(e2.id, e1.id);
    assert.equal(h.state.history.length, 1);
    assert.equal(h.repo.history.size, 1);
    assert.equal(h.state.history[0].metadata?.coalescedCount, 2);

    // Edit back to v1 within 2s self-cancels -> removed from memory AND repository
    h.advanceMs(2_000);
    const cancelled = await h.controller.record({ action: "update", entityType: "task", entityId: "t1", before: v3, after: v1 });
    assert.equal(cancelled, null);
    assert.equal(h.state.history.length, 0);
    assert.equal(h.repo.history.size, 0);
    assert.ok(h.repo.callLog.some((c) => c === `deleteHistory:${e1.id}`));
  });

  it("auto-prunes entries older than 30 days on loadAndPrune", async () => {
    const DAY = 24 * 60 * 60 * 1000;
    const nowMs = Date.parse("2026-12-05T12:00:00.000Z");
    const h = createHarness(nowMs);

    const oldEntry: HistoryEntry<"task"> = {
      id: "old_1",
      timestamp: new Date(nowMs - 31 * DAY).toISOString(),
      updatedAt: new Date(nowMs - 31 * DAY).toISOString(),
      action: "create",
      entityType: "task",
      entityId: "t_old",
      entityTitle: "Ancient",
      parentId: null,
      before: null,
      after: makeTask("t_old"),
      diffs: [],
    };
    const freshEntry: HistoryEntry<"task"> = {
      id: "fresh_1",
      timestamp: new Date(nowMs - 5 * DAY).toISOString(),
      updatedAt: new Date(nowMs - 5 * DAY).toISOString(),
      action: "create",
      entityType: "task",
      entityId: "t_fresh",
      entityTitle: "Recent",
      parentId: null,
      before: null,
      after: makeTask("t_fresh"),
      diffs: [],
    };
    await h.repo.putHistoryEntry(oldEntry);
    await h.repo.putHistoryEntry(freshEntry);

    const loaded = await h.controller.loadAndPrune();
    assert.deepEqual(
      loaded.map((e) => e.id),
      ["fresh_1"],
    );
    assert.equal(h.repo.history.has("old_1"), false);
    assert.equal(h.repo.history.has("fresh_1"), true);
  });

  it("persists deleted-parent restore in strict FK order (universe -> nodes -> history) and appends revert entries", async () => {
    const h = createHarness();
    const uni = makeUniverse("u1", { name: "Space 1" });
    const task = makeTask("t1", { universeId: "u1", title: "Task 1" });

    // Record task delete then universe delete
    await h.controller.record({ action: "delete", entityType: "task", entityId: "t1", before: task, after: null });
    h.advanceMs(10_000);
    await h.controller.record({ action: "delete", entityType: "universe", entityId: "u1", before: uni, after: null });
    h.advanceMs(10_000);

    const taskDelId = h.state.history.find((e) => e.entityId === "t1")!.id;
    h.repo.callLog = [];

    const res = await h.controller.revert(taskDelId, { parentStrategy: "restore_parent" });
    assert.equal(res.ok, true);
    assert.ok(res.revertEntryId);
    assert.ok(res.restoredParentEntryId);

    // Verify FK persistence order in repository
    const uniIdx = h.repo.callLog.findIndex((c) => c.startsWith("putUniverse:u1"));
    const nodesIdx = h.repo.callLog.findIndex((c) => c.startsWith("putNodes:"));
    const histIdx = h.repo.callLog.findIndex((c) => c.startsWith("putHistory:"));
    assert.ok(uniIdx >= 0 && nodesIdx > uniIdx && histIdx > nodesIdx, `Unexpected persist order: ${h.repo.callLog.join(" -> ")}`);

    // Live state restored and original history preserved (2 original + 2 new revert entries)
    assert.ok(h.state.universes["u1"]);
    assert.ok(h.state.nodes["t1"]);
    assert.equal(h.state.history.length, 4);
  });

  it("hydrates full note content from repo before reverting a note so revert entry preserves BlockNote content", async () => {
    const h = createHarness();
    const uni = makeUniverse("u1");
    h.state.universes[uni.id] = uni;

    const noteV1: Note = {
      id: "n1",
      format: "text",
      spaceId: "u1",
      kind: "lecture",
      title: "Lecture",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Version 1" }] }],
      plainText: "Version 1",
      createdAt: h.nowIso(),
      updatedAt: h.nowIso(),
    };
    const noteV2: Note = {
      ...noteV1,
      content: [{ type: "paragraph", content: [{ type: "text", text: "Version 2" }] }],
      plainText: "Version 2",
    };

    // Repo holds full content, store holds stripped metadata (matching useUniverseStore)
    await h.repo.putNotes([noteV2]);
    h.state.notes["n1"] = { ...noteV2, content: undefined };

    const upd = await h.controller.record({ action: "update", entityType: "note", entityId: "n1", before: noteV1, after: noteV2 });
    assert.ok(upd);

    h.advanceMs(10_000);
    const res = await h.controller.revert(upd.id);
    assert.equal(res.ok, true);

    const revEntry = h.state.history.find((e) => e.id === res.revertEntryId)!;
    // `before` snapshot on the new revert entry MUST preserve Version 2's BlockNote content (not undefined!)
    assert.deepEqual((revEntry.before as Note).content, noteV2.content);
    assert.deepEqual((await h.repo.getNote("n1"))?.content, noteV1.content);
  });

  it("leaves in-memory state untouched if repository persistence fails during revert (safe retry)", async () => {
    const h = createHarness();
    const uni = makeUniverse("u1");
    const v1 = makeTask("t1", { title: "Before" });
    const v2 = makeTask("t1", { title: "After" });
    h.state.universes[uni.id] = uni;
    h.state.nodes["t1"] = v2;

    const upd = await h.controller.record({ action: "update", entityType: "task", entityId: "t1", before: v1, after: v2 });
    assert.ok(upd);

    h.repo.failNextPutHistory = true;
    const res = await h.controller.revert(upd.id);
    assert.equal(res.ok, false);
    assert.equal(res.reason, "persist_failed");
    assert.equal(h.state.nodes["t1"].title, "After"); // UI state was NOT mutated
    assert.equal(h.state.history.length, 1);
  });
});
