import type { PageItem } from "@/lib/ink/items";

export type TaskStatus = "todo" | "doing" | "done";
export type NodeKind = "main" | "task" | "shape" | "group" | "text";
export type TaskType = "task" | "assignment";
export type CardShape = "rounded" | "sharp" | "pill" | "bubble";

export type HandleSide = "top" | "right" | "bottom" | "left";

export type DiagramShapeType =
  | "rect"
  | "rounded"
  | "diamond"
  | "stadium"
  | "parallelogram"
  | "cylinder"
  | "circle"
  | "hexagon"
  | "document"
  | "cloud"
  | "sticky";

export type StrokeStyle = "solid" | "dashed" | "dotted";

export interface CornerRadii {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

export type DiagramShadow = "none" | "soft" | "strong";

export interface DiagramNodeMeta {
  shapeType?: DiagramShapeType;
  width?: number;
  height?: number;
  /** Uniform corner radius in px */
  borderRadius?: number;
  /** Independent 4-corner radii in px (overrides `borderRadius` when defined) */
  cornerRadii?: CornerRadii;
  /** palette color id (e.g. "slate" | "sky" | "emerald" | "amber" | "violet" | "rose" | "") or hex */
  fill?: string;
  /** "" = default line/ink, or palette color id / hex */
  stroke?: string;
  strokeStyle?: StrokeStyle;
  /** Outline thickness in px (0 = none, 1 = thin, 1.5 = normal, 3 = bold; default 1.5) */
  strokeWidth?: number;
  /** Shape visual opacity in [0.1, 1] (default 1) */
  opacity?: number;
  /** Drop shadow preset (default "none") */
  shadow?: DiagramShadow;
  textAlign?: "left" | "center" | "right";
  fontSize?: "sm" | "md" | "lg";
  subtitle?: string;
}

export type EdgePathType = "bezier" | "straight" | "smoothstep" | "step";
export type EdgeMarkerType = "none" | "arrow" | "arrowclosed";
export type EdgeFlowStyle = "dots" | "dash" | "pulse";
export type EdgeFlowDirection = "forward" | "reverse" | "both";
export type EdgeFlowSpeed = "slow" | "normal" | "fast";

export interface EdgeFlowAnimation {
  enabled: boolean;
  style: EdgeFlowStyle;
  direction: EdgeFlowDirection;
  speed: EdgeFlowSpeed;
}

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

/** text = BlockNote rich text; notebook = handwritten pages (ink, optionally over PDF pages). */
export type NoteFormat = "text" | "notebook";

/** A note of its own (not a task's page), optionally inside a subject or project. */
export interface Note {
  id: string;
  /** missing = text (notes saved before notebooks existed) */
  format?: NoteFormat;
  /** subject or project; null = not filed yet */
  spaceId: string | null;
  kind: NoteKind;
  title: string;
  /** BlockNote document JSON. Lists in the store leave it out (undefined); open the note to load it. */
  content?: unknown[] | null;
  /** text of the content, for previews and search */
  plainText: string;
  /** null / undefined = show first page content preview; preset id or data:image/... URL = custom cover */
  cover?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteCoverPreset {
  id: string;
  label: string;
  bg: string;
  spine: string;
  band?: string;
  plaqueBg: string;
  plaqueText: string;
  pattern?: "grid" | "dots" | "lines";
}

export const NOTE_COVERS: NoteCoverPreset[] = [
  { id: "navy", label: "Classic Navy", bg: "#1e293b", spine: "#0f172a", plaqueBg: "#f8fafc", plaqueText: "#0f172a" },
  { id: "crimson", label: "Burgundy Red", bg: "#7f1d1d", spine: "#450a0a", plaqueBg: "#fef2f2", plaqueText: "#450a0a" },
  { id: "forest", label: "Forest Green", bg: "#14532d", spine: "#052e16", plaqueBg: "#f0fdf4", plaqueText: "#052e16" },
  { id: "amber", label: "Warm Ochre", bg: "#b45309", spine: "#78350f", plaqueBg: "#fffbeb", plaqueText: "#451a03" },
  { id: "charcoal", label: "Charcoal Minimal", bg: "#27272a", spine: "#09090b", plaqueBg: "#fafafa", plaqueText: "#18181b" },
  { id: "lavender", label: "Soft Lavender", bg: "#6d28d9", spine: "#4c1d95", plaqueBg: "#f5f3ff", plaqueText: "#2e1065" },
  { id: "sky", label: "Pastel Sky", bg: "#bae6fd", spine: "#0284c7", plaqueBg: "#ffffff", plaqueText: "#0c4a6e", pattern: "grid" },
  { id: "rose", label: "Dusty Rose", bg: "#fecdd3", spine: "#e11d48", plaqueBg: "#ffffff", plaqueText: "#881337", pattern: "dots" },
  { id: "kraft", label: "Kraft Paper", bg: "#c8a97e", spine: "#3f2e21", plaqueBg: "#faf5eb", plaqueText: "#291d12", pattern: "lines" },
  { id: "emerald", label: "Emerald Grid", bg: "#047857", spine: "#064e3b", plaqueBg: "#ecfdf5", plaqueText: "#064e3b", pattern: "grid" },
];

export type PaperTemplate = "blank" | "lined" | "grid" | "dotted";

export const PAPER_TEMPLATES: { value: PaperTemplate; label: string }[] = [
  { value: "blank", label: "Blank" },
  { value: "lined", label: "Lined" },
  { value: "grid", label: "Grid" },
  { value: "dotted", label: "Dotted" },
];

export type PaperColor = "white" | "cream" | "yellow" | "sky" | "dark";

export const PAPER_COLORS: { value: PaperColor; label: string; bg: string }[] = [
  { value: "white", label: "White paper", bg: "#ffffff" },
  { value: "cream", label: "Cream paper", bg: "#fbf6e8" },
  { value: "yellow", label: "Yellow paper", bg: "#fef6c7" },
  { value: "sky", label: "Blue paper", bg: "#eef5ff" },
  { value: "dark", label: "Dark paper", bg: "#1c222d" },
];

/** A4 in PDF points (1/72 inch). Page sizes and ink coordinates use points. */
export const A4 = { width: 595, height: 842 };

/** One page of a notebook. Ink lives here, not in the note, so a save sends only the page that changed. */
export interface NotebookPage {
  id: string;
  noteId: string;
  /** sort key; pages are shown by ascending order */
  order: number;
  template: PaperTemplate;
  paperColor?: PaperColor;
  /** points */
  width: number;
  height: number;
  /** the PDF this page shows under the ink (and which page of it, 1-based) */
  pdfId: string | null;
  pdfPage: number | null;
  /** encoded strokes (src/lib/ink/encode.ts) */
  strokes: string;
  /** non-stroke page items (text boxes, images) */
  items?: PageItem[];
  createdAt: string;
  updatedAt: string;
}

/** A PDF imported into a notebook. The file itself is stored separately (IndexedDB / Supabase Storage). */
export interface PdfAsset {
  id: string;
  noteId: string;
  name: string;
  /** bytes */
  size: number;
  pageCount: number;
  createdAt: string;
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
  diagram?: DiagramNodeMeta | null;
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
  /** flow = target waits for source; group = import grouping; diagram = freeform flowchart/architecture link (non-blocking, loops allowed) */
  kind?: "flow" | "group" | "diagram";
  sourceHandle?: HandleSide | null;
  targetHandle?: HandleSide | null;
  /** inline edge label, e.g. "Yes", "HTTP POST", "JSON" */
  label?: string;
  pathType?: EdgePathType;
  strokeStyle?: StrokeStyle;
  color?: string;
  markerStart?: EdgeMarkerType;
  markerEnd?: EdgeMarkerType;
  flowAnimation?: EdgeFlowAnimation | null;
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
  /** added in week 8 (PDF files themselves aren't in backups) */
  notebookPages?: NotebookPage[];
  pdfAssets?: PdfAsset[];
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "Doing",
  done: "Done",
};

export const STATUSES: TaskStatus[] = ["todo", "doing", "done"];
