import type { Note, NoteTaskLink, Semester, StudyEvent, TaskNode, TaskStatus, Universe } from "@/lib/types";
import { toIconName } from "@/lib/icons";

const LEGACY_STATUS: Record<string, TaskStatus> = {
  locked: "todo",
  unlocked: "todo",
  in_progress: "doing",
  mastered: "done",
  todo: "todo",
  doing: "doing",
  done: "done",
};

/**
 * Brings any stored node up to the current TaskNode shape.
 * Handles v1 data (skill statuses, xp, dueDate) from the first version of the app.
 */
export function normalizeNode(raw: Record<string, unknown>): TaskNode {
  const r = raw as Partial<TaskNode> & Record<string, unknown>;
  return {
    id: String(r.id),
    universeId: r.universeId == null || r.universeId === "" ? null : String(r.universeId),
    kind: r.kind === "main" ? "main" : "task",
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
    gcalEventId: (r.gcalEventId as string | null) ?? null,
    source: (r.source as TaskNode["source"]) ?? null,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : new Date().toISOString(),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date().toISOString(),
  };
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
    createdAt: stamp(r.createdAt),
    updatedAt: stamp(r.updatedAt),
  };
  if ("content" in raw) note.content = Array.isArray(r.content) ? r.content : null;
  return note;
}

export function normalizeNoteLink(raw: Record<string, unknown>): NoteTaskLink {
  const r = raw as Partial<NoteTaskLink>;
  return { id: String(r.id), noteId: String(r.noteId), taskId: String(r.taskId), createdAt: stamp(r.createdAt) };
}
