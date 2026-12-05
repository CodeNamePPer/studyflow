import type { Note, NotebookPage, NoteTaskLink, PdfAsset, Semester, StudyEvent, TaskEdge, TaskNode, Universe } from "../types.ts";
export { fromHistoryRow, toHistoryRow } from "../history/codec.ts";
import {
  normalizeEdge,
  normalizeEvent,
  normalizeNode,
  normalizeNote,
  normalizeNoteLink,
  normalizePage,
  normalizePdfAsset,
  normalizeSemester,
  normalizeUniverse,
} from "./normalize.ts";

/** App objects <-> Supabase rows (supabase/migrations/*_phase0_core.sql). user_id is filled by the DB default. */

export type Row = Record<string, unknown>;

export const toSpaceRow = (u: Universe): Row => ({
  id: u.id,
  type: u.type ?? "project",
  name: u.name.trim() || "Untitled",
  description: u.description ?? "",
  icon: u.icon,
  color: u.color,
  code: (u.code ?? "").slice(0, 20),
  teacher: (u.teacher ?? "").slice(0, 120),
  room: (u.room ?? "").slice(0, 120),
  semester_id: u.semesterId ?? null,
  created_at: u.createdAt,
  updated_at: u.updatedAt,
});

export const fromSpaceRow = (r: Row): Universe =>
  normalizeUniverse({
    id: r.id,
    type: r.type,
    name: r.name,
    description: r.description,
    icon: r.icon,
    color: r.color,
    code: r.code,
    teacher: r.teacher,
    room: r.room,
    semesterId: r.semester_id,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

export const toSemesterRow = (m: Semester): Row => ({
  id: m.id,
  name: m.name.trim().slice(0, 60) || "Semester",
  starts_on: m.startsOn,
  ends_on: m.endsOn,
  created_at: m.createdAt,
  updated_at: m.updatedAt,
});

export const fromSemesterRow = (r: Row): Semester =>
  normalizeSemester({
    id: r.id,
    name: r.name,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

export const toEventRow = (e: StudyEvent): Row => ({
  id: e.id,
  space_id: e.spaceId,
  kind: e.kind,
  title: e.title.slice(0, 200),
  weekday: e.kind === "class" ? e.weekday : null,
  date: e.kind === "exam" ? e.date : null,
  start_time: e.startTime,
  end_time: e.endTime,
  location: e.location.slice(0, 120),
  notes: e.notes.slice(0, 2000),
  created_at: e.createdAt,
  updated_at: e.updatedAt,
});

export const fromEventRow = (r: Row): StudyEvent =>
  normalizeEvent({
    id: r.id,
    spaceId: r.space_id,
    kind: r.kind,
    title: r.title,
    weekday: r.weekday,
    date: r.date,
    startTime: r.start_time,
    endTime: r.end_time,
    location: r.location,
    notes: r.notes,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

export const toTaskRow = (n: TaskNode): Row => ({
  id: n.id,
  space_id: n.universeId,
  kind: n.kind,
  task_type: n.taskType ?? "task",
  title: n.title,
  icon: n.icon,
  color: n.color,
  shape: n.shape,
  status: n.status,
  priority: n.priority,
  estimate_min: n.estimateMin,
  checklist: n.checklist ?? [],
  date: n.date,
  start_time: n.startTime,
  end_time: n.endTime,
  content: n.content,
  links: n.links ?? [],
  position_x: n.position.x,
  position_y: n.position.y,
  collapsed: n.collapsed,
  diagram: n.diagram ?? null,
  gcal_event_id: n.gcalEventId,
  source: n.source,
  created_at: n.createdAt,
  updated_at: n.updatedAt,
});

export const fromTaskRow = (r: Row): TaskNode =>
  normalizeNode({
    id: r.id,
    universeId: r.space_id ?? null,
    kind: r.kind,
    taskType: r.task_type,
    title: r.title,
    icon: r.icon,
    color: r.color,
    shape: r.shape,
    status: r.status,
    priority: r.priority,
    estimateMin: r.estimate_min,
    checklist: r.checklist,
    date: r.date,
    startTime: r.start_time,
    endTime: r.end_time,
    content: r.content,
    links: r.links,
    position: { x: Number(r.position_x ?? 0), y: Number(r.position_y ?? 0) },
    collapsed: r.collapsed,
    diagram: r.diagram,
    gcalEventId: r.gcal_event_id,
    source: r.source,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

export const toLinkRow = (e: TaskEdge): Row => {
  const kind = e.kind ?? "flow";
  const label = typeof e.label === "string" ? e.label.trim().slice(0, 80) : "";
  const style: Record<string, unknown> = {};
  if (e.pathType) style.pathType = e.pathType;
  if (e.strokeStyle) style.strokeStyle = e.strokeStyle;
  if (typeof e.color === "string" && e.color.trim()) style.color = e.color.trim().slice(0, 40);
  if (e.markerStart) style.markerStart = e.markerStart;
  if (e.markerEnd) style.markerEnd = e.markerEnd;
  if (e.flowAnimation) style.flowAnimation = e.flowAnimation;
  const hasStyle = Object.keys(style).length > 0;
  return {
    id: e.id,
    space_id: e.universeId,
    source: e.source,
    target: e.target,
    kind,
    source_handle: e.sourceHandle ?? null,
    target_handle: e.targetHandle ?? null,
    label,
    style: hasStyle ? style : null,
    created_at: e.createdAt,
  };
};

export const fromLinkRow = (r: Row): TaskEdge => {
  const style = r.style && typeof r.style === "object" && !Array.isArray(r.style) ? (r.style as Record<string, unknown>) : {};
  return normalizeEdge({
    id: r.id,
    universeId: r.space_id,
    source: r.source,
    target: r.target,
    kind: r.kind,
    sourceHandle: r.source_handle,
    targetHandle: r.target_handle,
    label: r.label,
    pathType: style.pathType,
    strokeStyle: style.strokeStyle,
    color: style.color,
    markerStart: style.markerStart,
    markerEnd: style.markerEnd,
    flowAnimation: style.flowAnimation,
    createdAt: iso(r.created_at),
  });
};

/** A note row always carries its content: notes are only written whole. */
export const toNoteRow = (n: Note): Row => ({
  id: n.id,
  space_id: n.spaceId,
  kind: n.kind,
  title: n.title.slice(0, 200),
  content: n.content ?? null,
  plain_text: n.plainText,
  ...(n.cover !== undefined ? { cover: n.cover } : {}),
  // only sent for notebooks, so text notes keep syncing with a database that predates the column
  ...(n.format === "notebook" ? { format: "notebook" } : {}),
  created_at: n.createdAt,
  updated_at: n.updatedAt,
});

export const fromNoteRow = (r: Row): Note =>
  normalizeNote({
    id: r.id,
    format: r.format,
    spaceId: r.space_id ?? null,
    kind: r.kind,
    title: r.title,
    content: r.content ?? null,
    plainText: r.plain_text,
    cover: r.cover ?? null,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

export const toNoteLinkRow = (l: NoteTaskLink): Row => ({
  id: l.id,
  note_id: l.noteId,
  task_id: l.taskId,
  created_at: l.createdAt,
});

export const fromNoteLinkRow = (r: Row): NoteTaskLink =>
  normalizeNoteLink({ id: r.id, noteId: r.note_id, taskId: r.task_id, createdAt: iso(r.created_at) });

export const toPageRow = (p: NotebookPage): Row => ({
  id: p.id,
  note_id: p.noteId,
  order_key: p.order,
  template: p.template,
  paper_color: p.paperColor ?? "white",
  width: p.width,
  height: p.height,
  pdf_id: p.pdfId,
  pdf_page: p.pdfPage,
  strokes: p.strokes,
  items: p.items ?? [],
  created_at: p.createdAt,
  updated_at: p.updatedAt,
});

export const fromPageRow = (r: Row): NotebookPage =>
  normalizePage({
    id: r.id,
    noteId: r.note_id,
    order: typeof r.order_key === "string" ? Number(r.order_key) : r.order_key,
    template: r.template,
    paperColor: r.paper_color,
    width: typeof r.width === "string" ? Number(r.width) : r.width,
    height: typeof r.height === "string" ? Number(r.height) : r.height,
    pdfId: r.pdf_id,
    pdfPage: r.pdf_page,
    strokes: r.strokes,
    items: r.items,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

export const toPdfRow = (a: PdfAsset): Row => ({
  id: a.id,
  note_id: a.noteId,
  name: a.name.slice(0, 200),
  size: a.size,
  page_count: a.pageCount,
  created_at: a.createdAt,
});

export const fromPdfRow = (r: Row): PdfAsset =>
  normalizePdfAsset({
    id: r.id,
    noteId: r.note_id,
    name: r.name,
    size: typeof r.size === "string" ? Number(r.size) : r.size,
    pageCount: r.page_count,
    createdAt: iso(r.created_at),
  });

/** Postgres returns "+00:00" offsets; keep everything as JS ISO strings so comparisons are simple. */
function iso(v: unknown) {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
}

/** Last-write-wins helper: is `incoming` at least as new as `current`? */
export const isNewerOrSame = (incoming: string, current?: string) => !current || Date.parse(incoming) >= Date.parse(current);
