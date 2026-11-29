"use client";

import Dexie, { type EntityTable } from "dexie";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { BackupFile, Note, NoteTaskLink, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "@/lib/types";
import { useAuth } from "@/store/useAuth";
import { toast } from "@/store/useToast";
import {
  fromEventRow,
  fromLinkRow,
  fromNoteLinkRow,
  fromNoteRow,
  fromSemesterRow,
  fromSpaceRow,
  fromTaskRow,
  isNewerOrSame,
  toEventRow,
  toLinkRow,
  toNoteLinkRow,
  toNoteRow,
  toSemesterRow,
  toSpaceRow,
  toTaskRow,
  type Row,
} from "./mappers";
import { normalizeEvent, normalizeNode, normalizeNote, normalizeNoteLink, normalizeSemester, normalizeUniverse, withoutContent } from "./normalize";
import type { Repository } from "./repository";

/*
  Signed-in storage:
  - reads come from a per-user IndexedDB cache (instant, works offline)
  - writes go to the cache and to an outbox that is sent to Supabase in order
  - realtime brings in changes from other devices; newer updatedAt wins
*/

type Table = "spaces" | "tasks" | "task_links" | "semesters" | "events" | "notes" | "note_task_links";
interface OutboxOp {
  seq?: number;
  table: Table;
  op: "upsert" | "delete";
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
  deleted?: {
    universes?: string[];
    nodes?: string[];
    edges?: string[];
    semesters?: string[];
    events?: string[];
    notes?: string[];
    noteLinks?: string[];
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
          if (first.op === "upsert") {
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
            console.error("Sync rejected", first.table, first.op, error);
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
        const [spaces, tasks, links, semesters, events, notes, noteLinks] = await Promise.all([
          fetchAll("spaces"),
          fetchAll("tasks"),
          fetchAll("task_links"),
          fetchAll("semesters"),
          fetchAll("events"),
          fetchAll("notes"),
          fetchAll("note_task_links"),
        ]);
        const tables = [db.universes, db.nodes, db.edges, db.semesters, db.events, db.notes, db.noteLinks];
        await db.transaction("rw", tables, async () => {
          await Promise.all(tables.map((t) => t.clear()));
          await db.universes.bulkPut(spaces.map(fromSpaceRow));
          await db.nodes.bulkPut(tasks.map(fromTaskRow));
          await db.edges.bulkPut(links.map(fromLinkRow));
          await db.semesters.bulkPut(semesters.map(fromSemesterRow));
          await db.events.bulkPut(events.map(fromEventRow));
          await db.notes.bulkPut(notes.map(fromNoteRow));
          await db.noteLinks.bulkPut(noteLinks.map(fromNoteLinkRow));
        });
        useAuth.getState().set({ sync: "idle" });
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
        await db.transaction("rw", db.notes, db.noteLinks, async () => {
          await db.noteLinks.where("noteId").equals(id).delete();
          await db.notes.delete(id);
        });
        onRemote({ deleted: { notes: [id] } });
      } else if (table === "note_task_links") {
        await db.noteLinks.delete(id);
        onRemote({ deleted: { noteLinks: [id] } });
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
      await db.transaction("rw", [db.universes, db.nodes, db.edges, db.events, db.notes, db.noteLinks], async () => {
        const taskIds = (await db.nodes.where("universeId").equals(id).primaryKeys()) as string[];
        const noteIds = (await db.notes.where("spaceId").equals(id).primaryKeys()) as string[];
        await db.noteLinks.where("taskId").anyOf(taskIds).delete();
        await db.noteLinks.where("noteId").anyOf(noteIds).delete();
        await db.notes.bulkDelete(noteIds);
        await db.nodes.where("universeId").equals(id).delete();
        await db.edges.where("universeId").equals(id).delete();
        await db.events.where("spaceId").equals(id).delete();
        await db.universes.delete(id);
      });
      await enqueue({ table: "spaces", op: "delete", ids: [id] }); // tasks, links, events + notes cascade on the server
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
      return universeId ? db.edges.where("universeId").equals(universeId).toArray() : db.edges.toArray();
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
      await db.transaction("rw", db.notes, db.noteLinks, async () => {
        await db.noteLinks.where("noteId").anyOf(ids).delete();
        await db.notes.bulkDelete(ids);
      });
      await enqueue({ table: "notes", op: "delete", ids }); // links cascade on the server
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
      if (mode === "replace") {
        const existing = await db.universes.toCollection().primaryKeys();
        const existingNotes = await db.notes.toCollection().primaryKeys();
        const tables = [db.universes, db.nodes, db.edges, db.semesters, db.events, db.notes, db.noteLinks];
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
      await repo.putEdges(data.edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target)));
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
