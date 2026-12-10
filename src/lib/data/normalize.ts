import {
  A4,
  type CornerRadii,
  type DiagramNodeMeta,
  type DiagramShadow,
  type DiagramShapeType,
  type EdgeFlowAnimation,
  type EdgeFlowDirection,
  type EdgeFlowSpeed,
  type EdgeFlowStyle,
  type EdgeMarkerType,
  type EdgePathType,
  type HandleSide,
  type NodeKind,
  type Note,
  type NotebookPage,
  type NoteTaskLink,
  type PaperColor,
  type PaperTemplate,
  type PdfAsset,
  type Semester,
  type StrokeStyle,
  type StudyEvent,
  type TaskEdge,
  type TaskNode,
  type TaskStatus,
  type Universe,
} from "../types.ts";
import { normalizeItems } from "../ink/items.ts";
export { normalizeHistoryEntry } from "../history/codec.ts";

const ICON_NAMES = new Set([
  "list-todo", "circle-check", "pin", "star", "flame", "zap", "target", "rocket", "briefcase", "book-open",
  "laptop", "code", "palette", "pen-tool", "phone", "mail", "shopping-cart", "wallet", "dumbbell", "utensils",
  "coffee", "house", "plane", "camera", "music", "gamepad-2", "graduation-cap", "lightbulb", "brain", "sparkles",
  "calendar", "compass", "trophy", "flag", "heart", "flower-2", "leaf", "sun", "moon", "inbox", "database",
  "file-text", "server", "cpu", "terminal", "network", "cloud", "smartphone", "shield", "calculator", "sigma",
  "chart-line", "atom", "flask-conical", "microscope", "globe", "languages", "scale",
]);

const EMOJI_TO_ICON: Record<string, string> = {
  "📝": "list-todo", "✅": "circle-check", "📌": "pin", "⭐": "star", "🌟": "sparkles", "🔥": "flame",
  "⚡": "zap", "🎯": "target", "🚀": "rocket", "💼": "briefcase", "📚": "book-open", "💻": "laptop",
  "🎨": "palette", "📞": "phone", "✉️": "mail", "🛒": "shopping-cart", "🏃": "dumbbell", "💪": "dumbbell",
  "🍜": "utensils", "🧹": "house", "💡": "lightbulb", "🎵": "music", "📅": "calendar", "🧠": "brain",
  "🌸": "flower-2", "🌙": "moon", "🧭": "compass", "🏆": "trophy", "🗂️": "database", "📥": "inbox",
  "⚔️": "zap", "🐉": "flame", "🛡️": "flag", "🗡️": "zap", "🔮": "sparkles", "🎮": "gamepad-2",
  "✈️": "plane", "📷": "camera", "☕": "coffee", "🏠": "house", "❤️": "heart", "🌿": "leaf", "☀️": "sun",
};

function toIconName(value: string | null | undefined): string {
  if (!value) return "list-todo";
  if (ICON_NAMES.has(value)) return value;
  return EMOJI_TO_ICON[value] ?? "list-todo";
}

const NODE_KINDS = new Set<NodeKind>(["main", "task", "shape", "group", "text"]);
const DIAGRAM_SHAPES = new Set<DiagramShapeType>([
  "rect",
  "rounded",
  "diamond",
  "stadium",
  "parallelogram",
  "cylinder",
  "circle",
  "hexagon",
  "document",
  "cloud",
  "sticky",
]);
const STROKE_STYLES = new Set<StrokeStyle>(["solid", "dashed", "dotted"]);
const DIAGRAM_SHADOWS = new Set<DiagramShadow>(["none", "soft", "strong"]);
const TEXT_ALIGNS = new Set<"left" | "center" | "right">(["left", "center", "right"]);
const FONT_SIZES = new Set<"sm" | "md" | "lg">(["sm", "md", "lg"]);
const EDGE_KINDS = new Set<NonNullable<TaskEdge["kind"]>>(["flow", "group", "diagram"]);
const HANDLE_SIDES = new Set<HandleSide>(["top", "right", "bottom", "left"]);
const EDGE_PATH_TYPES = new Set<EdgePathType>(["bezier", "straight", "smoothstep", "step"]);
const EDGE_MARKER_TYPES = new Set<EdgeMarkerType>(["none", "arrow", "arrowclosed"]);
const EDGE_FLOW_STYLES = new Set<EdgeFlowStyle>(["dots", "dash", "pulse"]);
const EDGE_FLOW_DIRECTIONS = new Set<EdgeFlowDirection>(["forward", "reverse", "both"]);
const EDGE_FLOW_SPEEDS = new Set<EdgeFlowSpeed>(["slow", "normal", "fast"]);

