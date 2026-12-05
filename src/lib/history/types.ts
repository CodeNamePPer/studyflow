import type {
  ChecklistItem,
  Note,
  NoteTaskLink,
  Semester,
  StudyEvent,
  TaskEdge,
  TaskLink,
  TaskNode,
  Universe,
} from "../types.ts";

/*
  Core types & constants for the History & Rollback engine.
  Uses relative .ts imports only (no "@/" aliases) so `node --test` can load these files directly.
*/

export const HISTORY_RETENTION_DAYS = 30;
export const COALESCE_WINDOW_MS = 5_000;
export const HISTORY_TITLE_MAX = 200;

export type HistoryAction = "create" | "update" | "delete" | "revert";
export type HistoryEntityType = "task" | "universe" | "note" | "semester" | "event";

export const HISTORY_ACTIONS: readonly HistoryAction[] = ["create", "update", "delete", "revert"];
export const HISTORY_ENTITY_TYPES: readonly HistoryEntityType[] = ["task", "universe", "note", "semester", "event"];

export type EntitySnapshotMap = {
  task: TaskNode;
  universe: Universe;
  note: Note;
  semester: Semester;
  event: StudyEvent;
};

export type EntitySnapshot = EntitySnapshotMap[HistoryEntityType];

export type DiffChangeKind = "added" | "removed" | "changed";

export interface ChecklistItemDiff {
  id: string;
  text: string;
  kind: "added" | "removed" | "toggled" | "renamed";
  beforeText?: string;
  afterText?: string;
  beforeDone?: boolean;
  afterDone?: boolean;
}

export interface FieldDiff {
  /** Stable machine field key so UI can localize field labels and enum values cleanly. */
  field: string;
  kind: DiffChangeKind;
  before: unknown;
  after: unknown;
  /** Populated when field === "checklist" for granular item-level UI rendering. */
  checklistDiffs?: ChecklistItemDiff[];
}

export interface HistoryRelatedData {
  /** Preserved cascade children on delete so restore recovers structural integrity. */
  nodes?: TaskNode[];
  edges?: TaskEdge[];
  events?: StudyEvent[];
  notes?: Note[];
  noteLinks?: NoteTaskLink[];
  /** For semester deletion: universe IDs that previously pointed to this semester. */
  affectedUniverseIds?: string[];
}

export interface HistoryMetadata {
  /** Subtype hint: "project"|"subject" (universe), "text"|"notebook" (note), "class"|"exam" (event), "task"|"assignment" (task). */
  subtype?: string;
  /** Human-readable parent name at the time of the event (useful even if parent is later deleted). */
  parentTitle?: string;
  /** Preserved related/cascaded records for safe restore. */
  related?: HistoryRelatedData;
  /** Number of rapid consecutive edits coalesced into this entry (>= 1). */
  coalescedCount?: number;
  /** When action === "revert" and a deleted parent was restored alongside this entity. */
  restoredParentId?: string;
  /** When action === "revert" and a missing parent was detached (Inbox / Unfiled / no semester). */
  detachedFromMissingParent?: boolean;
}

export interface HistoryEntry<T extends HistoryEntityType = HistoryEntityType> {
  id: string;
  /** ISO timestamp of when the change occurred (or latest coalesced edit). */
  timestamp: string;
  /** ISO timestamp of last modification to this history record (used by sync LWW). */
  updatedAt: string;
  action: HistoryAction;
  entityType: T;
  entityId: string;
  /** Display title/name at the time of the event (<= 200 chars). */
  entityTitle: string;
  /** Parent entity id if applicable (task.universeId, note.spaceId, event.spaceId, universe.semesterId). */
  parentId: string | null;
  /** Snapshot immediately before the change (null for create). */
  before: EntitySnapshotMap[T] | null;
  /** Snapshot immediately after the change (null for delete). */
  after: EntitySnapshotMap[T] | null;
  /** Precomputed field-level diffs between before and after. */
  diffs: FieldDiff[];
  /** Set when action === "revert": the HistoryEntry.id that was reverted. */
  revertedFromId?: string | null;
  metadata?: HistoryMetadata;
}

export interface HistoryFilter {
  entityTypes?: HistoryEntityType[];
  actions?: HistoryAction[];
  entityId?: string;
  parentId?: string;
  query?: string;
  fromIso?: string;
  toIso?: string;
}

