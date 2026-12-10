"use client";

import { nanoid } from "nanoid";
import { create } from "zustand";
import { getRepository, repositoryReady } from "@/lib/data";
import type { RemoteChange } from "@/lib/data/synced-repository";
import {
  createHistoryController,
  sortHistoryNewestFirst,
  type HistoryEntry,
  type HistoryFilter,
  type HistoryRelatedData,
  type RevertOptions,
  type RevertPlan,
  type RevertPreview,
  type RevertResult,
} from "@/lib/history";
import { toIconName } from "@/lib/icons";
import { normalizeEdge, normalizeNode, withoutContent } from "@/lib/data/normalize";
import { blocksToPlainText, noteLinkId } from "@/lib/notes";
import { makeEdge, makeNode, makeSeed, makeUniverse, now } from "@/lib/seed";
import { blockedSet, childIds, isDiagramNode, wouldCreateCycle } from "@/lib/task-logic";
import type {
  BackupFile,
  EdgeFlowAnimation,
  EdgeMarkerType,
  EdgePathType,
  HandleSide,
  Note,
  NoteTaskLink,
  Semester,
  StudyEvent,
  TaskEdge,
  TaskNode,
  TaskSource,
  Universe,
} from "@/lib/types";
import { getSettings } from "./useSettings";
import { toast } from "./useToast";
import { tr } from "@/lib/i18n/useT";

const repo = () => getRepository();
const SEEDED_KEY = "todo-universe:seeded";
const BURST_MS = 1400;

export interface BurstEvent {
  id: number;
  kind: "done" | "ready";
  nodeIds: string[];
}

/** One task coming from Notion or Google Calendar. */
export type ImportedTask = Pick<TaskNode, "title" | "status" | "date" | "startTime" | "endTime"> &
  Partial<Pick<TaskNode, "icon" | "content" | "gcalEventId">> & { source: TaskSource };

interface State {
  ready: boolean;
  universes: Record<string, Universe>;
  nodes: Record<string, TaskNode>;
  edges: Record<string, TaskEdge>;
  semesters: Record<string, Semester>;
  events: Record<string, StudyEvent>;
  /** notes without their content (open one with loadNote) */
  notes: Record<string, Note>;
  noteLinks: Record<string, NoteTaskLink>;
  /** Change history entries (newest first, auto-pruned after 30 days) */
  history: HistoryEntry[];
  historyLoading: boolean;
  burst: BurstEvent | null;

  init: () => Promise<void>;
  /** Drop everything in memory and load again from the active repository (after sign-in/out). */
  reload: () => Promise<void>;
  /** Merge changes that arrived from another device. */
  applyRemote: (change: RemoteChange) => void;

  createUniverse: (
    input: Pick<Universe, "name" | "description" | "icon" | "color"> &
      Partial<Pick<Universe, "type" | "code" | "teacher" | "room" | "semesterId">>,
  ) => Promise<string>;
  updateUniverse: (id: string, patch: Partial<Universe>) => Promise<void>;
  deleteUniverse: (id: string) => Promise<void>;

  /** universeId null = Inbox */
  createNode: (
    universeId: string | null,
    opts: { position?: { x: number; y: number }; parentId?: string; patch?: Partial<TaskNode> },
  ) => Promise<string>;
  updateNode: (id: string, patch: Partial<TaskNode>) => Promise<void>;
  /** Quiet update used by sync code: no burst, no updatedAt bump unless asked. */
  patchNodes: (patches: { id: string; patch: Partial<TaskNode> }[], touch?: boolean) => Promise<void>;
  moveNodes: (moves: { id: string; position: { x: number; y: number } }[]) => Promise<void>;
  deleteNodes: (ids: string[]) => Promise<void>;
  duplicateNodes: (ids: string[]) => Promise<string[]>;
  createDiagramBatch: (universeId: string, nodes: TaskNode[], edges: TaskEdge[]) => Promise<string[]>;
  /** Triage: move tasks (usually from the Inbox) into a project, or back to the Inbox with null. */
  moveToProject: (ids: string[], universeId: string | null) => Promise<void>;

  connect: (
    universeId: string,
    source: string,
    target: string,
    opts?: {
      sourceHandle?: HandleSide | null;
      targetHandle?: HandleSide | null;
      kind?: TaskEdge["kind"];
      pathType?: EdgePathType;
      markerEnd?: EdgeMarkerType;
      flowAnimation?: EdgeFlowAnimation | null;
      label?: string;
    },
  ) => Promise<string | null>;
  updateEdge: (
    id: string,
    patch: Partial<Omit<TaskEdge, "id" | "universeId" | "source" | "target" | "createdAt">>,
  ) => Promise<void>;
  reconnectEdge: (
    id: string,
    next: { source: string; target: string; sourceHandle?: HandleSide | null; targetHandle?: HandleSide | null },
  ) => Promise<boolean>;
  deleteEdges: (ids: string[]) => Promise<void>;

  importTasks: (
    universeId: string,
    group: { key: string; title: string; icon: string; type: TaskSource["type"] },
    tasks: ImportedTask[],
  ) => Promise<{ added: number; updated: number }>;

  createSemester: (input: Pick<Semester, "name" | "startsOn" | "endsOn">) => Promise<string>;
  updateSemester: (id: string, patch: Partial<Pick<Semester, "name" | "startsOn" | "endsOn">>) => Promise<void>;
  deleteSemester: (id: string) => Promise<void>;

  /** Replace a subject's weekly classes with this list (add, edit and remove in one go). */
  setClasses: (spaceId: string, classes: Pick<StudyEvent, "id" | "weekday" | "startTime" | "endTime" | "location" | "title">[]) => Promise<void>;
  saveEvent: (event: Omit<StudyEvent, "id" | "createdAt" | "updatedAt"> & { id?: string }) => Promise<string>;
  deleteEvent: (id: string) => Promise<void>;