const LEGACY_STATUS: Record<string, TaskStatus> = {
  locked: "todo",
  unlocked: "todo",
  in_progress: "doing",
  mastered: "done",
  todo: "todo",
  doing: "doing",
  done: "done",
};

export function normalizeDiagramMeta(raw: unknown): DiagramNodeMeta | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;
  const meta: DiagramNodeMeta = {};
  if (typeof d.shapeType === "string" && DIAGRAM_SHAPES.has(d.shapeType as DiagramShapeType)) {
    meta.shapeType = d.shapeType as DiagramShapeType;
  }
  if (typeof d.width === "number" && Number.isFinite(d.width) && d.width > 0) {
    meta.width = Math.round(Math.max(40, Math.min(2400, d.width)));
  }
  if (typeof d.height === "number" && Number.isFinite(d.height) && d.height > 0) {
    meta.height = Math.round(Math.max(24, Math.min(2400, d.height)));
  }
  if (typeof d.borderRadius === "number" && Number.isFinite(d.borderRadius) && d.borderRadius >= 0) {
    meta.borderRadius = Math.round(Math.min(400, d.borderRadius));
  }
  if (d.cornerRadii && typeof d.cornerRadii === "object" && !Array.isArray(d.cornerRadii)) {
    const cr = d.cornerRadii as Record<string, unknown>;
    const toCorner = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v) && v >= 0
        ? Math.round(Math.min(400, v))
        : null;
    const tl = toCorner(cr.tl);
    const tr = toCorner(cr.tr);
    const br = toCorner(cr.br);
    const bl = toCorner(cr.bl);
    if (tl !== null && tr !== null && br !== null && bl !== null) {
      const radii: CornerRadii = { tl, tr, br, bl };
      meta.cornerRadii = radii;
    }
  }
  if (typeof d.fill === "string") {
    meta.fill = d.fill.trim().slice(0, 40);
  }
  if (typeof d.stroke === "string") {
    meta.stroke = d.stroke.trim().slice(0, 40);
  }
  if (typeof d.strokeStyle === "string" && STROKE_STYLES.has(d.strokeStyle as StrokeStyle)) {
    meta.strokeStyle = d.strokeStyle as StrokeStyle;
  }
  if (typeof d.strokeWidth === "number" && Number.isFinite(d.strokeWidth) && d.strokeWidth >= 0) {
    meta.strokeWidth = Math.round(Math.min(8, d.strokeWidth) * 100) / 100;
  }
  if (typeof d.opacity === "number" && Number.isFinite(d.opacity)) {
    meta.opacity = Math.round(Math.max(0.1, Math.min(1, d.opacity)) * 100) / 100;
  }
  if (typeof d.shadow === "string" && DIAGRAM_SHADOWS.has(d.shadow as DiagramShadow)) {
    meta.shadow = d.shadow as DiagramShadow;
  }
  if (typeof d.textAlign === "string" && TEXT_ALIGNS.has(d.textAlign as "left" | "center" | "right")) {
    meta.textAlign = d.textAlign as "left" | "center" | "right";
  }
  if (typeof d.fontSize === "string" && FONT_SIZES.has(d.fontSize as "sm" | "md" | "lg")) {
    meta.fontSize = d.fontSize as "sm" | "md" | "lg";
  }
  if (typeof d.subtitle === "string") {
    meta.subtitle = d.subtitle.trim().slice(0, 200);
  }
  return Object.keys(meta).length ? meta : null;
}

/**
 * Brings any stored node up to the current TaskNode shape.
 * Handles v1 data (skill statuses, xp, dueDate) from the first version of the app.
 */