export type RevertWarningCode =
  | "missing_parent_universe"
  | "missing_parent_semester"
  | "missing_parent_unrecoverable"
  | "will_delete_entity"
  | "will_restore_entity"
  | "will_restore_cascade_children"
  | "partial_notebook_assets"
  | "no_changes_needed";

export interface RevertWarning {
  code: RevertWarningCode;
  severity: "info" | "warning" | "blocking";
  parentType?: HistoryEntityType;
  parentId?: string;
  parentTitle?: string;
  canRestoreParent?: boolean;
  affectedCount?: number;
}

export type RevertParentStrategy = "restore_parent" | "detach_to_inbox";

export interface RevertOptions {
  parentStrategy?: RevertParentStrategy;
}

export interface RestoredParentSummary {
  entityType: HistoryEntityType;
  entityId: string;
  title: string;
}

export interface RevertPreview {
  entryId: string;
  entityType: HistoryEntityType;
  entityId: string;
  entityTitle: string;
  /** What reverting this entry will actually do relative to current live state. */
  effect: "restore" | "update" | "delete" | "noop";
  /** Convenience boolean matching effect === "noop". */
  isNoOp: boolean;
  canRevert: boolean;
  /** Current live state of the entity (null if currently deleted). */
  currentSnapshot: EntitySnapshot | null;
  /** Resulting state of the entity after revert (null if reverting a create -> delete). */
  targetSnapshot: EntitySnapshot | null;
  /** Field-level diffs from currentSnapshot -> targetSnapshot. */
  diffs: FieldDiff[];
  warnings: RevertWarning[];
  /** Available parent handling strategies when a required/referenced parent is missing. */
  availableParentStrategies?: RevertParentStrategy[];
  recommendedParentStrategy?: RevertParentStrategy;
  /** Parents that will be restored automatically under the selected/recommended strategy. */
  willRestoreParents?: RestoredParentSummary[];
}

export interface RevertResult {
  ok: boolean;
  reason?: string;
  revertEntryId?: string;
  restoredParentEntryId?: string;
}

export interface LiveEntityState {
  universes: Record<string, Universe>;
  nodes: Record<string, TaskNode>;
  edges: Record<string, TaskEdge>;
  semesters: Record<string, Semester>;
  events: Record<string, StudyEvent>;
  notes: Record<string, Note>;
  noteLinks: Record<string, NoteTaskLink>;
}

export interface RevertMutations {
  putSemesters: Semester[];
  putUniverses: Universe[];
  putNodes: TaskNode[];
  putEdges: TaskEdge[];
  putEvents: StudyEvent[];
  putNotes: Note[];
  putNoteLinks: NoteTaskLink[];
  deleteSemesters: string[];
  deleteUniverses: string[];
  deleteNodes: string[];
  deleteEvents: string[];
  deleteNotes: string[];
}

export interface RevertPlan {
  ok: boolean;
  reason?: string;
  preview: RevertPreview;
  mutations: RevertMutations;
  /** Brand-new `revert` history entries to append (parent restore entry first if any, then target). */
  newEntries: HistoryEntry[];
  revertEntryId?: string;
  restoredParentEntryId?: string;
}

/** Minimal repository port consumed by the DI history controller (Repository satisfies this). */
export interface HistoryRepoPort {
  listHistory(limit?: number): Promise<HistoryEntry[]>;
  putHistoryEntry(entry: HistoryEntry): Promise<void>;
  deleteHistoryEntries(ids: string[]): Promise<void>;
  pruneHistoryBefore(cutoffIso: string): Promise<string[]>;

  putSemester(semester: Semester): Promise<void>;
  deleteSemester(id: string): Promise<void>;
  putUniverse(universe: Universe): Promise<void>;
  deleteUniverse(id: string): Promise<void>;
  putNodes(nodes: TaskNode[]): Promise<void>;
  deleteNodes(ids: string[]): Promise<void>;
  putEdges(edges: TaskEdge[]): Promise<void>;
  putEvents(events: StudyEvent[]): Promise<void>;
  deleteEvents(ids: string[]): Promise<void>;
  getNote(id: string): Promise<Note | undefined>;
  putNotes(notes: Note[]): Promise<void>;
  deleteNotes(ids: string[]): Promise<void>;
  putNoteLinks(links: NoteTaskLink[]): Promise<void>;
}

export type { ChecklistItem, Note, NoteTaskLink, Semester, StudyEvent, TaskEdge, TaskLink, TaskNode, Universe };
