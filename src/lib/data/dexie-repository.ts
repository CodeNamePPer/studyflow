import Dexie, { type EntityTable } from "dexie";
import type { BackupFile, Note, NoteTaskLink, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "@/lib/types";
import { normalizeEvent, normalizeNode, normalizeNote, normalizeNoteLink, normalizeSemester, normalizeUniverse, withoutContent } from "./normalize";
import type { Repository } from "./repository";

class UniverseDB extends Dexie {
  universes!: EntityTable<Universe, "id">;
  nodes!: EntityTable<TaskNode, "id">;
  edges!: EntityTable<TaskEdge, "id">;
  semesters!: EntityTable<Semester, "id">;
  events!: EntityTable<StudyEvent, "id">;
  notes!: EntityTable<Note, "id">;
  noteLinks!: EntityTable<NoteTaskLink, "id">;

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
    // v3: subjects (semesters, weekly classes, exams)
    this.version(3).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId, date, gcalEventId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
    });
    // v4: notes and note <-> task links
    this.version(4).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId, date, gcalEventId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      notes: "id, spaceId, updatedAt",
      noteLinks: "id, noteId, taskId",
    });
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
    const rows = await getDb().universes.orderBy("updatedAt").reverse().toArray();
    return rows.map((u) => normalizeUniverse(u as unknown as Record<string, unknown>));
  },
  async getUniverse(id) {
    const u = await getDb().universes.get(id);
    return u && normalizeUniverse(u as unknown as Record<string, unknown>);
  },
  async putUniverse(universe) {
    await getDb().universes.put(universe);
  },
  async deleteUniverse(id) {
    const d = getDb();
    await d.transaction("rw", [d.universes, d.nodes, d.edges, d.events, d.notes, d.noteLinks], async () => {
      const taskIds = (await d.nodes.where("universeId").equals(id).primaryKeys()) as string[];
      const noteIds = (await d.notes.where("spaceId").equals(id).primaryKeys()) as string[];
      await d.noteLinks.where("taskId").anyOf(taskIds).delete();
      await d.noteLinks.where("noteId").anyOf(noteIds).delete();
      await d.notes.bulkDelete(noteIds);
      await d.nodes.where("universeId").equals(id).delete();
      await d.edges.where("universeId").equals(id).delete();
      await d.events.where("spaceId").equals(id).delete();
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
    await d.transaction("rw", [d.nodes, d.edges, d.noteLinks], async () => {
      await d.noteLinks.where("taskId").anyOf(ids).delete();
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

  async listSemesters() {
    const rows = await getDb().semesters.toArray();
    return rows.map((m) => normalizeSemester(m as unknown as Record<string, unknown>));
  },
  async putSemester(semester) {
    await getDb().semesters.put(semester);
  },
  async deleteSemester(id) {
    const d = getDb();
    await d.transaction("rw", d.universes, d.semesters, async () => {
      await d.universes.filter((u) => u.semesterId === id).modify({ semesterId: null });
      await d.semesters.delete(id);
    });
  },

  async listEvents() {
    const rows = await getDb().events.toArray();
    return rows.map((e) => normalizeEvent(e as unknown as Record<string, unknown>));
  },
  async putEvents(events) {
    if (events.length) await getDb().events.bulkPut(events);
  },
  async deleteEvents(ids) {
    if (ids.length) await getDb().events.bulkDelete(ids);
  },

  async listNotes() {
    const rows = await getDb().notes.toArray();
    return rows.map((n) => withoutContent(normalizeNote(n as unknown as Record<string, unknown>)));
  },
  async getNote(id) {
    const n = await getDb().notes.get(id);
    return n && normalizeNote({ content: null, ...(n as unknown as Record<string, unknown>) });
  },
  async putNotes(notes) {
    if (notes.length) await getDb().notes.bulkPut(notes.map((n) => ({ ...n, content: n.content ?? null })));
  },
  async deleteNotes(ids) {
    if (!ids.length) return;
    const d = getDb();
    await d.transaction("rw", d.notes, d.noteLinks, async () => {
      await d.noteLinks.where("noteId").anyOf(ids).delete();
      await d.notes.bulkDelete(ids);
    });
  },

  async listNoteLinks() {
    const rows = await getDb().noteLinks.toArray();
    return rows.map((l) => normalizeNoteLink(l as unknown as Record<string, unknown>));
  },
  async putNoteLinks(links) {
    if (links.length) await getDb().noteLinks.bulkPut(links);
  },
  async deleteNoteLinks(ids) {
    if (ids.length) await getDb().noteLinks.bulkDelete(ids);
  },

  async exportAll() {
    const d = getDb();
    const [universes, nodes, edges, semesters, events, notes, noteLinks] = await Promise.all([
      dexieRepository.listUniverses(),
      d.nodes.toArray(),
      d.edges.toArray(),
      dexieRepository.listSemesters(),
      dexieRepository.listEvents(),
      d.notes.toArray(),
      dexieRepository.listNoteLinks(),
    ]);
    return {
      app: "todo-universe",
      version: 2,
      exportedAt: new Date().toISOString(),
      universes,
      nodes,
      edges,
      semesters,
      events,
      notes: notes.map((n) => normalizeNote({ content: null, ...(n as unknown as Record<string, unknown>) })),
      noteLinks,
    };
  },
  async importAll(data: BackupFile, mode) {
    const d = getDb();
    const nodes = data.nodes.map((n) => normalizeNode(n as unknown as Record<string, unknown>));
    const universes = data.universes.map((u) => normalizeUniverse(u as unknown as Record<string, unknown>));
    const notes = (data.notes ?? []).map((n) => normalizeNote({ content: null, ...(n as unknown as Record<string, unknown>) }));
    const noteLinks = (data.noteLinks ?? []).map((l) => normalizeNoteLink(l as unknown as Record<string, unknown>));
    await d.transaction("rw", [d.universes, d.nodes, d.edges, d.semesters, d.events, d.notes, d.noteLinks], async () => {
      if (mode === "replace") {
        await Promise.all([
          d.universes.clear(),
          d.nodes.clear(),
          d.edges.clear(),
          d.semesters.clear(),
          d.events.clear(),
          d.notes.clear(),
          d.noteLinks.clear(),
        ]);
      }
      await d.universes.bulkPut(universes);
      await d.nodes.bulkPut(nodes);
      await d.edges.bulkPut(data.edges);
      await d.semesters.bulkPut(data.semesters ?? []);
      await d.events.bulkPut(data.events ?? []);
      await d.notes.bulkPut(notes);
      await d.noteLinks.bulkPut(noteLinks);
    });
  },
};