  /** New note; `taskId` also links it to that task. A notebook's pages are saved separately (repository.putPages). */
  createNote: (input: Partial<Pick<Note, "spaceId" | "kind" | "title" | "content" | "format" | "cover">> & { taskId?: string }) => Promise<string>;
  /** Marks the note as just edited (a notebook's pages changed): bumps updatedAt, saves the note row. */
  touchNote: (id: string) => Promise<void>;
  /** The full note, content included (from the local cache, so it's fast and works offline). */
  loadNote: (id: string) => Promise<Note | undefined>;
  /** Saving content also refreshes the note's plain text. Writes to one note run in order. */
  updateNote: (id: string, patch: Partial<Pick<Note, "spaceId" | "kind" | "title" | "content" | "cover">>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  linkNote: (noteId: string, taskId: string) => Promise<void>;
  unlinkNote: (noteId: string, taskId: string) => Promise<void>;

  exportAll: () => Promise<BackupFile>;
  importAll: (data: BackupFile, mode: "replace" | "merge") => Promise<void>;

  loadHistory: () => Promise<void>;
  queryHistory: (filter?: HistoryFilter) => HistoryEntry[];
  previewRevert: (entryId: string, options?: RevertOptions) => RevertPreview | null;
  revertHistoryEntry: (entryId: string, options?: RevertOptions) => Promise<RevertResult>;
  pruneHistory: () => Promise<number>;
}

let burstSeq = 0;
let loadGen = 0;
let loading: Promise<void> | null = null;

const fail = (err: unknown) => {
  console.error(err);
  toast(tr("Couldn’t save that change. Check the browser console for details."), "error");
};

const toRecord = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((i) => [i.id, i]));

/** The store keeps notes light: everything but the content. */
const meta = withoutContent;

/** Per-note write chain, so a title change can't overwrite content typed a moment earlier (or the reverse). */
const noteWrites = new Map<string, Promise<void>>();
const queueNoteWrite = (id: string, job: () => Promise<void>) => {
  const next = (noteWrites.get(id) ?? Promise.resolve()).then(job, job);
  noteWrites.set(id, next);
  void next.finally(() => noteWrites.get(id) === next && noteWrites.delete(id));
  return next;
};

const SKILL_W = 224;
/** Where the k-th child of a node goes: fan out left/right below it. */
export const fanOffset = (k: number) => (k === 0 ? 0 : Math.ceil(k / 2) * 260 * (k % 2 ? 1 : -1));

/** Nudges a new card sideways/down until it doesn't sit on top of another one. */
function freeSpot(pos: { x: number; y: number }, nodes: TaskNode[]) {
  const hit = (p: { x: number; y: number }) =>
    nodes.some((n) => Math.abs(n.position.x - p.x) < SKILL_W + 16 && Math.abs(n.position.y - p.y) < 130);
  for (let ring = 0; ring < 12; ring++) {
    for (const dx of ring ? [ring, -ring] : [0]) {
      const p = { x: pos.x + dx * 260, y: pos.y };
      if (!hit(p)) return p;
    }
    const down = { x: pos.x, y: pos.y + (ring + 1) * 150 };
    if (!hit(down)) return down;
  }
  return pos;
}