export function normalizeNode(raw: Record<string, unknown>): TaskNode {
  const r = raw as Partial<TaskNode> & Record<string, unknown>;
  return {
    id: String(r.id),
    universeId: r.universeId == null || r.universeId === "" ? null : String(r.universeId),
    kind: typeof r.kind === "string" && NODE_KINDS.has(r.kind as NodeKind) ? (r.kind as NodeKind) : "task",
    taskType: r.taskType === "assignment" ? "assignment" : "task",
    title: typeof r.title === "string" ? r.title : "Untitled",
    icon: toIconName(typeof r.icon === "string" ? r.icon : null),
    color: typeof r.color === "string" ? r.color : "",
    shape: (r.shape as TaskNode["shape"]) ?? null,
    status: LEGACY_STATUS[String(r.status)] ?? "todo",
    priority: ([0, 1, 2, 3, 4].includes(Number(r.priority)) ? Number(r.priority) : 0) as TaskNode["priority"],
    estimateMin: Number(r.estimateMin) > 0 ? Math.round(Number(r.estimateMin)) : null,
    checklist: Array.isArray(r.checklist)
      ? (r.checklist as TaskNode["checklist"]).filter((c) => c && typeof c.text === "string").map((c) => ({ id: String(c.id), text: c.text, done: !!c.done }))
      : [],
    date: (r.date as string | null) ?? (typeof r.dueDate === "string" ? r.dueDate : null) ?? null,
    startTime: (r.startTime as string | null) ?? null,
    endTime: (r.endTime as string | null) ?? null,
    content: Array.isArray(r.content) ? r.content : null,
    links: Array.isArray(r.links) ? r.links : [],
    position: r.position ?? { x: 0, y: 0 },
    collapsed: !!r.collapsed,
    diagram: normalizeDiagramMeta(r.diagram),
    gcalEventId: (r.gcalEventId as string | null) ?? null,
    source: (r.source as TaskNode["source"]) ?? null,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : new Date().toISOString(),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date().toISOString(),
  };
}

export function normalizeEdge(raw: Record<string, unknown>): TaskEdge {
  const r = raw as Partial<TaskEdge> & Record<string, unknown>;
  const edge: TaskEdge = {
    id: String(r.id),
    universeId: String(r.universeId ?? ""),
    source: String(r.source ?? ""),
    target: String(r.target ?? ""),
    kind: typeof r.kind === "string" && EDGE_KINDS.has(r.kind as NonNullable<TaskEdge["kind"]>)
      ? (r.kind as NonNullable<TaskEdge["kind"]>)
      : "flow",
    createdAt: typeof r.createdAt === "string" ? r.createdAt : new Date().toISOString(),
  };
  if (typeof r.sourceHandle === "string" && HANDLE_SIDES.has(r.sourceHandle as HandleSide)) {
    edge.sourceHandle = r.sourceHandle as HandleSide;
  }
  if (typeof r.targetHandle === "string" && HANDLE_SIDES.has(r.targetHandle as HandleSide)) {
    edge.targetHandle = r.targetHandle as HandleSide;
  }
  if (typeof r.label === "string") {
    const label = r.label.trim().slice(0, 80);
    if (label) edge.label = label;
  }
  if (typeof r.pathType === "string" && EDGE_PATH_TYPES.has(r.pathType as EdgePathType)) {
    edge.pathType = r.pathType as EdgePathType;
  }
  if (typeof r.strokeStyle === "string" && STROKE_STYLES.has(r.strokeStyle as StrokeStyle)) {
    edge.strokeStyle = r.strokeStyle as StrokeStyle;
  }
  if (typeof r.color === "string") {
    const color = r.color.trim().slice(0, 40);
    if (color) edge.color = color;
  }
  if (typeof r.markerStart === "string" && EDGE_MARKER_TYPES.has(r.markerStart as EdgeMarkerType)) {
    edge.markerStart = r.markerStart as EdgeMarkerType;
  }
  if (typeof r.markerEnd === "string" && EDGE_MARKER_TYPES.has(r.markerEnd as EdgeMarkerType)) {
    edge.markerEnd = r.markerEnd as EdgeMarkerType;
  }
  if (r.flowAnimation && typeof r.flowAnimation === "object" && !Array.isArray(r.flowAnimation)) {
    const fa = r.flowAnimation as unknown as Record<string, unknown>;
    const flowAnimation: EdgeFlowAnimation = {
      enabled: Boolean(fa.enabled),
      style: typeof fa.style === "string" && EDGE_FLOW_STYLES.has(fa.style as EdgeFlowStyle) ? (fa.style as EdgeFlowStyle) : "dots",
      direction:
        typeof fa.direction === "string" && EDGE_FLOW_DIRECTIONS.has(fa.direction as EdgeFlowDirection)
          ? (fa.direction as EdgeFlowDirection)
          : "forward",
      speed: typeof fa.speed === "string" && EDGE_FLOW_SPEEDS.has(fa.speed as EdgeFlowSpeed) ? (fa.speed as EdgeFlowSpeed) : "normal",
    };
    edge.flowAnimation = flowAnimation;
  }
  return edge;
}

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const stamp = (v: unknown) => (typeof v === "string" ? v : new Date().toISOString());
const timeOrNull = (v: unknown) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : null);

