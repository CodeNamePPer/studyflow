import type { HistoryEntry } from "@/lib/history";
import type { BackupFile, Note, NotebookPage, NoteTaskLink, PdfAsset, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "@/lib/types";

/**
 * Storage contract. The app only talks to this interface, so swapping
 * IndexedDB for Supabase means writing one new adapter (see supabase/schema.sql).
 */
export interface Repository {
  listUniverses(): Promise<Universe[]>;
  getUniverse(id: string): Promise<Universe | undefined>;
  putUniverse(universe: Universe): Promise<void>;
  deleteUniverse(id: string): Promise<void>; // cascades nodes + edges + events + notes

  listNodes(universeId?: string): Promise<TaskNode[]>;
  putNodes(nodes: TaskNode[]): Promise<void>;
  deleteNodes(ids: string[]): Promise<void>; // cascades connected edges + note links

  listEdges(universeId?: string): Promise<TaskEdge[]>;
  putEdges(edges: TaskEdge[]): Promise<void>;
  deleteEdges(ids: string[]): Promise<void>;

  listSemesters(): Promise<Semester[]>;
  putSemester(semester: Semester): Promise<void>;
  deleteSemester(id: string): Promise<void>; // subjects keep existing, just without a semester

  listEvents(): Promise<StudyEvent[]>;
  putEvents(events: StudyEvent[]): Promise<void>;
  deleteEvents(ids: string[]): Promise<void>;

  /** Notes without their content (for lists). */
  listNotes(): Promise<Note[]>;
  /** One note with its content. */
  getNote(id: string): Promise<Note | undefined>;
  /** Each note must carry its content (the whole note is saved). */
  putNotes(notes: Note[]): Promise<void>;
  deleteNotes(ids: string[]): Promise<void>; // cascades its task links, notebook pages and PDFs

  listNoteLinks(): Promise<NoteTaskLink[]>;
  putNoteLinks(links: NoteTaskLink[]): Promise<void>;
  deleteNoteLinks(ids: string[]): Promise<void>;

  /** Pages of one notebook (signed in: refreshed from the account when online). */
  listPages(noteId: string): Promise<NotebookPage[]>;
  putPages(pages: NotebookPage[]): Promise<void>;
  deletePages(ids: string[]): Promise<void>;

  listPdfAssets(noteId: string): Promise<PdfAsset[]>;
  /** Saves the file and its details (signed in: the file is uploaded in the background). */
  putPdf(asset: PdfAsset, file: Blob): Promise<void>;
  /** The file, from this device or (signed in) downloaded once and kept. */
  getPdfBlob(id: string): Promise<Blob | undefined>;

  /** Saves an inserted image binary (signed in: uploaded in the background). */
  putImage(id: string, noteId: string, file: Blob): Promise<void>;
  /** The image binary, from this device or (signed in) downloaded once and kept. */
  getImageBlob(id: string): Promise<Blob | undefined>;

  /** History entries (newest first). */
  listHistory(limit?: number): Promise<HistoryEntry[]>;
  putHistoryEntry(entry: HistoryEntry): Promise<void>;
  deleteHistoryEntries(ids: string[]): Promise<void>;
  /** Deletes history entries with timestamp strictly older than `cutoffIso` and returns deleted ids. */
  pruneHistoryBefore(cutoffIso: string): Promise<string[]>;

  exportAll(): Promise<BackupFile>;
  importAll(data: BackupFile, mode: "replace" | "merge"): Promise<void>;
}
