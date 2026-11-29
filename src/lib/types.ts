export type TaskStatus = "todo" | "doing" | "done";
export type NodeKind = "main" | "task";
export type CardShape = "rounded" | "sharp" | "pill" | "bubble";

export interface Universe {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  createdAt: string;
  updatedAt: string;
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
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "Doing",
  done: "Done",
};

export const STATUSES: TaskStatus[] = ["todo", "doing", "done"];