/** Projects saved before week 5 have no type or subject fields. */
export function normalizeUniverse(raw: Record<string, unknown>): Universe {
  const r = raw as Partial<Universe>;
  return {
    id: String(r.id),
    type: r.type === "subject" ? "subject" : "project",
    name: str(r.name, "Untitled"),
    description: str(r.description),
    icon: toIconName(typeof r.icon === "string" ? r.icon : null),
    color: str(r.color, "#3e63dd"),
    code: str(r.code),
    teacher: str(r.teacher),
    room: str(r.room),
    semesterId: typeof r.semesterId === "string" && r.semesterId ? r.semesterId : null,
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
}

export function normalizeSemester(raw: Record<string, unknown>): Semester {
  const r = raw as Partial<Semester>;
  return {
    id: String(r.id),
    name: str(r.name, "Semester"),
    startsOn: str(r.startsOn).slice(0, 10),
    endsOn: str(r.endsOn).slice(0, 10),
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
}

export function normalizeEvent(raw: Record<string, unknown>): StudyEvent {
  const r = raw as Partial<StudyEvent>;
  const weekday = Number(r.weekday);
  return {
    id: String(r.id),
    spaceId: String(r.spaceId),
    kind: r.kind === "exam" ? "exam" : "class",
    title: str(r.title),
    weekday: r.weekday != null && weekday >= 0 && weekday <= 6 ? weekday : null,
    date: typeof r.date === "string" && r.date ? r.date.slice(0, 10) : null,
    startTime: timeOrNull(r.startTime),
    endTime: timeOrNull(r.endTime),
    location: str(r.location),
    notes: str(r.notes),
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
}

const NOTE_KIND = new Set(["lecture", "assignment", "exam", "general"]);

/** A copy of the note without its content (what lists and the store keep). */
export function withoutContent(note: Note): Note {
  const copy = { ...note };
  delete copy.content;
  return copy;
}

/** `content` stays undefined when the stored row has no such key (list rows without the body). */
export function normalizeNote(raw: Record<string, unknown>): Note {
  const r = raw as Partial<Note>;
  const note: Note = {
    id: String(r.id),
    spaceId: typeof r.spaceId === "string" && r.spaceId ? r.spaceId : null,
    kind: NOTE_KIND.has(String(r.kind)) ? (r.kind as Note["kind"]) : "general",
    title: str(r.title),
    plainText: str(r.plainText),
    cover: typeof r.cover === "string" && r.cover ? r.cover.slice(0, 250_000) : null,
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
  if (r.format === "notebook") note.format = "notebook";
  if ("content" in raw) note.content = Array.isArray(r.content) ? r.content : null;
  return note;
}

export function normalizeNoteLink(raw: Record<string, unknown>): NoteTaskLink {
  const r = raw as Partial<NoteTaskLink>;
  return { id: String(r.id), noteId: String(r.noteId), taskId: String(r.taskId), createdAt: stamp(r.createdAt) };
}

const TEMPLATES = new Set(["blank", "lined", "grid", "dotted"]);
const PAPER_COLORS_SET = new Set(["white", "cream", "yellow", "sky", "dark"]);
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const size = (v: unknown, fallback: number) => Math.max(36, Math.min(14400, num(v, fallback)));

export function normalizePage(raw: Record<string, unknown>): NotebookPage {
  const r = raw as Partial<NotebookPage>;
  const pdfId = typeof r.pdfId === "string" && r.pdfId ? r.pdfId : null;
  return {
    id: String(r.id),
    noteId: String(r.noteId),
    order: num(r.order, 0),
    template: TEMPLATES.has(String(r.template)) ? (r.template as PaperTemplate) : "blank",
    paperColor: PAPER_COLORS_SET.has(String(r.paperColor)) ? (r.paperColor as PaperColor) : "white",
    width: size(r.width, A4.width),
    height: size(r.height, A4.height),
    pdfId,
    pdfPage: pdfId && typeof r.pdfPage === "number" && r.pdfPage >= 1 ? Math.floor(r.pdfPage) : null,
    strokes: str(r.strokes),
    items: normalizeItems(r.items),
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
}

export function normalizePdfAsset(raw: Record<string, unknown>): PdfAsset {
  const r = raw as Partial<PdfAsset>;
  return {
    id: String(r.id),
    noteId: String(r.noteId),
    name: str(r.name, "document.pdf").slice(0, 200),
    size: Math.max(0, num(r.size, 0)),
    pageCount: Math.max(0, Math.floor(num(r.pageCount, 0))),
    createdAt: stamp(r.createdAt),
  };
}
