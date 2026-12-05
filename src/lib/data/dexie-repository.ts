import Dexie, { type EntityTable } from "dexie";
import type { HistoryEntry } from "@/lib/history";
import type { BackupFile, Note, NotebookPage, NoteTaskLink, PdfAsset, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "@/lib/types";
import {
  normalizeEdge,
  normalizeEvent,
  normalizeHistoryEntry,
  normalizeNode,
  normalizeNote,
  normalizeNoteLink,
  normalizePage,
  normalizePdfAsset,
  normalizeSemester,
  normalizeUniverse,
  withoutContent,
} from "./normalize";
import type { Repository } from "./repository";

class UniverseDB extends Dexie {
  universes!: EntityTable<Universe, "id">;
  nodes!: EntityTable<TaskNode, "id">;
  edges!: EntityTable<TaskEdge, "id">;
  semesters!: EntityTable<Semester, "id">;
  events!: EntityTable<StudyEvent, "id">;
  notes!: EntityTable<Note, "id">;
  noteLinks!: EntityTable<NoteTaskLink, "id">;
  notebookPages!: EntityTable<NotebookPage, "id">;
  pdfAssets!: EntityTable<PdfAsset, "id">;
  pdfBlobs!: EntityTable<PdfBlob, "id">;
  imageBlobs!: EntityTable<ImageBlob, "id">;
  history!: EntityTable<HistoryEntry, "id">;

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
    // v5: handwritten notebooks (pages of ink) and imported PDFs
    this.version(5).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId, date, gcalEventId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      notes: "id, spaceId, updatedAt",
      noteLinks: "id, noteId, taskId",
      notebookPages: "id, noteId",
      pdfAssets: "id, noteId",
      pdfBlobs: "id",
    });
    // v6: inserted notebook images (stored as Blobs, never base64 in the page row)
    this.version(6).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId, date, gcalEventId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      notes: "id, spaceId, updatedAt",
      noteLinks: "id, noteId, taskId",
      notebookPages: "id, noteId",
      pdfAssets: "id, noteId",
      pdfBlobs: "id",
      imageBlobs: "id, noteId",
    });
    // v7: history & rollback entries
    this.version(7).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId, date, gcalEventId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      notes: "id, spaceId, updatedAt",
      noteLinks: "id, noteId, taskId",
      notebookPages: "id, noteId",
      pdfAssets: "id, noteId",
      pdfBlobs: "id",
      imageBlobs: "id, noteId",
      history: "id, timestamp, entityType, entityId, action, [entityType+entityId]",
    });
  }
}

/** A stored PDF file. Kept as a Blob: IndexedDB keeps it on disk, with no base64 copy in memory. */
export interface PdfBlob {
  id: string;
  blob: Blob;
}

/** A stored notebook image binary. */
export interface ImageBlob {
  id: string;
  noteId: string;
  blob: Blob;
}

