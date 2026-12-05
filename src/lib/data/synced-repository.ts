"use client";

import Dexie, { type EntityTable } from "dexie";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { HistoryEntry } from "@/lib/history";
import type { BackupFile, Note, NotebookPage, NoteTaskLink, PdfAsset, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "@/lib/types";
import { useAuth } from "@/store/useAuth";
import { toast } from "@/store/useToast";
import type { ImageBlob, PdfBlob } from "./dexie-repository";
import {
  fromEventRow,
  fromHistoryRow,
  fromLinkRow,
  fromNoteLinkRow,
  fromNoteRow,
  fromPageRow,
  fromPdfRow,
  fromSemesterRow,
  fromSpaceRow,
  fromTaskRow,
  isNewerOrSame,
  toEventRow,
  toHistoryRow,
  toLinkRow,
  toNoteLinkRow,
  toNoteRow,
  toPageRow,
  toPdfRow,
  toSemesterRow,
  toSpaceRow,
  toTaskRow,
  type Row,
} from "./mappers";
import { emitNotebookRemote, IMAGE_BUCKET, imagePath, PDF_BUCKET, pdfPath } from "./notebook-events";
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

/*
  Signed-in storage:
  - reads come from a per-user IndexedDB cache (instant, works offline)
  - writes go to the cache and to an outbox that is sent to Supabase in order
  - realtime brings in changes from other devices; newer updatedAt wins
*/

type Table =
  | "spaces"
  | "tasks"
  | "task_links"
  | "semesters"
  | "events"
  | "notes"
  | "note_task_links"
  | "note_pages"
  | "pdf_assets"
  | "history_entries";
/**
 * One queued change. `storage` ops move PDF files: upload sends the cached file with that pdf id,
 * remove deletes files; `ids` are pdf ids.
 */
interface OutboxOp {
  seq?: number;
  table: Table | "storage" | "image_storage";
  op: "upsert" | "delete" | "upload" | "remove";
  rows?: Row[];
  ids?: string[];
}

class CacheDB extends Dexie {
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
  outbox!: EntityTable<OutboxOp, "seq">;
  constructor(name: string) {
    super(name);
    this.version(1).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId",
      edges: "id, universeId, source, target",
      outbox: "++seq",
    });
    this.version(2).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      outbox: "++seq",
    });
    this.version(3).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      notes: "id, spaceId, updatedAt",
      noteLinks: "id, noteId, taskId",
      outbox: "++seq",
    });
    // notebooks: pages are cached per notebook when it's opened; PDF files once downloaded
    this.version(4).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      notes: "id, spaceId, updatedAt",
      noteLinks: "id, noteId, taskId",
      notebookPages: "id, noteId",
      pdfAssets: "id, noteId",
      pdfBlobs: "id",
      outbox: "++seq",
    });
    // v5: notebook image binaries
    this.version(5).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId",
      edges: "id, universeId, source, target",
      semesters: "id",
      events: "id, spaceId",
      notes: "id, spaceId, updatedAt",
      noteLinks: "id, noteId, taskId",
      notebookPages: "id, noteId",
      pdfAssets: "id, noteId",
      pdfBlobs: "id",
      imageBlobs: "id, noteId",
      outbox: "++seq",
    });
    // v6: history & rollback entries
    this.version(6).stores({
      universes: "id, updatedAt",
      nodes: "id, universeId",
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
      outbox: "++seq",
    });
  }
}

export interface RemoteChange {
  universes?: Universe[];
  nodes?: TaskNode[];
  edges?: TaskEdge[];
  semesters?: Semester[];
  events?: StudyEvent[];
  /** without content, like the store keeps them */
  notes?: Note[];
  noteLinks?: NoteTaskLink[];
  history?: HistoryEntry[];
  deleted?: {
    universes?: string[];
    nodes?: string[];
    edges?: string[];
    semesters?: string[];
    events?: string[];
    notes?: string[];
    noteLinks?: string[];
    history?: string[];
  };
}

export interface SyncedRepository extends Repository {
  flush: () => Promise<void>;
  dispose: () => void;
}

const isNetworkError = (e: unknown) => {
  const msg = String((e as { message?: string })?.message ?? e);
  return !navigator.onLine || /fetch|network|load failed|timeout/i.test(msg);
};

