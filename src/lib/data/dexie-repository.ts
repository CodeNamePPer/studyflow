import Dexie, { type EntityTable } from "dexie";
import type { BackupFile, TaskEdge, TaskNode, Universe } from "@/lib/types";
import { normalizeNode } from "./normalize";
import type { Repository } from "./repository";

class UniverseDB extends Dexie {
  universes!: EntityTable<Universe, "id">;
  nodes!: EntityTable<TaskNode, "id">;
  edges!: EntityTable<TaskEdge, "id">;

  constructor() {
    super("todo-universe");
    this.version(1).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId",
      edges: "id, universeId, source, target",
    });
    // v2: skill tree -> todo tasks (status names, schedule fields, links, sync ids)
    this.version(2)
      .stores({
        universes: "id, updatedAt",
        nodes: "id, universeId, date, gcalEventId",
        edges: "id, universeId, source, target",
      })
      .upgrade((tx) =>
        tx
          .table("nodes")
          .toCollection()
          .modify((node: Record<string, unknown>) => {
            const next = normalizeNode(node);
            for (const key of Object.keys(node)) delete node[key];
            Object.assign(node, next);
          }),
      );
  }
}

let db: UniverseDB | null = null;
function getDb() {
  if (typeof window === "undefined") throw new Error("IndexedDB is only available in the browser");
  db ??= new UniverseDB();
  return db;
}

export const dexieRepository: Repository = {
  async listUniverses() {
    return getDb().universes.orderBy("updatedAt").reverse().toArray();
  },
  async getUniverse(id) {
    return getDb().universes.get(id);
  },
  async putUniverse(universe) {
    await getDb().universes.put(universe);
  },
  async deleteUniverse(id) {
    const d = getDb();
    await d.transaction("rw", d.universes, d.nodes, d.edges, async () => {
      await d.nodes.where("universeId").equals(id).delete();
      await d.edges.where("universeId").equals(id).delete();
      await d.universes.delete(id);
    });
  },

  async listNodes(universeId) {
    const d = getDb();
    const rows = universeId ? await d.nodes.where("universeId").equals(universeId).toArray() : await d.nodes.toArray();
    // rows saved by older versions lack newer fields (priority, checklist…)
    return rows.map((n) => normalizeNode(n as unknown as Record<string, unknown>));
  },
  async putNodes(nodes) {
    if (nodes.length) await getDb().nodes.bulkPut(nodes);
  },
  async deleteNodes(ids) {
    if (!ids.length) return;
    const d = getDb();
    await d.transaction("rw", d.nodes, d.edges, async () => {
      await d.edges.where("source").anyOf(ids).delete();
      await d.edges.where("target").anyOf(ids).delete();
      await d.nodes.bulkDelete(ids);
    });
  },

  async listEdges(universeId) {
    const d = getDb();
    return universeId ? d.edges.where("universeId").equals(universeId).toArray() : d.edges.toArray();
  },
  async putEdges(edges) {
    if (edges.length) await getDb().edges.bulkPut(edges);
  },
  async deleteEdges(ids) {
    if (ids.length) await getDb().edges.bulkDelete(ids);
  },

  async exportAll() {
    const d = getDb();
    const [universes, nodes, edges] = await Promise.all([
      d.universes.toArray(),
      d.nodes.toArray(),
      d.edges.toArray(),
    ]);
    return { app: "todo-universe", version: 2, exportedAt: new Date().toISOString(), universes, nodes, edges };
  },
  async importAll(data: BackupFile, mode) {
    const d = getDb();
    const nodes = data.nodes.map((n) => normalizeNode(n as unknown as Record<string, unknown>));
    await d.transaction("rw", d.universes, d.nodes, d.edges, async () => {
      if (mode === "replace") {
        await Promise.all([d.universes.clear(), d.nodes.clear(), d.edges.clear()]);
      }
      await d.universes.bulkPut(data.universes);
      await d.nodes.bulkPut(nodes);
      await d.edges.bulkPut(data.edges);
    });
  },
};