/** Pages, PDFs and images of these notes (inside a transaction that includes those tables). */
async function deleteNotebookData(d: UniverseDB, noteIds: string[]) {
  if (!noteIds.length) return;
  const pdfIds = (await d.pdfAssets.where("noteId").anyOf(noteIds).primaryKeys()) as string[];
  await d.pdfBlobs.bulkDelete(pdfIds);
  await d.pdfAssets.bulkDelete(pdfIds);
  await d.imageBlobs.where("noteId").anyOf(noteIds).delete();
  await d.notebookPages.where("noteId").anyOf(noteIds).delete();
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
    const tables = [d.universes, d.nodes, d.edges, d.events, d.notes, d.noteLinks, d.notebookPages, d.pdfAssets, d.pdfBlobs, d.imageBlobs];
    await d.transaction("rw", tables, async () => {
      const taskIds = (await d.nodes.where("universeId").equals(id).primaryKeys()) as string[];
      const noteIds = (await d.notes.where("spaceId").equals(id).primaryKeys()) as string[];
      await d.noteLinks.where("taskId").anyOf(taskIds).delete();
      await d.noteLinks.where("noteId").anyOf(noteIds).delete();
      await deleteNotebookData(d, noteIds);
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
    const rows = universeId ? await d.edges.where("universeId").equals(universeId).toArray() : await d.edges.toArray();
    return rows.map((e) => normalizeEdge(e as unknown as Record<string, unknown>));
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
    await d.transaction("rw", [d.notes, d.noteLinks, d.notebookPages, d.pdfAssets, d.pdfBlobs, d.imageBlobs], async () => {
      await d.noteLinks.where("noteId").anyOf(ids).delete();
      await deleteNotebookData(d, ids);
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

  async listPages(noteId) {
    const rows = await getDb().notebookPages.where("noteId").equals(noteId).toArray();
    return rows.map((p) => normalizePage(p as unknown as Record<string, unknown>));
  },
  async putPages(pages) {
    if (pages.length) await getDb().notebookPages.bulkPut(pages);
  },
  async deletePages(ids) {
    if (ids.length) await getDb().notebookPages.bulkDelete(ids);
  },

  async listPdfAssets(noteId) {
    const rows = await getDb().pdfAssets.where("noteId").equals(noteId).toArray();
    return rows.map((a) => normalizePdfAsset(a as unknown as Record<string, unknown>));
  },
  async putPdf(asset, file) {
    const d = getDb();
    // a copy of the bytes: Safari's IndexedDB can keep picked Files as references that read back empty
    const blob = new Blob([await file.arrayBuffer()], { type: "application/pdf" });
    await d.transaction("rw", d.pdfAssets, d.pdfBlobs, async () => {
      await d.pdfBlobs.put({ id: asset.id, blob });
      await d.pdfAssets.put(asset);
    });
  },
  async getPdfBlob(id) {
    return (await getDb().pdfBlobs.get(id))?.blob;
  },

  async putImage(id, noteId, blob) {
    await getDb().imageBlobs.put({ id, noteId, blob });
  },
  async getImageBlob(id) {
    return (await getDb().imageBlobs.get(id))?.blob;
  },

  async listHistory(limit) {
    const col = getDb().history.orderBy("timestamp").reverse();
    const rows = limit && limit > 0 ? await col.limit(limit).toArray() : await col.toArray();
    return rows.map((h) => normalizeHistoryEntry(h as unknown as Record<string, unknown>));
  },
  async putHistoryEntry(entry) {
    await getDb().history.put(entry);
  },
  async deleteHistoryEntries(ids) {
    if (ids.length) await getDb().history.bulkDelete(ids);
  },
  async pruneHistoryBefore(cutoffIso) {
    const d = getDb();
    const expired = (await d.history.where("timestamp").below(cutoffIso).primaryKeys()) as string[];
    if (expired.length) await d.history.bulkDelete(expired);
    return expired;
  },

  async exportAll() {
    const d = getDb();
    const [universes, nodes, edges, semesters, events, notes, noteLinks, notebookPages, pdfAssets] = await Promise.all([
      dexieRepository.listUniverses(),
      d.nodes.toArray(),
      d.edges.toArray(),
      dexieRepository.listSemesters(),
      dexieRepository.listEvents(),
      d.notes.toArray(),
      dexieRepository.listNoteLinks(),
      d.notebookPages.toArray(),
      d.pdfAssets.toArray(),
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
      notebookPages: notebookPages.map((p) => normalizePage(p as unknown as Record<string, unknown>)),
      pdfAssets: pdfAssets.map((a) => normalizePdfAsset(a as unknown as Record<string, unknown>)),
    };
  },
  async importAll(data: BackupFile, mode) {
    const d = getDb();
    const nodes = data.nodes.map((n) => normalizeNode(n as unknown as Record<string, unknown>));
    const edges = (data.edges ?? []).map((e) => normalizeEdge(e as unknown as Record<string, unknown>));
    const universes = data.universes.map((u) => normalizeUniverse(u as unknown as Record<string, unknown>));
    const notes = (data.notes ?? []).map((n) => normalizeNote({ content: null, ...(n as unknown as Record<string, unknown>) }));
    const noteLinks = (data.noteLinks ?? []).map((l) => normalizeNoteLink(l as unknown as Record<string, unknown>));
    const pages = (data.notebookPages ?? []).map((p) => normalizePage(p as unknown as Record<string, unknown>));
    const assets = (data.pdfAssets ?? []).map((a) => normalizePdfAsset(a as unknown as Record<string, unknown>));
    const tables = [d.universes, d.nodes, d.edges, d.semesters, d.events, d.notes, d.noteLinks, d.notebookPages, d.pdfAssets, d.pdfBlobs, d.imageBlobs];
    await d.transaction("rw", tables, async () => {
      if (mode === "replace") {
        await Promise.all([
          d.universes.clear(),
          d.nodes.clear(),
          d.edges.clear(),
          d.semesters.clear(),
          d.events.clear(),
          d.notes.clear(),
          d.noteLinks.clear(),
          d.notebookPages.clear(),
          d.pdfAssets.clear(),
          d.pdfBlobs.clear(),
          d.imageBlobs.clear(),
        ]);
      }
      await d.universes.bulkPut(universes);
      await d.nodes.bulkPut(nodes);
      await d.edges.bulkPut(edges);
      await d.semesters.bulkPut(data.semesters ?? []);
      await d.events.bulkPut(data.events ?? []);
      await d.notes.bulkPut(notes);
      await d.noteLinks.bulkPut(noteLinks);
      await d.notebookPages.bulkPut(pages);
      // backups carry no PDF files: the details stay so the pages can say which file is missing
      await d.pdfAssets.bulkPut(assets);
    });
  },
};