export function createSyncedRepository(
  sb: SupabaseClient,
  userId: string,
  onRemote: (change: RemoteChange) => void,
): SyncedRepository {
  const db = new CacheDB(`studyflow-cache-${userId}`);
  let disposed = false;
  let flushing: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let initial: Promise<void> | null = null;
  let channel: RealtimeChannel | null = null;
  let warnedError = false;

  const setPending = async () => useAuth.getState().set({ pending: await db.outbox.count() });

  /** Cached pages, PDFs and images of these notes; returns the pdf & image ids (inside a transaction with those tables). */
  const deleteNotebookCache = async (noteIds: string[]) => {
    if (!noteIds.length) return { pdfIds: [] as string[], imageIds: [] as string[] };
    const pdfIds = (await db.pdfAssets.where("noteId").anyOf(noteIds).primaryKeys()) as string[];
    const imageIds = (await db.imageBlobs.where("noteId").anyOf(noteIds).primaryKeys()) as string[];
    await db.pdfBlobs.bulkDelete(pdfIds);
    await db.pdfAssets.bulkDelete(pdfIds);
    await db.imageBlobs.bulkDelete(imageIds);
    await db.notebookPages.where("noteId").anyOf(noteIds).delete();
    return { pdfIds, imageIds };
  };

  /** Rows of one notebook from the server, or null when offline / changes are still queued. */
  const fetchForNote = async (table: "note_pages" | "pdf_assets", noteId: string, columns = "*") => {
    if (!navigator.onLine) return null;
    await flush();
    if ((await db.outbox.count()) > 0) return null;
    const out: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select(columns).eq("note_id", noteId).range(from, from + 999);
      if (error) throw error;
      out.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < 1000) break;
    }
    return out;
  };

  /* ---------- outbox ---------- */

  const enqueue = async (op: OutboxOp) => {
    await db.outbox.add(op);
    await setPending();
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => void flush(), 250);
  };

  /** Send queued changes in order. Consecutive ops on the same table+kind go in one request. */
  const flush = (): Promise<void> => {
    if (flushing) return flushing;
    flushing = (async () => {
      try {
        while (!disposed) {
          const ops = await db.outbox.orderBy("seq").limit(200).toArray();
          if (!ops.length) break;
          const first = ops[0];
          const batch = [first];
          for (const o of ops.slice(1)) {
            if (o.table !== first.table || o.op !== first.op) break;
            batch.push(o);
          }
          useAuth.getState().set({ sync: "syncing" });
          let error: { message: string } | null = null;
          if (first.table === "storage") {
            error = await runStorage(first.op, [...new Set(batch.flatMap((o) => o.ids ?? []))]);
          } else if (first.table === "image_storage") {
            error = await runImageStorage(first.op, [...new Set(batch.flatMap((o) => o.ids ?? []))]);
          } else if (first.op === "upsert") {
            // later edits of the same row replace earlier ones
            const byId = new Map<string, Row>();
            for (const o of batch) for (const r of o.rows ?? []) byId.set(String(r.id), r);
            ({ error } = await sb.from(first.table).upsert([...byId.values()]));
          } else {
            const ids = [...new Set(batch.flatMap((o) => o.ids ?? []))];
            ({ error } = await sb.from(first.table).delete().in("id", ids));
          }
          if (error) {
            if (isNetworkError(error)) throw error;
            // the server rejected this change (e.g. a constraint). Keep the local copy, drop the request, carry on.
            const pgErr = error as { message?: string; code?: string; details?: string; hint?: string };
            console.error("Sync rejected", first.table, first.op, {
              code: pgErr.code,
              message: pgErr.message,
              details: pgErr.details,
              hint: pgErr.hint,
            });
            if (!warnedError) toast(`One change couldn’t be saved to your account: ${error.message}`, "error");
            warnedError = true;
          }
          await db.outbox.bulkDelete(batch.map((o) => o.seq!));
          await setPending();
        }
        useAuth.getState().set({ sync: "idle" });
      } catch (e) {
        useAuth.getState().set({ sync: isNetworkError(e) ? "offline" : "error" });
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(() => void flush(), 15_000);
      } finally {
        flushing = null;
      }
    })();
    return flushing;
  };

  /** PDF file uploads and removals. Network failures throw (the op stays queued); other errors are returned. */
  const runStorage = async (op: OutboxOp["op"], pdfIds: string[]): Promise<{ message: string } | null> => {
    const bucket = sb.storage.from(PDF_BUCKET);
    if (op === "remove") {
      const { error } = await bucket.remove(pdfIds.map((id) => pdfPath(userId, id)));
      if (error && isNetworkError(error)) throw error;
      return error;
    }
    for (const id of pdfIds) {
      const file = (await db.pdfBlobs.get(id))?.blob;
      if (!file) continue; // deleted before it was sent
      // Send raw bytes, not the Blob: supabase-js wraps Blobs in FormData, and Safari sends
      // an empty body for Blobs read back from IndexedDB ("No content provided", 400).
      const bytes = await file.arrayBuffer();
      if (!bytes.byteLength) return { message: "PDF file is empty on this device" };
      const { error } = await bucket.upload(pdfPath(userId, id), bytes, { upsert: true, contentType: "application/pdf" });
      if (error) {
        if (isNetworkError(error)) throw error;
        return error;
      }
    }
    return null;
  };

  /**
   * PDFs this device has the file for but the server doesn't (an earlier upload was rejected
   * or lost): queue them again so other devices can download them. Checked once per pdf per session.
   */
  const checkedUploads = new Set<string>();
  const reuploadMissing = async (pdfIds: string[]) => {
    try {
      const ids = pdfIds.filter((id) => !checkedUploads.has(id));
      if (!ids.length || !navigator.onLine) return;
      const local = (await db.pdfBlobs.bulkGet(ids)).filter((b) => b?.blob?.size).map((b) => b!.id);
      if (!local.length) return;
      const { data, error } = await sb.storage.from(PDF_BUCKET).list(userId, { limit: 1000, search: "" });
      if (error) return;
      const onServer = new Set((data ?? []).map((o) => o.name));
      for (const id of ids) checkedUploads.add(id);
      const missing = local.filter((id) => !onServer.has(`${id}.pdf`));
      if (missing.length) await enqueue({ table: "storage", op: "upload", ids: missing });
    } catch (e) {
      console.warn("PDF upload check failed:", e);
    }
  };

  /** Image file uploads and removals. Network failures throw (the op stays queued); other errors are returned. */
  const runImageStorage = async (op: OutboxOp["op"], imageIds: string[]): Promise<{ message: string } | null> => {
    const bucket = sb.storage.from(IMAGE_BUCKET);
    if (op === "remove") {
      const { error } = await bucket.remove(imageIds.map((id) => imagePath(userId, id)));
      if (error && isNetworkError(error)) throw error;
      return error;
    }
    for (const id of imageIds) {
      const file = (await db.imageBlobs.get(id))?.blob;
      if (!file) continue;
      const { error } = await bucket.upload(imagePath(userId, id), file, {
        upsert: true,
        contentType: file.type || "image/webp",
      });
      if (error) {
        if (isNetworkError(error)) throw error;
        return error;
      }
    }
    return null;
  };

  const onOnline = () => void flush();
  window.addEventListener("online", onOnline);

  /* ---------- first load: push what's queued, then pull everything ---------- */

  const fetchAll = async (table: Table) => {
    const out: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select("*").range(from, from + 999);
      if (error) throw error;
      out.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return out;
  };

  const initialSync = () =>
    (initial ??= (async () => {
      try {
        await flush();
        if ((await db.outbox.count()) > 0) return; // still offline: keep using the cache
        useAuth.getState().set({ sync: "syncing" });
        const [spaces, tasks, links, semesters, events, notes, noteLinks, historyRows] = await Promise.all([
          fetchAll("spaces"),
          fetchAll("tasks"),
          fetchAll("task_links"),
          fetchAll("semesters"),
          fetchAll("events"),
          fetchAll("notes"),
          fetchAll("note_task_links"),
          fetchAll("history_entries").catch((err) => {
            console.warn("History sync skipped:", err);
            return null;
          }),
        ]);
        const tables = [db.universes, db.nodes, db.edges, db.semesters, db.events, db.notes, db.noteLinks, db.history];
        await db.transaction("rw", tables, async () => {
          await Promise.all([
            db.universes.clear(),
            db.nodes.clear(),
            db.edges.clear(),
            db.semesters.clear(),
            db.events.clear(),
            db.notes.clear(),
            db.noteLinks.clear(),
          ]);
          await db.universes.bulkPut(spaces.map(fromSpaceRow));
          await db.nodes.bulkPut(tasks.map(fromTaskRow));
          await db.edges.bulkPut(links.map(fromLinkRow));
          await db.semesters.bulkPut(semesters.map(fromSemesterRow));
          await db.events.bulkPut(events.map(fromEventRow));
          await db.notes.bulkPut(notes.map(fromNoteRow));
          await db.noteLinks.bulkPut(noteLinks.map(fromNoteLinkRow));
          if (historyRows !== null) {
            await db.history.clear();
            await db.history.bulkPut(historyRows.map(fromHistoryRow));
          }
        });
        // notebook pages and PDFs load per notebook; drop cached ones whose note is gone
        const noteIds = new Set(notes.map((r) => String(r.id)));
        const orphanPages = (await db.notebookPages.toArray()).filter((p) => !noteIds.has(p.noteId)).map((p) => p.id);
        const orphanPdfs = (await db.pdfAssets.toArray()).filter((a) => !noteIds.has(a.noteId)).map((a) => a.id);
        await db.transaction("rw", db.notebookPages, db.pdfAssets, db.pdfBlobs, async () => {
          await db.notebookPages.bulkDelete(orphanPages);
          await db.pdfAssets.bulkDelete(orphanPdfs);
          await db.pdfBlobs.bulkDelete(orphanPdfs);
        });
        useAuth.getState().set({ sync: "idle" });
        // files this device imported but the server never got (any notebook, not just the open one)
        void reuploadMissing((await db.pdfBlobs.toCollection().primaryKeys()) as string[]);
      } catch (e) {
        console.warn("Using cached data:", e);
        useAuth.getState().set({ sync: isNetworkError(e) ? "offline" : "error" });
      }
      subscribe();
    })());

  /* ---------- realtime ---------- */

  const subscribe = () => {
    if (channel || disposed) return;
    const filter = `user_id=eq.${userId}`;
    // unique topic per connection: supabase-js reuses channels by name, and a channel that's
    // already subscribed (e.g. from a previous sign-in or a remount) can't take new listeners
    channel = sb
      .channel(`sync:${userId}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "spaces", filter }, (p) =>
        void handle("spaces", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter }, (p) =>
        void handle("tasks", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "task_links", filter }, (p) =>
        void handle("task_links", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "semesters", filter }, (p) =>
        void handle("semesters", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "events", filter }, (p) =>
        void handle("events", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "notes", filter }, (p) =>
        void handle("notes", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "note_task_links", filter }, (p) =>
        void handle("note_task_links", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "note_pages", filter }, (p) =>
        void handle("note_pages", p.eventType, p.new as Row, p.old as Row),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "history_entries", filter }, (p) =>
        void handle("history_entries", p.eventType, p.new as Row, p.old as Row),
      )
      .subscribe();
  };

  const handle = async (table: Table, event: string, row: Row, old: Row) => {
    if (event === "DELETE") {
      const id = String(old?.id ?? "");
      if (!id) return;
      if (table === "spaces") {
        await db.universes.delete(id);
        onRemote({ deleted: { universes: [id] } });
      } else if (table === "tasks") {
        await db.nodes.delete(id);
        onRemote({ deleted: { nodes: [id] } });
      } else if (table === "semesters") {
        await db.semesters.delete(id);
        onRemote({ deleted: { semesters: [id] } });
      } else if (table === "events") {
        await db.events.delete(id);
        onRemote({ deleted: { events: [id] } });
      } else if (table === "notes") {
        await db.transaction("rw", [db.notes, db.noteLinks, db.notebookPages, db.pdfAssets, db.pdfBlobs], async () => {
          await db.noteLinks.where("noteId").equals(id).delete();
          await deleteNotebookCache([id]);
          await db.notes.delete(id);
        });
        onRemote({ deleted: { notes: [id] } });
        emitNotebookRemote({ deletedNotes: [id] });
      } else if (table === "note_pages") {
        await db.notebookPages.delete(id);
        emitNotebookRemote({ deletedPages: [id] });
      } else if (table === "note_task_links") {
        await db.noteLinks.delete(id);
        onRemote({ deleted: { noteLinks: [id] } });
      } else if (table === "history_entries") {
        await db.history.delete(id);
        onRemote({ deleted: { history: [id] } });
      } else {
        await db.edges.delete(id);
        onRemote({ deleted: { edges: [id] } });
      }
      return;
    }
    if (table === "spaces") {
      const u = fromSpaceRow(row);
      if (!isNewerOrSame(u.updatedAt, (await db.universes.get(u.id))?.updatedAt)) return;
      await db.universes.put(u);
      onRemote({ universes: [u] });
    } else if (table === "tasks") {
      const n = fromTaskRow(row);
      if (!isNewerOrSame(n.updatedAt, (await db.nodes.get(n.id))?.updatedAt)) return;
      await db.nodes.put(n);
      onRemote({ nodes: [n] });
    } else if (table === "semesters") {
      const m = fromSemesterRow(row);
      if (!isNewerOrSame(m.updatedAt, (await db.semesters.get(m.id))?.updatedAt)) return;
      await db.semesters.put(m);
      onRemote({ semesters: [m] });
    } else if (table === "events") {
      const e = fromEventRow(row);
      if (!isNewerOrSame(e.updatedAt, (await db.events.get(e.id))?.updatedAt)) return;
      await db.events.put(e);
      onRemote({ events: [e] });
    } else if (table === "notes") {
      const n = fromNoteRow(row);
      if (!isNewerOrSame(n.updatedAt, (await db.notes.get(n.id))?.updatedAt)) return;
      await db.notes.put(n);
      onRemote({ notes: [withoutContent(n)] });
    } else if (table === "note_task_links") {
      const l = fromNoteLinkRow(row);
      await db.noteLinks.put(l);
      onRemote({ noteLinks: [l] });
    } else if (table === "note_pages") {
      const p = fromPageRow(row);
      const cur = await db.notebookPages.get(p.id);
      // our own write coming back, or older than what we have
      if (cur && (cur.updatedAt === p.updatedAt || !isNewerOrSame(p.updatedAt, cur.updatedAt))) return;
      await db.notebookPages.put(p);
      emitNotebookRemote({ pages: [p] });
    } else if (table === "pdf_assets") {
      await db.pdfAssets.put(fromPdfRow(row));
    } else if (table === "history_entries") {
      const h = fromHistoryRow(row);
      const cur = await db.history.get(h.id);
      if (!isNewerOrSame(h.updatedAt, cur?.updatedAt)) return;
      await db.history.put(h);
      onRemote({ history: [h] });
    } else {
      const e = fromLinkRow(row);
      await db.edges.put(e);
      onRemote({ edges: [e] });
    }
  };

  /* ---------- Repository ---------- */

  const repo: SyncedRepository = {
    async listUniverses() {
      await initialSync();
      const rows = await db.universes.orderBy("updatedAt").reverse().toArray();
      return rows.map((u) => normalizeUniverse(u as unknown as Record<string, unknown>));
    },
    async getUniverse(id) {
      const u = await db.universes.get(id);
      return u && normalizeUniverse(u as unknown as Record<string, unknown>);
    },
    async putUniverse(u) {
      await db.universes.put(u);
      await enqueue({ table: "spaces", op: "upsert", rows: [toSpaceRow(u)] });
    },
    async deleteUniverse(id) {
      let pdfIds: string[] = [];
      let imageIds: string[] = [];
      const tables = [db.universes, db.nodes, db.edges, db.events, db.notes, db.noteLinks, db.notebookPages, db.pdfAssets, db.pdfBlobs, db.imageBlobs];
      await db.transaction("rw", tables, async () => {
        const taskIds = (await db.nodes.where("universeId").equals(id).primaryKeys()) as string[];
        const noteIds = (await db.notes.where("spaceId").equals(id).primaryKeys()) as string[];
        await db.noteLinks.where("taskId").anyOf(taskIds).delete();
        await db.noteLinks.where("noteId").anyOf(noteIds).delete();
        ({ pdfIds, imageIds } = await deleteNotebookCache(noteIds));
        await db.notes.bulkDelete(noteIds);
        await db.nodes.where("universeId").equals(id).delete();
        await db.edges.where("universeId").equals(id).delete();
        await db.events.where("spaceId").equals(id).delete();
        await db.universes.delete(id);
      });
      await enqueue({ table: "spaces", op: "delete", ids: [id] }); // tasks, links, events + notes cascade on the server
      if (pdfIds.length) await enqueue({ table: "storage", op: "remove", ids: pdfIds }); // files don't cascade
      if (imageIds.length) await enqueue({ table: "image_storage", op: "remove", ids: imageIds });
    },

    async listNodes(universeId) {
      await initialSync();
      const rows = universeId ? await db.nodes.where("universeId").equals(universeId).toArray() : await db.nodes.toArray();
      return rows.map((n) => normalizeNode(n as unknown as Record<string, unknown>));
    },
    async putNodes(nodes) {
      if (!nodes.length) return;
      await db.nodes.bulkPut(nodes);
      await enqueue({ table: "tasks", op: "upsert", rows: nodes.map(toTaskRow) });
    },
    async deleteNodes(ids) {
      if (!ids.length) return;
      await db.transaction("rw", [db.nodes, db.edges, db.noteLinks], async () => {
        await db.noteLinks.where("taskId").anyOf(ids).delete();
        await db.edges.where("source").anyOf(ids).delete();
        await db.edges.where("target").anyOf(ids).delete();
        await db.nodes.bulkDelete(ids);
      });
      await enqueue({ table: "tasks", op: "delete", ids }); // note links cascade on the server
    },

    async listEdges(universeId) {
      await initialSync();
      const rows = universeId ? await db.edges.where("universeId").equals(universeId).toArray() : await db.edges.toArray();
      return rows.map((e) => normalizeEdge(e as unknown as Record<string, unknown>));
    },
    async putEdges(edges) {
      if (!edges.length) return;
      await db.edges.bulkPut(edges);
      await enqueue({ table: "task_links", op: "upsert", rows: edges.map(toLinkRow) });
    },
    async deleteEdges(ids) {
      if (!ids.length) return;
      await db.edges.bulkDelete(ids);
      await enqueue({ table: "task_links", op: "delete", ids });
    },

    async listSemesters() {
      await initialSync();
      const rows = await db.semesters.toArray();
      return rows.map((m) => normalizeSemester(m as unknown as Record<string, unknown>));
    },
    async putSemester(m) {
      await db.semesters.put(m);
      await enqueue({ table: "semesters", op: "upsert", rows: [toSemesterRow(m)] });
    },
    async deleteSemester(id) {
      await db.transaction("rw", db.universes, db.semesters, async () => {
        await db.universes.filter((u) => u.semesterId === id).modify({ semesterId: null });
        await db.semesters.delete(id);
      });
      await enqueue({ table: "semesters", op: "delete", ids: [id] }); // spaces.semester_id is set null on the server
    },

    async listEvents() {
      await initialSync();
      const rows = await db.events.toArray();
      return rows.map((e) => normalizeEvent(e as unknown as Record<string, unknown>));
    },
    async putEvents(events) {
      if (!events.length) return;
      await db.events.bulkPut(events);
      await enqueue({ table: "events", op: "upsert", rows: events.map(toEventRow) });
    },
    async deleteEvents(ids) {
      if (!ids.length) return;
      await db.events.bulkDelete(ids);
      await enqueue({ table: "events", op: "delete", ids });
    },

    async listNotes() {
      await initialSync();
      const rows = await db.notes.toArray();
      return rows.map((n) => withoutContent(normalizeNote(n as unknown as Record<string, unknown>)));
    },
    async getNote(id) {
      const n = await db.notes.get(id);
      return n && normalizeNote({ content: null, ...(n as unknown as Record<string, unknown>) });
    },
    async putNotes(notes) {
      if (!notes.length) return;
      const full = notes.map((n) => ({ ...n, content: n.content ?? null }));
      await db.notes.bulkPut(full);
      await enqueue({ table: "notes", op: "upsert", rows: full.map(toNoteRow) });
    },
    async deleteNotes(ids) {
      if (!ids.length) return;
      let pdfIds: string[] = [];
      let imageIds: string[] = [];
      await db.transaction("rw", [db.notes, db.noteLinks, db.notebookPages, db.pdfAssets, db.pdfBlobs, db.imageBlobs], async () => {
        await db.noteLinks.where("noteId").anyOf(ids).delete();
        ({ pdfIds, imageIds } = await deleteNotebookCache(ids));
        await db.notes.bulkDelete(ids);
      });
      await enqueue({ table: "notes", op: "delete", ids }); // links, pages and PDF rows cascade on the server
      if (pdfIds.length) await enqueue({ table: "storage", op: "remove", ids: pdfIds });
      if (imageIds.length) await enqueue({ table: "image_storage", op: "remove", ids: imageIds });
    },

    async listPages(noteId) {
      await initialSync();
      try {
        // only what changed: ids + times first, then the full rows that are new or newer
        const remote = await fetchForNote("note_pages", noteId, "id, updated_at");
        if (remote) {
          const cached = new Map((await db.notebookPages.where("noteId").equals(noteId).toArray()).map((p) => [p.id, p]));
          const want = remote.filter((r) => {
            const c = cached.get(String(r.id));
            return !c || Date.parse(String(r.updated_at)) > Date.parse(c.updatedAt);
          });
          const fresh: NotebookPage[] = [];
          for (let i = 0; i < want.length; i += 100) {
            const ids = want.slice(i, i + 100).map((r) => String(r.id));
            const { data, error } = await sb.from("note_pages").select("*").in("id", ids);
            if (error) throw error;
            fresh.push(...(data ?? []).map((r) => fromPageRow(r as Row)));
          }
          const onServer = new Set(remote.map((r) => String(r.id)));
          await db.transaction("rw", db.notebookPages, async () => {
            await db.notebookPages.bulkDelete([...cached.keys()].filter((id) => !onServer.has(id)));
            await db.notebookPages.bulkPut(fresh);
          });
        }
      } catch (e) {
        console.warn("Using cached pages:", e);
      }
      const rows = await db.notebookPages.where("noteId").equals(noteId).toArray();
      return rows.map((p) => normalizePage(p as unknown as Record<string, unknown>));
    },
    async putPages(pages) {
      if (!pages.length) return;
      await db.notebookPages.bulkPut(pages);
      await enqueue({ table: "note_pages", op: "upsert", rows: pages.map(toPageRow) });
    },
    async deletePages(ids) {
      if (!ids.length) return;
      await db.notebookPages.bulkDelete(ids);
      await enqueue({ table: "note_pages", op: "delete", ids });
    },

    async listPdfAssets(noteId) {
      await initialSync();
      try {
        const remote = await fetchForNote("pdf_assets", noteId);
        if (remote) await db.pdfAssets.bulkPut(remote.map(fromPdfRow));
      } catch (e) {
        console.warn("Using cached PDF list:", e);
      }
      const rows = await db.pdfAssets.where("noteId").equals(noteId).toArray();
      void reuploadMissing(rows.map((a) => a.id));
      return rows.map((a) => normalizePdfAsset(a as unknown as Record<string, unknown>));
    },
    async putPdf(asset, file) {
      // store a copy of the bytes, not the picked File: Safari keeps Files in IndexedDB as
      // references that can read back empty later
      const blob = new Blob([await file.arrayBuffer()], { type: "application/pdf" });
      await db.transaction("rw", db.pdfAssets, db.pdfBlobs, async () => {
        await db.pdfBlobs.put({ id: asset.id, blob });
        await db.pdfAssets.put(asset);
      });
      // the file first, so another device never sees a PDF it can't download yet
      await enqueue({ table: "storage", op: "upload", ids: [asset.id] });
      await enqueue({ table: "pdf_assets", op: "upsert", rows: [toPdfRow(asset)] });
    },
    async getPdfBlob(id) {
      const cached = (await db.pdfBlobs.get(id))?.blob;
      if (cached || !navigator.onLine) return cached;
      const { data, error } = await sb.storage.from(PDF_BUCKET).download(pdfPath(userId, id));
      if (error || !data) {
        console.warn("PDF download failed:", error);
        return undefined;
      }
      await db.pdfBlobs.put({ id, blob: data });
      return data;
    },

    async putImage(id, noteId, file) {
      await db.imageBlobs.put({ id, noteId, blob: file });
      await enqueue({ table: "image_storage", op: "upload", ids: [id] });
    },
    async getImageBlob(id) {
      const cached = (await db.imageBlobs.get(id))?.blob;
      if (cached || !navigator.onLine) return cached;
      const { data, error } = await sb.storage.from(IMAGE_BUCKET).download(imagePath(userId, id));
      if (error || !data) {
        console.warn("Image download failed:", error);
        return undefined;
      }
      await db.imageBlobs.put({ id, noteId: "", blob: data });
      return data;
    },

    async listNoteLinks() {
      await initialSync();
      const rows = await db.noteLinks.toArray();
      return rows.map((l) => normalizeNoteLink(l as unknown as Record<string, unknown>));
    },
    async putNoteLinks(links) {
      if (!links.length) return;
      await db.noteLinks.bulkPut(links);
      await enqueue({ table: "note_task_links", op: "upsert", rows: links.map(toNoteLinkRow) });
    },
    async deleteNoteLinks(ids) {
      if (!ids.length) return;
      await db.noteLinks.bulkDelete(ids);
      await enqueue({ table: "note_task_links", op: "delete", ids });
    },

    async listHistory(limit) {
      await initialSync();
      const col = db.history.orderBy("timestamp").reverse();
      const rows = limit && limit > 0 ? await col.limit(limit).toArray() : await col.toArray();
      return rows.map((h) => normalizeHistoryEntry(h as unknown as Record<string, unknown>));
    },
    async putHistoryEntry(entry) {
      await db.history.put(entry);
      await enqueue({ table: "history_entries", op: "upsert", rows: [toHistoryRow(entry)] });
    },
    async deleteHistoryEntries(ids) {
      if (!ids.length) return;
      await db.history.bulkDelete(ids);
      await enqueue({ table: "history_entries", op: "delete", ids });
    },
    async pruneHistoryBefore(cutoffIso) {
      const expired = (await db.history.where("timestamp").below(cutoffIso).primaryKeys()) as string[];
      if (!expired.length) return [];
      await db.history.bulkDelete(expired);
      await enqueue({ table: "history_entries", op: "delete", ids: expired });
      return expired;
    },

    async exportAll() {
      const [universes, nodes, edges, semesters, events, notes, noteLinks] = await Promise.all([
        repo.listUniverses(),
        db.nodes.toArray(),
        db.edges.toArray(),
        repo.listSemesters(),
        repo.listEvents(),
        db.notes.toArray(),
        repo.listNoteLinks(),
      ]);
      // pages are cached per notebook, so read every notebook's pages (refreshed when online)
      const notebookPages: NotebookPage[] = [];
      const pdfAssets: PdfAsset[] = [];
      for (const n of notes.filter((x) => x.format === "notebook")) {
        notebookPages.push(...(await repo.listPages(n.id)));
        pdfAssets.push(...(await repo.listPdfAssets(n.id)));
      }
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
        notebookPages,
        pdfAssets,
      };
    },

    async importAll(data: BackupFile, mode) {
      if (mode === "replace") {
        const existing = await db.universes.toCollection().primaryKeys();
        const existingNotes = await db.notes.toCollection().primaryKeys();
        const tables = [db.universes, db.nodes, db.edges, db.semesters, db.events, db.notes, db.noteLinks, db.notebookPages, db.pdfAssets, db.pdfBlobs, db.imageBlobs];
        await db.transaction("rw", tables, async () => {
          await Promise.all(tables.map((t) => t.clear()));
        });
        if (existingNotes.length) await enqueue({ table: "notes", op: "delete", ids: existingNotes as string[] });
        if (existing.length) await enqueue({ table: "spaces", op: "delete", ids: existing as string[] });
      }
      const nodes = data.nodes.map((n) => normalizeNode(n as unknown as Record<string, unknown>));
      const spaceIds = new Set(data.universes.map((u) => u.id));
      // tasks of the imported projects, plus Inbox tasks (no project)
      const nodeIds = new Set(nodes.filter((n) => n.universeId === null || spaceIds.has(n.universeId)).map((n) => n.id));
      // parents before children so foreign keys are satisfied on the server
      const semesterIds = new Set((data.semesters ?? []).map((m) => m.id));
      for (const m of data.semesters ?? []) await repo.putSemester(m);
      for (const u of data.universes) {
        const n = normalizeUniverse(u as unknown as Record<string, unknown>);
        // a semester that isn't part of this import may not exist in the account
        const known = !n.semesterId || semesterIds.has(n.semesterId) || !!(await db.semesters.get(n.semesterId));
        await repo.putUniverse(known ? n : { ...n, semesterId: null });
      }
      await repo.putNodes(nodes.filter((n) => nodeIds.has(n.id)));
      const edges = (data.edges ?? []).map((e) => normalizeEdge(e as unknown as Record<string, unknown>));
      await repo.putEdges(edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target)));
      await repo.putEvents((data.events ?? []).filter((e) => spaceIds.has(e.spaceId)));
      // notes of the imported spaces, plus notes not filed in any space
      const notes = (data.notes ?? [])
        .map((n) => normalizeNote({ content: null, ...(n as unknown as Record<string, unknown>) }))
        .filter((n) => n.spaceId === null || spaceIds.has(n.spaceId));
      const noteIds = new Set(notes.map((n) => n.id));
      await repo.putNotes(notes);
      await repo.putNoteLinks(
        (data.noteLinks ?? [])
          .map((l) => normalizeNoteLink(l as unknown as Record<string, unknown>))
          .filter((l) => noteIds.has(l.noteId) && nodeIds.has(l.taskId)),
      );
      await repo.putPages(
        (data.notebookPages ?? []).map((p) => normalizePage(p as unknown as Record<string, unknown>)).filter((p) => noteIds.has(p.noteId)),
      );
      // details only (backups have no files); copyIntoAccount sends the files it has with putPdf
      const assets = (data.pdfAssets ?? []).map((a) => normalizePdfAsset(a as unknown as Record<string, unknown>)).filter((a) => noteIds.has(a.noteId));
      if (assets.length) {
        await db.pdfAssets.bulkPut(assets);
        await enqueue({ table: "pdf_assets", op: "upsert", rows: assets.map(toPdfRow) });
      }
      await flush();
    },

    flush,
    dispose() {
      disposed = true;
      window.removeEventListener("online", onOnline);
      if (retryTimer) clearTimeout(retryTimer);
      if (flushTimer) clearTimeout(flushTimer);
      if (channel) void sb.removeChannel(channel);
      db.close();
    },
  };

  void setPending();
  return repo;
}
