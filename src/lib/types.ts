export type TaskStatus = "todo" | "doing" | "done";
export type NodeKind = "main" | "task";
export type TaskType = "task" | "assignment";
export type CardShape = "rounded" | "sharp" | "pill" | "bubble";

export type SpaceType = "project" | "subject";

/** A project or a subject (one table, so both get the same Plan / List / Calendar views). */
export interface Universe {
  id: string;
  type: SpaceType;
  name: string;
  description: string;
  icon: string;
  color: string;
  /** subject only: course code ("SE101"), teacher, usual room, and the semester it belongs to */
  code: string;
  teacher: string;
  room: string;
  semesterId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Semester {
  id: string;
  /** e.g. "1/2569" or "Fall 2026" */
  name: string;
  /** YYYY-MM-DD, inclusive */
  startsOn: string;
  endsOn: string;
  createdAt: string;
  updatedAt: string;
}

export type StudyEventKind = "class" | "exam";

/** A weekly class (repeats on `weekday` through the semester) or a one-off exam (on `date`). */
export interface StudyEvent {
  id: string;
  spaceId: string;
  kind: StudyEventKind;
  /** "" = no label of its own */
  title: string;
  /** class: 0 = Sunday ... 6 = Saturday */
  weekday: number | null;
  /** exam: YYYY-MM-DD */
  date: string | null;
  /** HH:mm; an exam may not have a time yet */
  startTime: string | null;
  endTime: string | null;
  location: string;
  /** exam: what it covers */
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type NoteKind = "lecture" | "assignment" | "exam" | "general";

export const NOTE_KINDS: { value: NoteKind; label: string }[] = [
  { value: "lecture", label: "Lecture" },
  { value: "assignment", label: "Assignment" },
  { value: "exam", label: "Exam prep" },
  { value: "general", label: "General" },
];

/** A note of its own (not a task's page), optionally inside a subject or project. */
export interface Note {
  id: string;
  /** subject or project; null = not filed yet */
  spaceId: string | null;
  kind: NoteKind;
  title: string;
  /** BlockNote document JSON. Lists in the store leave it out (undefined); open the note to load it. */
  content?: unknown[] | null;
  /** text of the content, for previews and search */
  plainText: string;
  createdAt: string;
  updatedAt: string;
}

/** A note attached to a task. id = `${noteId}_${taskId}`, so the same pair is always one link. */
export interface NoteTaskLink {
  id: string;
  noteId: string;
  taskId: string;
  createdAt: string;
}

export interface TaskLink {
  id: string;
  url: string;
  kind: "canva" | "link";
  title: string;
}

export interface TaskSource {
  type: "notion" | "gcal";
  id: string;
  url?: string;
}

/** 0 = no priority, 1 = urgent, 2 = high, 3 = medium, 4 = low (lower number = more important) */
export type Priority = 0 | 1 | 2 | 3 | 4;

export const PRIORITIES: { value: Priority; label: string; short: string }[] = [
  { value: 1, label: "Urgent", short: "P1" },
  { value: 2, label: "High", short: "P2" },
  { value: 3, label: "Medium", short: "P3" },
  { value: 4, label: "Low", short: "P4" },
];

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskNode {
  id: string;
  /** project the task belongs to; null = Inbox (captured, not sorted yet) */
  universeId: string | null;
  kind: NodeKind;
  /** an assignment is a task with something to hand in */
  taskType: TaskType;
  title: string;
  icon: string;
  /** "" = theme default */
  color: string;
  /** null = use the default shape from Settings */
  shape: CardShape | null;
  status: TaskStatus;
  priority: Priority;
  /** how long it should take, in minutes; null = not estimated */
  estimateMin: number | null;
  /** small steps inside the task (not separate tasks) */
  checklist: ChecklistItem[];
  /** YYYY-MM-DD */
  date: string | null;
  /** HH:mm */
  startTime: string | null;
  endTime: string | null;
  /** BlockNote document JSON */
  content: unknown[] | null;
  links: TaskLink[];
  position: { x: number; y: number };
  collapsed: boolean;
  gcalEventId: string | null;
  source: TaskSource | null;
  createdAt: string;
  updatedAt: string;
}

/** source = the task that must be done first, target = the task it leads to */
export interface TaskEdge {
  id: string;
  universeId: string;
  source: string;
  target: string;
  /** flow = target waits for source to be done; group = just organizes (imports) */
  kind?: "flow" | "group";
  createdAt: string;
}

export interface BackupFile {
  app: "todo-universe";
  version: 2;
  exportedAt: string;
  universes: Universe[];
  nodes: TaskNode[];
  edges: TaskEdge[];
  /** added in week 5; older backups don't have them */
  semesters?: Semester[];
  events?: StudyEvent[];
  /** added in week 6 */
  notes?: Note[];
  noteLinks?: NoteTaskLink[];
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "Doing",
  done: "Done",
};

export const STATUSES: TaskStatus[] = ["todo", "doing", "done"];
