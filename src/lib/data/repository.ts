import type { BackupFile, Note, NoteTaskLink, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "@/lib/types";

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
  deleteNotes(ids: string[]): Promise<void>; // cascades its task links

  listNoteLinks(): Promise<NoteTaskLink[]>;
  putNoteLinks(links: NoteTaskLink[]): Promise<void>;
  deleteNoteLinks(ids: string[]): Promise<void>;

  exportAll(): Promise<BackupFile>;
  importAll(data: BackupFile, mode: "replace" | "merge"): Promise<void>;
}