export const useUniverseStore = create<State>((set, get) => {
  const fireBurst = (kind: BurstEvent["kind"], nodeIds: string[]) => {
    if (getSettings().motion === "off") return;
    const id = ++burstSeq;
    set({ burst: { id, kind, nodeIds } });
    setTimeout(() => get().burst?.id === id && set({ burst: null }), BURST_MS);
  };

  const slice = (universeId: string) => {
    const { nodes, edges } = get();
    return {
      nodes: Object.values(nodes).filter((n) => n.universeId === universeId),
      edges: Object.values(edges).filter((e) => e.universeId === universeId),
    };
  };

  const blockedNow = (universeId: string | null) => {
    if (!universeId || !getSettings().lockFlow) return new Set<string>();
    const { nodes, edges } = slice(universeId);
    return blockedSet(nodes, edges);
  };

  const touchUniverse = (universeId: string | null) => {
    if (!universeId) return;
    const u = get().universes[universeId];
    if (!u) return;
    const next = { ...u, updatedAt: now() };
    set({ universes: { ...get().universes, [u.id]: next } });
    repo().putUniverse(next).catch(fail);
  };

  const mainOf = (universeId: string) =>
    Object.values(get().nodes).find((n) => n.universeId === universeId && n.kind === "main");

  const applyRevertMutations = (plan: RevertPlan) => {
    const { mutations } = plan;
    const s = get();
    const semesters = { ...s.semesters, ...toRecord(mutations.putSemesters) };
    const universes = { ...s.universes, ...toRecord(mutations.putUniverses) };
    const nodes = { ...s.nodes, ...toRecord(mutations.putNodes) };
    const edges = { ...s.edges, ...toRecord(mutations.putEdges) };
    const events = { ...s.events, ...toRecord(mutations.putEvents) };
    const notes = { ...s.notes, ...toRecord(mutations.putNotes.map(meta)) };
    const noteLinks = { ...s.noteLinks, ...toRecord(mutations.putNoteLinks) };

    for (const id of mutations.deleteSemesters) {
      delete semesters[id];
      for (const [k, u] of Object.entries(universes)) {
        if (u.semesterId === id) universes[k] = { ...u, semesterId: null };
      }
    }
    for (const id of mutations.deleteUniverses) {
      delete universes[id];
      for (const [k, v] of Object.entries(nodes)) if (v.universeId === id) delete nodes[k];
      for (const [k, v] of Object.entries(edges)) if (v.universeId === id) delete edges[k];
      for (const [k, v] of Object.entries(events)) if (v.spaceId === id) delete events[k];
      for (const [k, v] of Object.entries(notes)) if (v.spaceId === id) delete notes[k];
    }
    for (const id of mutations.deleteNodes) {
      delete nodes[id];
      for (const [k, v] of Object.entries(edges)) if (v.source === id || v.target === id) delete edges[k];
    }
    for (const id of mutations.deleteEvents) delete events[id];
    for (const id of mutations.deleteNotes) delete notes[id];
    for (const [k, l] of Object.entries(noteLinks)) {
      if (!notes[l.noteId] || !nodes[l.taskId]) delete noteLinks[k];
    }
    set({ semesters, universes, nodes, edges, events, notes, noteLinks });
  };

  const historyController = createHistoryController({
    repo,
    getState: () => get(),
    setHistory: (history) => set({ history }),
    applyRevertMutations,
    now,
    id: () => nanoid(),
    onError: (err) => console.error("History error:", err),
  });

  return {
    ready: false,
    universes: {},
    nodes: {},
    edges: {},
    semesters: {},
    events: {},
    notes: {},
    noteLinks: {},
    history: [],
    historyLoading: false,
    burst: null,

    init: () => {
      if (get().ready) return Promise.resolve();
      if (loading) return loading;
      const gen = loadGen;
      loading = (async () => {
        try {
          await repositoryReady;
          const r = repo();
          let [universes, nodes, edges] = await Promise.all([r.listUniverses(), r.listNodes(), r.listEdges()]);
          const [semesters, events, notes, noteLinks] = await Promise.all([r.listSemesters(), r.listEvents(), r.listNotes(), r.listNoteLinks()]);
          if (gen !== loadGen) return; // a newer load (sign-in/out) took over
          if (!universes.length && !localStorage.getItem(SEEDED_KEY)) {
            const seed = makeSeed();
            await r.putUniverse(seed.universe);
            await r.putNodes(seed.nodes);
            await r.putEdges(seed.edges);
            universes = [seed.universe];
            nodes = seed.nodes;
            edges = seed.edges;
          }
          localStorage.setItem(SEEDED_KEY, "1");
          universes = universes.map((u) => ({ ...u, icon: toIconName(u.icon) }));
          set({
            ready: true,
            universes: toRecord(universes),
            nodes: toRecord(nodes),
            edges: toRecord(edges),
            semesters: toRecord(semesters),
            events: toRecord(events),
            notes: toRecord(notes),
            noteLinks: toRecord(noteLinks),
            historyLoading: true,
          });
          try {
            await historyController.loadAndPrune();
          } catch (err) {
            console.error("Failed to load history:", err);
          } finally {
            if (gen === loadGen) set({ historyLoading: false });
          }
        } catch (err) {
          console.error(err);
          if (gen === loadGen) set({ ready: true, historyLoading: false });
          toast(tr("Couldn’t open your saved data."), "error");
        } finally {
          if (gen === loadGen) loading = null;
        }
      })();
      return loading;
    },

    reload: () => {
      loadGen++;
      loading = null;
      set({
        ready: false,
        universes: {},
        nodes: {},
        edges: {},
        semesters: {},
        events: {},
        notes: {},
        noteLinks: {},
        history: [],
        historyLoading: false,
      });
      return get().init();
    },

    applyRemote: ({ universes = [], nodes = [], edges = [], semesters = [], events = [], notes = [], noteLinks = [], history = [], deleted = {} }) => {
      if (!get().ready) return;
      const nt = { ...get().notes, ...toRecord(notes.map(meta)) };
      const nl = { ...get().noteLinks, ...toRecord(noteLinks) };
      const u = { ...get().universes, ...toRecord(universes) };
      const n = { ...get().nodes, ...toRecord(nodes) };
      const e = { ...get().edges, ...toRecord(edges) };
      const m = { ...get().semesters, ...toRecord(semesters) };
      const ev = { ...get().events, ...toRecord(events) };
      for (const id of deleted.universes ?? []) {
        delete u[id];
        for (const [k, v] of Object.entries(n)) if (v.universeId === id) delete n[k];
        for (const [k, v] of Object.entries(e)) if (v.universeId === id) delete e[k];
        for (const [k, v] of Object.entries(ev)) if (v.spaceId === id) delete ev[k];
        for (const [k, v] of Object.entries(nt)) if (v.spaceId === id) delete nt[k];
      }
      for (const id of deleted.semesters ?? []) {
        delete m[id];
        for (const [k, v] of Object.entries(u)) if (v.semesterId === id) u[k] = { ...v, semesterId: null };
      }
      for (const id of deleted.events ?? []) delete ev[id];
      for (const id of deleted.nodes ?? []) {
        delete n[id];
        for (const [k, v] of Object.entries(e)) if (v.source === id || v.target === id) delete e[k];
      }
      for (const id of deleted.edges ?? []) delete e[id];
      for (const id of deleted.notes ?? []) delete nt[id];
      for (const id of deleted.noteLinks ?? []) delete nl[id];
      // links whose note or task is gone (a cascade on another device)
      for (const [k, v] of Object.entries(nl)) if (!nt[v.noteId] || !n[v.taskId]) delete nl[k];

      let nextHistory = get().history;
      if (history.length || (deleted.history?.length ?? 0) > 0) {
        const byId = new Map(nextHistory.map((h) => [h.id, h]));
        for (const h of history) byId.set(h.id, h);
        for (const id of deleted.history ?? []) byId.delete(id);
        nextHistory = sortHistoryNewestFirst([...byId.values()]);
      }
      set({ universes: u, nodes: n, edges: e, semesters: m, events: ev, notes: nt, noteLinks: nl, history: nextHistory });
    },

    createUniverse: async (input) => {
      const universe = makeUniverse(input);
      const main = makeNode({ universeId: universe.id, kind: "main", title: input.name, icon: input.icon });
      set({
        universes: { ...get().universes, [universe.id]: universe },
        nodes: { ...get().nodes, [main.id]: main },
      });
      try {
        await repo().putUniverse(universe);
        await repo().putNodes([main]);
        await historyController.record({
          action: "create",
          entityType: "universe",
          entityId: universe.id,
          before: null,
          after: universe,
        });
      } catch (e) {
        fail(e);
      }
      return universe.id;
    },

    updateUniverse: async (id, patch) => {
      const u = get().universes[id];
      if (!u) return;
      const next = { ...u, ...patch, id, updatedAt: now() };
      set({ universes: { ...get().universes, [id]: next } });
      // keep the Main node's name in step with the universe
      const main = mainOf(id);
      if (main && (patch.name || patch.icon)) {
        await get().patchNodes([{ id: main.id, patch: { title: patch.name ?? main.title, icon: patch.icon ?? main.icon } }], true);
      }
      await repo().putUniverse(next).catch(fail);
      await historyController.record({
        action: "update",
        entityType: "universe",
        entityId: id,
        before: u,
        after: next,
      });
    },

    deleteUniverse: async (id) => {
      const prevUniverse = get().universes[id];
      const allNodes = Object.values(get().nodes).filter((n) => n.universeId === id);
      const allEdges = Object.values(get().edges).filter((e) => e.universeId === id);
      const allEvents = Object.values(get().events).filter((e) => e.spaceId === id);
      const allNotesMeta = Object.values(get().notes).filter((n) => n.spaceId === id);
      const nodeIdSet = new Set(allNodes.map((n) => n.id));
      const noteIdSet = new Set(allNotesMeta.map((n) => n.id));
      const allNoteLinks = Object.values(get().noteLinks).filter((l) => nodeIdSet.has(l.taskId) || noteIdSet.has(l.noteId));

      const universes = { ...get().universes };
      delete universes[id];
      const nodes = Object.fromEntries(Object.entries(get().nodes).filter(([, n]) => n.universeId !== id));
      const edges = Object.fromEntries(Object.entries(get().edges).filter(([, e]) => e.universeId !== id));
      const events = Object.fromEntries(Object.entries(get().events).filter(([, e]) => e.spaceId !== id));
      const notes = Object.fromEntries(Object.entries(get().notes).filter(([, n]) => n.spaceId !== id));
      const noteLinks = Object.fromEntries(Object.entries(get().noteLinks).filter(([, l]) => notes[l.noteId] && nodes[l.taskId]));
      set({ universes, nodes, edges, events, notes, noteLinks });

      // Hydrate full note content from repo before cascading delete so restoring this space preserves note bodies.
      let fullNotes: Note[] = allNotesMeta;
      if (allNotesMeta.length) {
        try {
          const loaded = await Promise.all(allNotesMeta.map((n) => repo().getNote(n.id)));
          fullNotes = allNotesMeta.map((n, i) => loaded[i] ?? n);
        } catch {
          fullNotes = allNotesMeta;
        }
      }
      await repo().deleteUniverse(id).catch(fail);
      if (prevUniverse) {
        const related: HistoryRelatedData = {
          nodes: allNodes,
          edges: allEdges,
          events: allEvents,
          notes: fullNotes,
          noteLinks: allNoteLinks,
        };
        await historyController.record({
          action: "delete",
          entityType: "universe",
          entityId: id,
          before: prevUniverse,
          after: null,
          metadata: { related },
        });
      }
    },

    createNode: async (universeId, { position, parentId, patch }) => {
      const parent = parentId ? get().nodes[parentId] : undefined;
      let pos = position;
      if (!universeId) {
        // Inbox: no place on a Plan view and no links until it's moved into a project
        pos = { x: 0, y: 0 };
        parentId = undefined;
      } else if (!pos) {
        const anchor = parent ?? mainOf(universeId);
        const k = anchor ? childIds(anchor.id, slice(universeId).edges).length : 0;
        pos = anchor
          ? {
              x: anchor.position.x + (anchor.kind === "main" ? 16 : 0) + fanOffset(k),
              y: anchor.position.y + (anchor.kind === "main" ? 220 : 200),
            }
          : { x: 0, y: 0 };
        pos = freeSpot(pos, slice(universeId).nodes);
      }
      const node = makeNode({ universeId, position: pos ?? { x: 0, y: 0 }, shape: null, ...patch });
      const edgeKind: TaskEdge["kind"] =
        isDiagramNode(node) || (parent && isDiagramNode(parent)) ? "diagram" : "flow";
      const edge =
        parentId && universeId
          ? makeEdge(universeId, parentId, node.id, edgeKind, edgeKind === "diagram" ? { markerEnd: "arrowclosed" } : undefined)
          : null;
      set({
        nodes: { ...get().nodes, [node.id]: node },
        edges: edge ? { ...get().edges, [edge.id]: edge } : get().edges,
      });
      try {
        await repo().putNodes([node]);
        if (edge) await repo().putEdges([edge]);
        await historyController.record({
          action: "create",
          entityType: "task",
          entityId: node.id,
          before: null,
          after: node,
        });
      } catch (e) {
        fail(e);
      }
      touchUniverse(universeId);
      return node.id;
    },

    updateNode: async (id, patch) => {
      const prev = get().nodes[id];
      if (!prev) return;
      const statusChanged = patch.status && patch.status !== prev.status;
      const before = statusChanged ? blockedNow(prev.universeId) : null;
      const next: TaskNode = { ...prev, ...patch, id, updatedAt: now() };
      set({ nodes: { ...get().nodes, [id]: next } });
      if (statusChanged && before) {
        const after = blockedNow(prev.universeId);
        const freed = [...before].filter((x) => !after.has(x));
        if (patch.status === "done" && getSettings().motion === "full") fireBurst("done", [id]);
        if (freed.length) setTimeout(() => fireBurst("ready", freed), getSettings().motion === "full" ? 900 : 0);
      }
      await repo().putNodes([next]).catch(fail);
      await historyController.record({
        action: "update",
        entityType: "task",
        entityId: id,
        before: prev,
        after: next,
      });
    },

    patchNodes: async (patches, touch = false) => {
      const changed = patches
        .map(({ id, patch }) => {
          const n = get().nodes[id];
          return n ? { ...n, ...patch, id, ...(touch ? { updatedAt: now() } : {}) } : null;
        })
        .filter((n): n is TaskNode => !!n);
      if (!changed.length) return;
      set({ nodes: { ...get().nodes, ...toRecord(changed) } });
      await repo().putNodes(changed).catch(fail);
    },

    moveNodes: async (moves) => {
      if (!moves.length) return;
      const changed = moves
        .map(({ id, position }) => {
          const n = get().nodes[id];
          return n ? { ...n, position, updatedAt: now() } : null;
        })
        .filter((n): n is TaskNode => !!n);
      set({ nodes: { ...get().nodes, ...toRecord(changed) } });
      await repo().putNodes(changed).catch(fail);
    },

    deleteNodes: async (ids) => {
      const all = get().nodes;
      const targets = ids.filter((id) => all[id] && all[id].kind !== "main");
      if (!targets.length) return;
      const deletedNodes = targets.map((id) => all[id]);
      const allEdges = Object.values(get().edges);
      const allNoteLinks = Object.values(get().noteLinks);
      const universeId = all[targets[0]].universeId;
      const nodes = { ...all };
      targets.forEach((id) => delete nodes[id]);
      const drop = new Set(targets);
      const edges = Object.fromEntries(
        Object.entries(get().edges).filter(([, e]) => !drop.has(e.source) && !drop.has(e.target)),
      );
      const noteLinks = Object.fromEntries(Object.entries(get().noteLinks).filter(([, l]) => !drop.has(l.taskId)));
      set({ nodes, edges, noteLinks });
      await repo().deleteNodes(targets).catch(fail);
      for (const prev of deletedNodes) {
        const nodeEdges = allEdges.filter((e) => e.source === prev.id || e.target === prev.id);
        const nodeLinks = allNoteLinks.filter((l) => l.taskId === prev.id);
        const related: HistoryRelatedData | undefined =
          nodeEdges.length || nodeLinks.length ? { edges: nodeEdges, noteLinks: nodeLinks } : undefined;
        await historyController.record({
          action: "delete",
          entityType: "task",
          entityId: prev.id,
          before: prev,
          after: null,
          ...(related ? { metadata: { related } } : {}),
        });
      }
      touchUniverse(universeId);
    },

    duplicateNodes: async (ids) => {
      const all = get().nodes;
      const sources = [...new Set(ids)]
        .map((id) => all[id])
        .filter((n): n is TaskNode => !!n && n.kind !== "main");
      if (!sources.length) return [];
      const t = now();
      const idMap = new Map<string, string>();
      const clones: TaskNode[] = sources.map((n) => {
        const newId = nanoid();
        idMap.set(n.id, newId);
        return {
          ...structuredClone(n),
          id: newId,
          position: { x: n.position.x + 32, y: n.position.y + 32 },
          gcalEventId: null,
          source: null,
          createdAt: t,
          updatedAt: t,
        };
      });
      const clonedEdges: TaskEdge[] = Object.values(get().edges)
        .filter((e) => idMap.has(e.source) && idMap.has(e.target))
        .map((e) => ({
          ...structuredClone(e),
          id: nanoid(),
          source: idMap.get(e.source)!,
          target: idMap.get(e.target)!,
          createdAt: t,
        }));
      set({
        nodes: { ...get().nodes, ...toRecord(clones) },
        edges: clonedEdges.length ? { ...get().edges, ...toRecord(clonedEdges) } : get().edges,
      });
      try {
        await repo().putNodes(clones);
        if (clonedEdges.length) await repo().putEdges(clonedEdges);
        for (const clone of clones) {
          await historyController.record({
            action: "create",
            entityType: "task",
            entityId: clone.id,
            before: null,
            after: clone,
          });
        }
      } catch (e) {
        fail(e);
      }
      touchUniverse(clones[0].universeId);
      return clones.map((c) => c.id);
    },

    createDiagramBatch: async (universeId, rawNodes, rawEdges) => {
      if (!rawNodes.length && !rawEdges.length) return [];
      let hasMain = !!mainOf(universeId);
      const nextNodes: TaskNode[] = [];
      for (const raw of rawNodes) {
        const normalized = normalizeNode({ ...raw, universeId });
        if (normalized.kind === "main") {
          if (hasMain) continue;
          hasMain = true;
        }
        nextNodes.push(normalized);
      }
      const validNodeIds = new Set<string>(
        Object.values(get().nodes)
          .filter((n) => n.universeId === universeId)
          .map((n) => n.id),
      );
      for (const n of nextNodes) validNodeIds.add(n.id);

      const nextEdges = rawEdges
        .map((e) => normalizeEdge({ ...e, universeId }))
        .filter((e) => e.source !== e.target && validNodeIds.has(e.source) && validNodeIds.has(e.target));

      if (!nextNodes.length && !nextEdges.length) return [];

      set({
        nodes: nextNodes.length ? { ...get().nodes, ...toRecord(nextNodes) } : get().nodes,
        edges: nextEdges.length ? { ...get().edges, ...toRecord(nextEdges) } : get().edges,
      });
      try {
        if (nextNodes.length) await repo().putNodes(nextNodes);
        if (nextEdges.length) await repo().putEdges(nextEdges);
        for (const node of nextNodes) {
          await historyController.record({
            action: "create",
            entityType: "task",
            entityId: node.id,
            before: null,
            after: node,
          });
        }
      } catch (e) {
        fail(e);
      }
      touchUniverse(universeId);
      return nextNodes.map((n) => n.id);
    },

    moveToProject: async (ids, universeId) => {
      const all = get().nodes;
      const targets = ids.map((id) => all[id]).filter((n): n is TaskNode => !!n && n.kind === "task" && n.universeId !== universeId);
      if (!targets.length) return;
      // stack the arrivals neatly below the project's Main node, avoiding existing cards
      const placed: TaskNode[] = universeId ? [...slice(universeId).nodes] : [];
      const main = universeId ? mainOf(universeId) : undefined;
      const moved = targets.map((n) => {
        let position = { x: 0, y: 0 };
        if (universeId) {
          const start = main ? { x: main.position.x + 16, y: main.position.y + 220 } : { x: 0, y: 0 };
          position = freeSpot(start, placed);
        }
        const next = { ...n, universeId, position, updatedAt: now() };
        placed.push(next);
        return next;
      });
      // links never cross projects
      const ids_ = new Set(targets.map((n) => n.id));
      const dropEdges = Object.values(get().edges).filter((e) => ids_.has(e.source) || ids_.has(e.target)).map((e) => e.id);
      const edges = { ...get().edges };
      dropEdges.forEach((id) => delete edges[id]);
      set({ nodes: { ...get().nodes, ...toRecord(moved) }, edges });
      try {
        if (dropEdges.length) await repo().deleteEdges(dropEdges);
        await repo().putNodes(moved);
        for (let i = 0; i < targets.length; i++) {
          await historyController.record({
            action: "update",
            entityType: "task",
            entityId: moved[i].id,
            before: targets[i],
            after: moved[i],
          });
        }
      } catch (e) {
        fail(e);
      }
      touchUniverse(universeId);
    },

    connect: async (universeId, source, target, opts) => {
      if (source === target) return null;
      const { edges } = slice(universeId);
      if (edges.some((e) => e.source === source && e.target === target)) return null;
      const srcNode = get().nodes[source];
      const tgtNode = get().nodes[target];
      const kind: TaskEdge["kind"] =
        opts?.kind ?? ((srcNode && isDiagramNode(srcNode)) || (tgtNode && isDiagramNode(tgtNode)) ? "diagram" : "flow");
      if (kind === "flow") {
        if (tgtNode?.kind === "main") {
          toast(tr("The Main node is the starting point, so nothing can link into it."));
          return null;
        }
        const flowEdges = edges.filter((e) => (e.kind ?? "flow") !== "diagram");
        if (wouldCreateCycle(source, target, flowEdges)) {
          toast(tr("That link would make a loop, so it wasn’t added."), "error");
          return null;
        }
      }
      const extra: Partial<Omit<TaskEdge, "id" | "universeId" | "source" | "target" | "kind" | "createdAt">> = {};
      if (opts?.sourceHandle) extra.sourceHandle = opts.sourceHandle;
      if (opts?.targetHandle) extra.targetHandle = opts.targetHandle;
      if (opts?.pathType) extra.pathType = opts.pathType;
      if (opts?.markerEnd !== undefined) extra.markerEnd = opts.markerEnd;
      else if (kind === "diagram") extra.markerEnd = "arrowclosed";
      if (opts?.flowAnimation !== undefined) extra.flowAnimation = opts.flowAnimation;
      if (opts?.label !== undefined) {
        const trimmed = opts.label.trim().slice(0, 80);
        if (trimmed) extra.label = trimmed;
      }
      const edge = makeEdge(universeId, source, target, kind, extra);
      set({ edges: { ...get().edges, [edge.id]: edge } });
      await repo().putEdges([edge]).catch(fail);
      return edge.id;
    },

    updateEdge: async (id, patch) => {
      const prev = get().edges[id];
      if (!prev) return;
      const next = normalizeEdge({
        ...prev,
        ...patch,
        id: prev.id,
        universeId: prev.universeId,
        source: prev.source,
        target: prev.target,
        createdAt: prev.createdAt,
      });
      set({ edges: { ...get().edges, [id]: next } });
      await repo().putEdges([next]).catch(fail);
    },

    reconnectEdge: async (id, conn) => {
      const prev = get().edges[id];
      if (!prev || conn.source === conn.target) return false;
      const { edges } = slice(prev.universeId);
      const others = edges.filter((e) => e.id !== id);
      if (others.some((e) => e.source === conn.source && e.target === conn.target)) return false;
      const srcNode = get().nodes[conn.source];
      const tgtNode = get().nodes[conn.target];
      const isDiagram =
        prev.kind === "diagram" ||
        (srcNode && isDiagramNode(srcNode)) ||
        (tgtNode && isDiagramNode(tgtNode));
      const kind: TaskEdge["kind"] = isDiagram ? "diagram" : (prev.kind ?? "flow");
      if (kind === "flow") {
        if (tgtNode?.kind === "main") {
          toast(tr("The Main node is the starting point, so nothing can link into it."));
          return false;
        }
        const flowEdges = others.filter((e) => (e.kind ?? "flow") !== "diagram");
        if (wouldCreateCycle(conn.source, conn.target, flowEdges)) {
          toast(tr("That link would make a loop, so it wasn’t added."), "error");
          return false;
        }
      }
      const next = normalizeEdge({
        ...prev,
        source: conn.source,
        target: conn.target,
        sourceHandle: conn.sourceHandle ?? null,
        targetHandle: conn.targetHandle ?? null,
        kind,
      });
      set({ edges: { ...get().edges, [id]: next } });
      await repo().putEdges([next]).catch(fail);
      return true;
    },

    deleteEdges: async (ids) => {
      if (!ids.length) return;
      const edges = { ...get().edges };
      ids.forEach((id) => delete edges[id]);
      set({ edges });
      await repo().deleteEdges(ids).catch(fail);
    },

    importTasks: async (universeId, group, tasks) => {
      const main = mainOf(universeId);
      if (!main) throw new Error("Universe has no Main node");
      const { nodes: uNodes, edges: uEdges } = slice(universeId);
      const bySource = new Map(uNodes.filter((n) => n.source).map((n) => [`${n.source!.type}:${n.source!.id}`, n]));

      // one tidy group node per import source, linked to Main
      let groupNode = bySource.get(`${group.type}:${group.key}`);
      const newEdges: TaskEdge[] = [];
      const newNodes: TaskNode[] = [];
      const updates: TaskNode[] = [];
      if (!groupNode) {
        const k = childIds(main.id, uEdges).length;
        groupNode = makeNode({
          universeId,
          title: group.title,
          icon: group.icon,
          source: { type: group.type, id: group.key },
          position: { x: main.position.x + 16 + fanOffset(k), y: main.position.y + 220 },
          collapsed: tasks.length > 8,
        });
        newNodes.push(groupNode);
        newEdges.push(makeEdge(universeId, main.id, groupNode.id, "group"));
      }

      const existingKids = childIds(groupNode.id, uEdges).length;
      let added = 0;
      let updated = 0;
      const COLS = 4;
      for (const t of tasks) {
        const found = bySource.get(`${t.source.type}:${t.source.id}`);
        if (found) {
          const next = { ...found, title: t.title, status: t.status, date: t.date, startTime: t.startTime, endTime: t.endTime };
          if (t.content) next.content = t.content;
          if (t.gcalEventId) next.gcalEventId = t.gcalEventId;
          const changed = (["title", "status", "date", "startTime", "endTime"] as const).some((f) => found[f] !== next[f]);
          if (changed || t.content) {
            updates.push({ ...next, updatedAt: now() });
            updated++;
          }
          continue;
        }
        const i = existingKids + added;
        const node = makeNode({
          universeId,
          title: t.title || "Untitled",
          icon: t.icon || group.icon,
          status: t.status,
          date: t.date,
          startTime: t.startTime,
          endTime: t.endTime,
          content: t.content ?? null,
          gcalEventId: t.gcalEventId ?? null,
          source: t.source,
          position: {
            x: groupNode.position.x + ((i % COLS) - (COLS - 1) / 2) * (SKILL_W + 32),
            y: groupNode.position.y + 230 + Math.floor(i / COLS) * 150,
          },
        });
        newNodes.push(node);
        newEdges.push(makeEdge(universeId, groupNode.id, node.id, "group"));
        added++;
      }

      set({
        nodes: { ...get().nodes, ...toRecord(newNodes), ...toRecord(updates) },
        edges: { ...get().edges, ...toRecord(newEdges) },
      });
      await repo().putNodes([...newNodes, ...updates]);
      await repo().putEdges(newEdges);
      touchUniverse(universeId);
      return { added, updated };
    },

    createSemester: async (input) => {
      const t = now();
      const semester: Semester = { id: nanoid(), ...input, name: input.name.trim() || "Semester", createdAt: t, updatedAt: t };
      set({ semesters: { ...get().semesters, [semester.id]: semester } });
      await repo().putSemester(semester).catch(fail);
      await historyController.record({
        action: "create",
        entityType: "semester",
        entityId: semester.id,
        before: null,
        after: semester,
      });
      return semester.id;
    },

    updateSemester: async (id, patch) => {
      const m = get().semesters[id];
      if (!m) return;
      const next = { ...m, ...patch, id, updatedAt: now() };
      set({ semesters: { ...get().semesters, [id]: next } });
      await repo().putSemester(next).catch(fail);
      await historyController.record({
        action: "update",
        entityType: "semester",
        entityId: id,
        before: m,
        after: next,
      });
    },

    deleteSemester: async (id) => {
      const prevSemester = get().semesters[id];
      const affectedUniverseIds = Object.values(get().universes)
        .filter((u) => u.semesterId === id)
        .map((u) => u.id);
      const semesters = { ...get().semesters };
      delete semesters[id];
      const universes = Object.fromEntries(
        Object.entries(get().universes).map(([k, u]) => [k, u.semesterId === id ? { ...u, semesterId: null } : u]),
      );
      set({ semesters, universes });
      await repo().deleteSemester(id).catch(fail);
      if (prevSemester) {
        await historyController.record({
          action: "delete",
          entityType: "semester",
          entityId: id,
          before: prevSemester,
          after: null,
          ...(affectedUniverseIds.length ? { metadata: { related: { affectedUniverseIds } } } : {}),
        });
      }
    },

    setClasses: async (spaceId, classes) => {
      const t = now();
      const existing = Object.values(get().events).filter((e) => e.spaceId === spaceId && e.kind === "class");
      const keep = new Set(classes.map((c) => c.id));
      const removedEvents = existing.filter((e) => !keep.has(e.id));
      const removed = removedEvents.map((e) => e.id);
      const changed: StudyEvent[] = [];
      const changedPairs: { prev: StudyEvent | null; next: StudyEvent }[] = [];
      const saved = classes.map((c): StudyEvent => {
        const prev = existing.find((e) => e.id === c.id);
        const same =
          prev &&
          prev.weekday === c.weekday &&
          prev.startTime === c.startTime &&
          prev.endTime === c.endTime &&
          prev.location === c.location &&
          prev.title === c.title;
        if (same) return prev;
        const next: StudyEvent = {
          spaceId,
          kind: "class",
          date: null,
          notes: "",
          createdAt: prev?.createdAt ?? t,
          ...c,
          updatedAt: t,
        };
        changed.push(next);
        changedPairs.push({ prev: prev ?? null, next });
        return next;
      });
      const events = { ...get().events, ...toRecord(saved) };
      removed.forEach((id) => delete events[id]);
      set({ events });
      try {
        await repo().deleteEvents(removed);
        await repo().putEvents(changed);
        for (const ev of removedEvents) {
          await historyController.record({
            action: "delete",
            entityType: "event",
            entityId: ev.id,
            before: ev,
            after: null,
          });
        }
        for (const { prev, next } of changedPairs) {
          await historyController.record({
            action: prev ? "update" : "create",
            entityType: "event",
            entityId: next.id,
            before: prev,
            after: next,
          });
        }
      } catch (e) {
        fail(e);
      }
    },

    saveEvent: async ({ id, ...input }) => {
      const t = now();
      const prev = id ? get().events[id] : undefined;
      const event: StudyEvent = { ...input, id: id ?? nanoid(), createdAt: prev?.createdAt ?? t, updatedAt: t };
      set({ events: { ...get().events, [event.id]: event } });
      await repo().putEvents([event]).catch(fail);
      await historyController.record({
        action: prev ? "update" : "create",
        entityType: "event",
        entityId: event.id,
        before: prev ?? null,
        after: event,
      });
      return event.id;
    },

    deleteEvent: async (id) => {
      const prev = get().events[id];
      const events = { ...get().events };
      delete events[id];
      set({ events });
      await repo().deleteEvents([id]).catch(fail);
      if (prev) {
        await historyController.record({
          action: "delete",
          entityType: "event",
          entityId: id,
          before: prev,
          after: null,
        });
      }
    },

    createNote: async ({ taskId, ...input }) => {
      const t = now();
      const content = input.content ?? null;
      const note: Note = {
        id: nanoid(),
        spaceId: input.spaceId ?? null,
        kind: input.kind ?? "general",
        title: (input.title ?? "").trim().slice(0, 200),
        content,
        plainText: blocksToPlainText(content),
        createdAt: t,
        updatedAt: t,
      };
      if (input.format === "notebook") note.format = "notebook";
      if (input.cover !== undefined) note.cover = input.cover;
      const link: NoteTaskLink | null = taskId ? { id: noteLinkId(note.id, taskId), noteId: note.id, taskId, createdAt: t } : null;
      set({
        notes: { ...get().notes, [note.id]: meta(note) },
        noteLinks: link ? { ...get().noteLinks, [link.id]: link } : get().noteLinks,
      });
      await queueNoteWrite(note.id, async () => {
        try {
          await repo().putNotes([note]);
          if (link) await repo().putNoteLinks([link]);
          await historyController.record({
            action: "create",
            entityType: "note",
            entityId: note.id,
            before: null,
            after: note,
          });
        } catch (e) {
          fail(e);
        }
      });
      return note.id;
    },

    loadNote: async (id) => {
      await noteWrites.get(id); // let a save that's still running land first
      return repo().getNote(id);
    },

    updateNote: (id, patch) => {
      const prev = get().notes[id];
      if (!prev) return Promise.resolve();
      const t = now();
      const p = { ...patch, ...(patch.title !== undefined ? { title: patch.title.slice(0, 200) } : {}) };
      const plain = patch.content !== undefined ? { plainText: blocksToPlainText(patch.content) } : {};
      set({ notes: { ...get().notes, [id]: { ...prev, ...meta({ ...prev, ...p } as Note), ...plain, updatedAt: t } } });
      return queueNoteWrite(id, async () => {
        try {
          const stored = await repo().getNote(id);
          if (!stored) return; // deleted meanwhile
          const next: Note = { ...stored, ...p, ...plain, id, updatedAt: t };
          await repo().putNotes([next]);
          // `touchNote` calls updateNote(id, {}) -> diffs will be empty so record() skips no-ops automatically.
          await historyController.record({
            action: "update",
            entityType: "note",
            entityId: id,
            before: stored,
            after: next,
          });
        } catch (e) {
          fail(e);
        }
      });
    },

    touchNote: (id) => get().updateNote(id, {}),

    deleteNote: async (id) => {
      const prevMeta = get().notes[id];
      const removedLinks = Object.values(get().noteLinks).filter((l) => l.noteId === id);
      const notes = { ...get().notes };
      delete notes[id];
      const noteLinks = Object.fromEntries(Object.entries(get().noteLinks).filter(([, l]) => l.noteId !== id));
      set({ notes, noteLinks });
      await queueNoteWrite(id, async () => {
        try {
          const full = await repo().getNote(id);
          await repo().deleteNotes([id]);
          const snap = full ?? prevMeta;
          if (snap) {
            await historyController.record({
              action: "delete",
              entityType: "note",
              entityId: id,
              before: snap,
              after: null,
              ...(removedLinks.length ? { metadata: { related: { noteLinks: removedLinks } } } : {}),
            });
          }
        } catch (e) {
          fail(e);
        }
      });
    },

    linkNote: async (noteId, taskId) => {
      const id = noteLinkId(noteId, taskId);
      if (get().noteLinks[id] || !get().notes[noteId] || !get().nodes[taskId]) return;
      const link: NoteTaskLink = { id, noteId, taskId, createdAt: now() };
      set({ noteLinks: { ...get().noteLinks, [id]: link } });
      // after any pending write of the note, so the server already has it
      await queueNoteWrite(noteId, () => repo().putNoteLinks([link]).catch(fail));
    },

    unlinkNote: async (noteId, taskId) => {
      const id = noteLinkId(noteId, taskId);
      if (!get().noteLinks[id]) return;
      const noteLinks = { ...get().noteLinks };
      delete noteLinks[id];
      set({ noteLinks });
      await repo().deleteNoteLinks([id]).catch(fail);
    },

    exportAll: () => repo().exportAll(),

    importAll: async (data, mode) => {
      await repo().importAll(data, mode);
      const r = repo();
      const [universes, nodes, edges, semesters, events, notes, noteLinks] = await Promise.all([
        r.listUniverses(),
        r.listNodes(),
        r.listEdges(),
        r.listSemesters(),
        r.listEvents(),
        r.listNotes(),
        r.listNoteLinks(),
      ]);
      set({
        universes: toRecord(universes),
        nodes: toRecord(nodes),
        edges: toRecord(edges),
        semesters: toRecord(semesters),
        events: toRecord(events),
        notes: toRecord(notes),
        noteLinks: toRecord(noteLinks),
      });
    },

    loadHistory: async () => {
      set({ historyLoading: true });
      try {
        await historyController.loadAndPrune();
      } catch (err) {
        console.error("Failed to load history:", err);
      } finally {
        set({ historyLoading: false });
      }
    },

    queryHistory: (filter) => historyController.query(filter),

    previewRevert: (entryId, options) => historyController.previewRevert(entryId, options),

    revertHistoryEntry: (entryId, options) => historyController.revert(entryId, options),

    pruneHistory: () => historyController.prune(),
  };
});
