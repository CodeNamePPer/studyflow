// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRevertPreview,
  computeEntityDiffs,
  computeRevertPlan,
  type HistoryEntry,
  type LiveEntityState,
} from "./index.ts";
import type { Note, NoteTaskLink, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "../types.ts";

const T0 = "2026-12-01T10:00:00.000Z";
const T1 = "2026-12-01T11:00:00.000Z";
const T2 = "2026-12-01T12:00:00.000Z";
const T3 = "2026-12-01T13:00:00.000Z";
const T4 = "2026-12-01T14:00:00.000Z";
const T5 = "2026-12-01T15:00:00.000Z";

function emptyLive(): LiveEntityState {
  return {
    universes: {},
    nodes: {},
    edges: {},
    semesters: {},
    events: {},
    notes: {},
    noteLinks: {},
  };
}

function makeSemester(id = "sem1", overrides: Partial<Semester> = {}): Semester {
  return {
    id,
    name: "1/2569",
    startsOn: "2026-08-01",
    endsOn: "2026-12-20",
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeUniverse(id = "u1", overrides: Partial<Universe> = {}): Universe {
  return {
    id,
    type: "subject",
    name: "SE101",
    description: "",
    icon: "book-open",
    color: "#2563eb",
    code: "SE101",
    teacher: "",
    room: "",
    semesterId: "sem1",
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeTask(id = "t1", overrides: Partial<TaskNode> = {}): TaskNode {
  return {
    id,
    universeId: "u1",
    kind: "task",
    taskType: "task",
    title: "Lab 1",
    icon: "check",
    color: "",
    shape: null,
    status: "todo",
    priority: 2,
    estimateMin: 45,
    checklist: [{ id: "c1", text: "Step A", done: false }],
    date: "2026-12-10",
    startTime: "09:00",
    endTime: "10:00",
    content: null,
    links: [],
    position: { x: 0, y: 0 },
    collapsed: false,
    gcalEventId: null,
    source: null,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeNote(id = "n1", overrides: Partial<Note> = {}): Note {
  return {
    id,
    format: "text",
    spaceId: "u1",
    kind: "lecture",
    title: "Lecture 1",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Body" }] }],
    plainText: "Body",
    cover: null,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function makeEvent(id = "ev1", overrides: Partial<StudyEvent> = {}): StudyEvent {
  return {
    id,
    spaceId: "u1",
    kind: "exam",
    title: "Midterm",
    weekday: null,
    date: "2026-12-15",
    startTime: "09:00",
    endTime: "12:00",
    location: "Hall A",
    notes: "Ch 1-4",
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

let seq = 0;
const deterministicDeps = (ts = T5) => ({
  id: () => `rev_${++seq}`,
  now: () => ts,
});

describe("revert: create / update / delete basics & non-destructive invariants", () => {
  it("reverting a create deletes the entity and appends a revert entry with before=live, after=null", () => {
    const uni = makeUniverse();
    const task = makeTask();
    const live: LiveEntityState = {
      ...emptyLive(),
      universes: { [uni.id]: uni },
      nodes: { [task.id]: task },
    };
    const createEntry: HistoryEntry<"task"> = {
      id: "h_create",
      timestamp: T0,
      updatedAt: T0,
      action: "create",
      entityType: "task",
      entityId: task.id,
      entityTitle: task.title,
      parentId: uni.id,
      before: null,
      after: task,
      diffs: computeEntityDiffs("task", null, task),
    };

    const preview = buildRevertPreview(createEntry, live, [createEntry]);
    assert.equal(preview.effect, "delete");
    assert.equal(preview.canRevert, true);
    assert.equal(preview.isNoOp, false);
    assert.ok(preview.warnings.some((w) => w.code === "will_delete_entity"));

    const plan = computeRevertPlan(createEntry, live, [createEntry], undefined, deterministicDeps(T1));
    assert.equal(plan.ok, true);
    assert.deepEqual(plan.mutations.deleteNodes, [task.id]);
    assert.equal(plan.newEntries.length, 1);
    const rev = plan.newEntries[0];
    assert.equal(rev.action, "revert");
    assert.equal(rev.revertedFromId, "h_create");
    assert.deepEqual(rev.before, task);
    assert.equal(rev.after, null);
  });

  it("guards Universe Main nodes from being deleted via task-level revert", () => {
    const uni = makeUniverse();
    const main = makeTask("m1", { kind: "main", title: uni.name });
    const live: LiveEntityState = {
      ...emptyLive(),
      universes: { [uni.id]: uni },
      nodes: { [main.id]: main },
    };
    const createEntry: HistoryEntry<"task"> = {
      id: "h_main",
      timestamp: T0,
      updatedAt: T0,
      action: "create",
      entityType: "task",
      entityId: main.id,
      entityTitle: main.title,
      parentId: uni.id,
      before: null,
      after: main,
      diffs: [],
    };
    const preview = buildRevertPreview(createEntry, live, [createEntry]);
    assert.equal(preview.canRevert, false);
    const plan = computeRevertPlan(createEntry, live, [createEntry]);
    assert.equal(plan.ok, false);
  });

  it("reverting an older update diffs against newer live state (v1 -> v2 -> v3, revert v1->v2 restores v1)", () => {
    const uni = makeUniverse();
    const v1 = makeTask("t1", { title: "v1", status: "todo" });
    const v2 = makeTask("t1", { title: "v2", status: "doing" });
    const v3 = makeTask("t1", { title: "v3", status: "done" });
    const live: LiveEntityState = {
      ...emptyLive(),
      universes: { [uni.id]: uni },
      nodes: { t1: v3 },
    };
    const h12: HistoryEntry<"task"> = {
      id: "h12",
      timestamp: T1,
      updatedAt: T1,
      action: "update",
      entityType: "task",
      entityId: "t1",
      entityTitle: "v2",
      parentId: uni.id,
      before: v1,
      after: v2,
      diffs: computeEntityDiffs("task", v1, v2),
    };

    const preview = buildRevertPreview(h12, live, [h12]);
    assert.equal(preview.effect, "update");
    assert.equal(preview.canRevert, true);
    // Diffs must compare live (v3) -> target (v1)
    assert.equal(preview.diffs.find((d) => d.field === "title")?.before, "v3");
    assert.equal(preview.diffs.find((d) => d.field === "title")?.after, "v1");
    assert.equal(preview.diffs.find((d) => d.field === "status")?.before, "done");
    assert.equal(preview.diffs.find((d) => d.field === "status")?.after, "todo");

    const plan = computeRevertPlan(h12, live, [h12], undefined, deterministicDeps(T3));
    assert.equal(plan.ok, true);
    assert.equal(plan.mutations.putNodes[0].title, "v1");
    assert.equal(plan.mutations.putNodes[0].updatedAt, T3); // fresh LWW timestamp
    assert.equal(plan.newEntries[0].revertedFromId, "h12");
  });

  it("detects noop when live state already matches target snapshot", () => {
    const uni = makeUniverse();
    const v1 = makeTask("t1", { title: "Same" });
    const v2 = makeTask("t1", { title: "Other" });
    const live: LiveEntityState = {
      ...emptyLive(),
      universes: { [uni.id]: uni },
      nodes: { t1: v1 },
    };
    const h: HistoryEntry<"task"> = {
      id: "h1",
      timestamp: T1,
      updatedAt: T1,
      action: "update",
      entityType: "task",
      entityId: "t1",
      entityTitle: "Other",
      parentId: uni.id,
      before: v1,
      after: v2,
      diffs: computeEntityDiffs("task", v1, v2),
    };

    const preview = buildRevertPreview(h, live, [h]);
    assert.equal(preview.effect, "noop");
    assert.equal(preview.isNoOp, true);
    assert.equal(preview.canRevert, false);
    assert.ok(preview.warnings.some((w) => w.code === "no_changes_needed"));

    const plan = computeRevertPlan(h, live, [h]);
    assert.equal(plan.ok, false);
    assert.equal(plan.reason, "no_changes_needed");
  });

  it("restoring a deleted task relinks only edges/noteLinks whose other endpoints still exist", () => {
    const uni = makeUniverse();
    const sibling = makeTask("t2", { title: "Sibling" });
    const deletedTask = makeTask("t1", { title: "Deleted" });
    const survivingNote = makeNote("n1");
    const edgeAlive: TaskEdge = { id: "e1", universeId: uni.id, source: "t2", target: "t1", createdAt: T0 };
    const edgeDead: TaskEdge = { id: "e2", universeId: uni.id, source: "t_gone", target: "t1", createdAt: T0 };
    const linkAlive: NoteTaskLink = { id: "n1_t1", noteId: "n1", taskId: "t1", createdAt: T0 };
    const linkDead: NoteTaskLink = { id: "n_gone_t1", noteId: "n_gone", taskId: "t1", createdAt: T0 };

    const live: LiveEntityState = {
      ...emptyLive(),
      universes: { [uni.id]: uni },
      nodes: { t2: sibling },
      notes: { n1: survivingNote },
    };
    const delEntry: HistoryEntry<"task"> = {
      id: "h_del",
      timestamp: T1,
      updatedAt: T1,
      action: "delete",
      entityType: "task",
      entityId: "t1",
      entityTitle: deletedTask.title,
      parentId: uni.id,
      before: deletedTask,
      after: null,
      diffs: computeEntityDiffs("task", deletedTask, null),
      metadata: { related: { edges: [edgeAlive, edgeDead], noteLinks: [linkAlive, linkDead] } },
    };

    const plan = computeRevertPlan(delEntry, live, [delEntry], undefined, deterministicDeps(T2));
    assert.equal(plan.ok, true);
    assert.equal(plan.mutations.putNodes.length, 1);
    assert.deepEqual(
      plan.mutations.putEdges.map((e) => e.id),
      ["e1"],
    );
    assert.deepEqual(
      plan.mutations.putNoteLinks.map((l) => l.id),
      ["n1_t1"],
    );
  });

  it("restoring a deleted universe restores its main node, cascade children, and reports affectedCount", () => {
    const sem = makeSemester();
    const uni = makeUniverse("u1", { semesterId: sem.id });
    const main = makeTask("m1", { universeId: uni.id, kind: "main", title: uni.name });
    const childTask = makeTask("t1", { universeId: uni.id });
    const childNote = makeNote("n1", { spaceId: uni.id });
    const childEvent = makeEvent("ev1", { spaceId: uni.id });
    const childEdge: TaskEdge = { id: "e1", universeId: uni.id, source: "m1", target: "t1", createdAt: T0 };
    const childLink: NoteTaskLink = { id: "n1_t1", noteId: "n1", taskId: "t1", createdAt: T0 };

    const live: LiveEntityState = { ...emptyLive(), semesters: { [sem.id]: sem } };
    const delUni: HistoryEntry<"universe"> = {
      id: "h_del_u1",
      timestamp: T1,
      updatedAt: T1,
      action: "delete",
      entityType: "universe",
      entityId: uni.id,
      entityTitle: uni.name,
      parentId: sem.id,
      before: uni,
      after: null,
      diffs: computeEntityDiffs("universe", uni, null),
      metadata: {
        related: {
          nodes: [main, childTask],
          edges: [childEdge],
          notes: [childNote],
          events: [childEvent],
          noteLinks: [childLink],
        },
      },
    };

    const preview = buildRevertPreview(delUni, live, [delUni]);
    assert.equal(preview.effect, "restore");
    const cascadeWarn = preview.warnings.find((w) => w.code === "will_restore_cascade_children");
    assert.equal(cascadeWarn?.affectedCount, 3); // excludes synthetic main node

    const plan = computeRevertPlan(delUni, live, [delUni], undefined, deterministicDeps(T2));
    assert.equal(plan.ok, true);
    assert.equal(plan.mutations.putUniverses.length, 1);
    assert.equal(plan.mutations.putNodes.length, 2); // main + childTask
    assert.equal(plan.mutations.putEdges.length, 1);
    assert.equal(plan.mutations.putNotes.length, 1);
    assert.equal(plan.mutations.putEvents.length, 1);
    assert.equal(plan.mutations.putNoteLinks.length, 1);
  });

  it("warns about partial_notebook_assets when restoring a deleted handwritten notebook", () => {
    const uni = makeUniverse();
    const nb = makeNote("nb1", { format: "notebook", spaceId: uni.id });
    const live: LiveEntityState = { ...emptyLive(), universes: { [uni.id]: uni } };
    const delNb: HistoryEntry<"note"> = {
      id: "h_del_nb",
      timestamp: T1,
      updatedAt: T1,
      action: "delete",
      entityType: "note",
      entityId: nb.id,
      entityTitle: nb.title,
      parentId: uni.id,
      before: nb,
      after: null,
      diffs: [],
    };
    const preview = buildRevertPreview(delNb, live, [delNb]);
    assert.ok(preview.warnings.some((w) => w.code === "partial_notebook_assets"));
  });
});

describe("revert: deleted-parent edge cases", () => {
  it("restoring a task whose parent universe was deleted offers restore_parent (default) and detach_to_inbox", () => {
    const uni = makeUniverse("u1", { name: "Algorithms", semesterId: null });
    const main = makeTask("m1", { universeId: "u1", kind: "main", title: "Algorithms" });
    const task = makeTask("t1", { universeId: "u1", title: "Graph Homework" });

    const delTask: HistoryEntry<"task"> = {
      id: "h_del_t1",
      timestamp: T1,
      updatedAt: T1,
      action: "delete",
      entityType: "task",
      entityId: "t1",
      entityTitle: task.title,
      parentId: "u1",
      before: task,
      after: null,
      diffs: [],
      metadata: { parentTitle: "Algorithms" },
    };
    const delUni: HistoryEntry<"universe"> = {
      id: "h_del_u1",
      timestamp: T2,
      updatedAt: T2,
      action: "delete",
      entityType: "universe",
      entityId: "u1",
      entityTitle: uni.name,
      parentId: null,
      before: uni,
      after: null,
      diffs: [],
      metadata: { related: { nodes: [main] } },
    };

    const live = emptyLive();
    const allHistory = [delUni, delTask];

    // Default / restore_parent strategy
    const previewRestore = buildRevertPreview(delTask, live, allHistory);
    assert.equal(previewRestore.canRevert, true);
    assert.deepEqual(previewRestore.availableParentStrategies, ["restore_parent", "detach_to_inbox"]);
    assert.equal(previewRestore.recommendedParentStrategy, "restore_parent");
    assert.equal(previewRestore.willRestoreParents?.[0].entityId, "u1");
    assert.ok(previewRestore.warnings.some((w) => w.code === "missing_parent_universe" && w.canRestoreParent === true));

    const planRestore = computeRevertPlan(delTask, live, allHistory, { parentStrategy: "restore_parent" }, deterministicDeps(T3));
    assert.equal(planRestore.ok, true);
    assert.equal(planRestore.mutations.putUniverses[0].id, "u1");
    assert.ok(planRestore.mutations.putNodes.some((n) => n.kind === "main" && n.universeId === "u1"));
    assert.ok(planRestore.mutations.putNodes.some((n) => n.id === "t1" && n.universeId === "u1"));
    assert.equal(planRestore.newEntries.length, 2); // parent revert entry + task revert entry
    assert.equal(planRestore.newEntries[0].entityType, "universe");
    assert.equal(planRestore.newEntries[1].entityType, "task");
    assert.equal(planRestore.newEntries[1].metadata?.restoredParentId, "u1");

    // Detach to Inbox strategy
    const previewDetach = buildRevertPreview(delTask, live, allHistory, { parentStrategy: "detach_to_inbox" });
    assert.equal(previewDetach.willRestoreParents, undefined);
    assert.equal((previewDetach.targetSnapshot as TaskNode).universeId, null);

    const planDetach = computeRevertPlan(delTask, live, allHistory, { parentStrategy: "detach_to_inbox" }, deterministicDeps(T3));
    assert.equal(planDetach.ok, true);
    assert.equal(planDetach.mutations.putUniverses.length, 0);
    assert.equal(planDetach.mutations.putNodes.length, 1);
    assert.equal(planDetach.mutations.putNodes[0].universeId, null);
    assert.equal(planDetach.newEntries.length, 1);
    assert.equal(planDetach.newEntries[0].metadata?.detachedFromMissingParent, true);
  });

  it("falls back to detach_to_inbox when deleted parent snapshot was pruned (task/note/universe)", () => {
    const task = makeTask("t1", { universeId: "u_pruned" });
    const delTask: HistoryEntry<"task"> = {
      id: "h_del_t1",
      timestamp: T1,
      updatedAt: T1,
      action: "delete",
      entityType: "task",
      entityId: "t1",
      entityTitle: task.title,
      parentId: "u_pruned",
      before: task,
      after: null,
      diffs: [],
    };
    const preview = buildRevertPreview(delTask, emptyLive(), [delTask]);
    assert.equal(preview.canRevert, true);
    assert.deepEqual(preview.availableParentStrategies, ["detach_to_inbox"]);
    assert.equal((preview.targetSnapshot as TaskNode).universeId, null);
    assert.ok(preview.warnings.some((w) => w.code === "missing_parent_universe" && w.canRestoreParent === false));
  });

  it("blocks restoring an event whose parent space is missing and unrecoverable (space_id NOT NULL)", () => {
    const ev = makeEvent("ev1", { spaceId: "u_pruned" });
    const delEv: HistoryEntry<"event"> = {
      id: "h_del_ev1",
      timestamp: T1,
      updatedAt: T1,
      action: "delete",
      entityType: "event",
      entityId: "ev1",
      entityTitle: ev.title,
      parentId: "u_pruned",
      before: ev,
      after: null,
      diffs: [],
    };
    const preview = buildRevertPreview(delEv, emptyLive(), [delEv]);
    assert.equal(preview.canRevert, false);
    assert.ok(preview.warnings.some((w) => w.code === "missing_parent_unrecoverable" && w.severity === "blocking"));

    const plan = computeRevertPlan(delEv, emptyLive(), [delEv]);
    assert.equal(plan.ok, false);
    assert.equal(plan.reason, "missing_parent_unrecoverable");
  });

  it("picks the most recent deletion snapshot even if parent was deleted a second time via revert", () => {
    const uV1 = makeUniverse("u1", { name: "Original Space", semesterId: null });
    const uV2 = makeUniverse("u1", { name: "Renamed Space", semesterId: null });
    const task = makeTask("t1", { universeId: "u1" });

    const hDel1: HistoryEntry<"universe"> = {
      id: "h_u_del1",
      timestamp: T1,
      updatedAt: T1,
      action: "delete",
      entityType: "universe",
      entityId: "u1",
      entityTitle: uV1.name,
      parentId: null,
      before: uV1,
      after: null,
      diffs: [],
    };
    const hRestore1: HistoryEntry<"universe"> = {
      id: "h_u_res1",
      timestamp: T2,
      updatedAt: T2,
      action: "revert",
      entityType: "universe",
      entityId: "u1",
      entityTitle: uV1.name,
      parentId: null,
      before: null,
      after: uV1,
      diffs: [],
      revertedFromId: "h_u_del1",
    };
    const hDelByRevert: HistoryEntry<"universe"> = {
      id: "h_u_del2",
      timestamp: T3,
      updatedAt: T3,
      action: "revert",
      entityType: "universe",
      entityId: "u1",
      entityTitle: uV2.name,
      parentId: null,
      before: uV2,
      after: null,
      diffs: [],
      revertedFromId: "h_u_res1",
    };
    const delTask: HistoryEntry<"task"> = {
      id: "h_t_del",
      timestamp: T4,
      updatedAt: T4,
      action: "delete",
      entityType: "task",
      entityId: "t1",
      entityTitle: task.title,
      parentId: "u1",
      before: task,
      after: null,
      diffs: [],
    };

    const plan = computeRevertPlan(
      delTask,
      emptyLive(),
      [delTask, hDelByRevert, hRestore1, hDel1],
      { parentStrategy: "restore_parent" },
      deterministicDeps(T5),
    );
    assert.equal(plan.ok, true);
    assert.equal(plan.mutations.putUniverses[0].name, "Renamed Space");
  });
});

describe("revert: chained reverts (revert of revert)", () => {
  it("supports create -> revert (deletes) -> revert (restores) without erasing history", () => {
    const uni = makeUniverse();
    const task = makeTask("t1", { title: "Chained Task" });
    const hCreate: HistoryEntry<"task"> = {
      id: "h_create",
      timestamp: T0,
      updatedAt: T0,
      action: "create",
      entityType: "task",
      entityId: "t1",
      entityTitle: task.title,
      parentId: uni.id,
      before: null,
      after: task,
      diffs: computeEntityDiffs("task", null, task),
    };

    // Step 1: revert create -> deletes task
    const live1: LiveEntityState = { ...emptyLive(), universes: { [uni.id]: uni }, nodes: { t1: task } };
    const plan1 = computeRevertPlan(hCreate, live1, [hCreate], undefined, deterministicDeps(T1));
    assert.equal(plan1.ok, true);
    assert.deepEqual(plan1.mutations.deleteNodes, ["t1"]);
    const hRev1 = plan1.newEntries[0];
    assert.equal(hRev1.action, "revert");
    assert.equal(hRev1.after, null);

    // Step 2: revert hRev1 -> restores task!
    const live2: LiveEntityState = { ...emptyLive(), universes: { [uni.id]: uni } };
    const plan2 = computeRevertPlan(hRev1, live2, [hRev1, hCreate], undefined, deterministicDeps(T2));
    assert.equal(plan2.ok, true);
    assert.equal(plan2.preview.effect, "restore");
    assert.equal(plan2.mutations.putNodes[0].id, "t1");
    assert.equal(plan2.mutations.putNodes[0].title, "Chained Task");
    const hRev2 = plan2.newEntries[0];
    assert.equal(hRev2.action, "revert");
    assert.equal(hRev2.revertedFromId, hRev1.id);
    assert.equal(hRev2.before, null);
    assert.equal((hRev2.after as TaskNode).title, "Chained Task");
  });

  it("supports update (A -> B) -> revert (restores A) -> revert (re-applies B)", () => {
    const uni = makeUniverse();
    const vA = makeTask("t1", { title: "State A" });
    const vB = makeTask("t1", { title: "State B" });
    const hUpd: HistoryEntry<"task"> = {
      id: "h_upd",
      timestamp: T0,
      updatedAt: T0,
      action: "update",
      entityType: "task",
      entityId: "t1",
      entityTitle: "State B",
      parentId: uni.id,
      before: vA,
      after: vB,
      diffs: computeEntityDiffs("task", vA, vB),
    };

    const liveB: LiveEntityState = { ...emptyLive(), universes: { [uni.id]: uni }, nodes: { t1: vB } };
    const plan1 = computeRevertPlan(hUpd, liveB, [hUpd], undefined, deterministicDeps(T1));
    assert.equal(plan1.ok, true);
    assert.equal(plan1.mutations.putNodes[0].title, "State A");
    const hRev1 = plan1.newEntries[0];

    const liveA: LiveEntityState = { ...emptyLive(), universes: { [uni.id]: uni }, nodes: { t1: plan1.mutations.putNodes[0] } };
    const plan2 = computeRevertPlan(hRev1, liveA, [hRev1, hUpd], undefined, deterministicDeps(T2));
    assert.equal(plan2.ok, true);
    assert.equal(plan2.mutations.putNodes[0].title, "State B");
    assert.equal(plan2.newEntries[0].revertedFromId, hRev1.id);
  });
});
