"use client";

import { create } from "zustand";
import { getRepository, repositoryReady } from "@/lib/data";
import type { RemoteChange } from "@/lib/data/synced-repository";
import { toIconName } from "@/lib/icons";
import { makeEdge, makeNode, makeSeed, makeUniverse, now } from "@/lib/seed";
import { blockedSet, childIds, wouldCreateCycle } from "@/lib/task-logic";
import type { BackupFile, TaskEdge, TaskNode, TaskSource, Universe } from "@/lib/types";
import { getSettings } from "./useSettings";
import { toast } from "./useToast";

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
  burst: BurstEvent | null;

  init: () => Promise<void>;
  /** Drop everything in memory and load again from the active repository (after sign-in/out). */
  reload: () => Promise<void>;
  /** Merge changes that arrived from another device. */
  applyRemote: (change: RemoteChange) => void;

  createUniverse: (input: Pick<Universe, "name" | "description" | "icon" | "color">) => Promise<string>;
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
  /** Triage: move tasks (usually from the Inbox) into a project, or back to the Inbox with null. */
  moveToProject: (ids: string[], universeId: string | null) => Promise<void>;

  connect: (universeId: string, source: string, target: string) => Promise<boolean>;
  deleteEdges: (ids: string[]) => Promise<void>;

  importTasks: (
    universeId: string,
    group: { key: string; title: string; icon: string; type: TaskSource["type"] },
    tasks: ImportedTask[],
  ) => Promise<{ added: number; updated: number }>;

  exportAll: () => Promise<BackupFile>;
  importAll: (data: BackupFile, mode: "replace" | "merge") => Promise<void>;
}

let burstSeq = 0;
let loadGen = 0;
let loading: Promise<void> | null = null;

const fail = (err: unknown) => {
  console.error(err);
  toast("Couldn’t save that change. Check the browser console for details.", "error");
};

const toRecord = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((i) => [i.id, i]));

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

  return {
    ready: false,
    universes: {},
    nodes: {},
    edges: {},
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
          set({ ready: true, universes: toRecord(universes), nodes: toRecord(nodes), edges: toRecord(edges) });
        } catch (err) {
          console.error(err);
          if (gen === loadGen) set({ ready: true });
          toast("Couldn’t open your saved data.", "error");
        } finally {
          if (gen === loadGen) loading = null;
        }
      })();
      return loading;
    },

    reload: () => {
      loadGen++;
      loading = null;
      set({ ready: false, universes: {}, nodes: {}, edges: {} });
      return get().init();
    },

    applyRemote: ({ universes = [], nodes = [], edges = [], deleted = {} }) => {
      if (!get().ready) return;
      const u = { ...get().universes, ...toRecord(universes) };
      const n = { ...get().nodes, ...toRecord(nodes) };
      const e = { ...get().edges, ...toRecord(edges) };
      for (const id of deleted.universes ?? []) {
        delete u[id];
        for (const [k, v] of Object.entries(n)) if (v.universeId === id) delete n[k];
        for (const [k, v] of Object.entries(e)) if (v.universeId === id) delete e[k];
      }
      for (const id of deleted.nodes ?? []) {
        delete n[id];
        for (const [k, v] of Object.entries(e)) if (v.source === id || v.target === id) delete e[k];
      }
      for (const id of deleted.edges ?? []) delete e[id];
      set({ universes: u, nodes: n, edges: e });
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
    },

    deleteUniverse: async (id) => {
      const universes = { ...get().universes };
      delete universes[id];
      const nodes = Object.fromEntries(Object.entries(get().nodes).filter(([, n]) => n.universeId !== id));
      const edges = Object.fromEntries(Object.entries(get().edges).filter(([, e]) => e.universeId !== id));
      set({ universes, nodes, edges });
      await repo().deleteUniverse(id).catch(fail);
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
      const edge = parentId && universeId ? makeEdge(universeId, parentId, node.id) : null;
      set({
        nodes: { ...get().nodes, [node.id]: node },
        edges: edge ? { ...get().edges, [edge.id]: edge } : get().edges,
      });
      try {
        await repo().putNodes([node]);
        if (edge) await repo().putEdges([edge]);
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
      const universeId = all[targets[0]].universeId;
      const nodes = { ...all };
      targets.forEach((id) => delete nodes[id]);
      const drop = new Set(targets);
      const edges = Object.fromEntries(
        Object.entries(get().edges).filter(([, e]) => !drop.has(e.source) && !drop.has(e.target)),
      );
      set({ nodes, edges });
      await repo().deleteNodes(targets).catch(fail);
      touchUniverse(universeId);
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
      } catch (e) {
        fail(e);
      }
      touchUniverse(universeId);
    },

    connect: async (universeId, source, target) => {
      const { edges } = slice(universeId);
      if (edges.some((e) => e.source === source && e.target === target)) return false;
      if (get().nodes[target]?.kind === "main") {
        toast("The Main node is the starting point, so nothing can link into it.");
        return false;
      }
      if (wouldCreateCycle(source, target, edges)) {
        toast("That link would make a loop, so it wasn’t added.", "error");
        return false;
      }
      const edge = makeEdge(universeId, source, target);
      set({ edges: { ...get().edges, [edge.id]: edge } });
      await repo().putEdges([edge]).catch(fail);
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

    exportAll: () => repo().exportAll(),

    importAll: async (data, mode) => {
      await repo().importAll(data, mode);
      const r = repo();
      const [universes, nodes, edges] = await Promise.all([r.listUniverses(), r.listNodes(), r.listEdges()]);
      set({ universes: toRecord(universes), nodes: toRecord(nodes), edges: toRecord(edges) });
    },
  };
});
