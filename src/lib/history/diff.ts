import { blocksToPlainText } from "../notes.ts";
import {
  HISTORY_TITLE_MAX,
  type ChecklistItem,
  type ChecklistItemDiff,
  type DiffChangeKind,
  type EntitySnapshotMap,
  type FieldDiff,
  type HistoryEntityType,
  type Note,
  type Semester,
  type StudyEvent,
  type TaskLink,
  type TaskNode,
  type Universe,
} from "./types.ts";

/*
  Field-level readable diff engine for TODOUNIVERSE domain entities.
  Pure functions, relative imports only, directly testable in `node --test`.
*/

export function truncateTitle(title: string): string {
  return title.trim().slice(0, HISTORY_TITLE_MAX);
}

export function getEntityTitle<T extends HistoryEntityType>(
  entityType: T,
  snapshot: EntitySnapshotMap[T] | null | undefined,
): string {
  if (!snapshot) return "";
  switch (entityType) {
    case "task":
      return truncateTitle((snapshot as TaskNode).title || "");
    case "universe":
      return truncateTitle((snapshot as Universe).name || "");
    case "note":
      return truncateTitle((snapshot as Note).title || "");
    case "semester":
      return truncateTitle((snapshot as Semester).name || "");
    case "event": {
      const ev = snapshot as StudyEvent;
      return truncateTitle(ev.title || (ev.kind === "exam" ? "Exam" : "Class"));
    }
  }
}

export function getEntityParentId<T extends HistoryEntityType>(
  entityType: T,
  snapshot: EntitySnapshotMap[T] | null | undefined,
): string | null {
  if (!snapshot) return null;
  switch (entityType) {
    case "task":
      return (snapshot as TaskNode).universeId ?? null;
    case "universe":
      return (snapshot as Universe).semesterId ?? null;
    case "note":
      return (snapshot as Note).spaceId ?? null;
    case "event":
      return (snapshot as StudyEvent).spaceId ?? null;
    case "semester":
      return null;
  }
}

export function getEntitySubtype<T extends HistoryEntityType>(
  entityType: T,
  snapshot: EntitySnapshotMap[T] | null | undefined,
): string | undefined {
  if (!snapshot) return undefined;
  switch (entityType) {
    case "task":
      return (snapshot as TaskNode).taskType;
    case "universe":
      return (snapshot as Universe).type;
    case "note":
      return (snapshot as Note).format === "notebook" ? "notebook" : "text";
    case "event":
      return (snapshot as StudyEvent).kind;
    case "semester":
      return undefined;
  }
}

function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return true;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function changeKind(before: unknown, after: unknown): DiffChangeKind {
  const bEmpty = isEmptyValue(before);
  const aEmpty = isEmptyValue(after);
  if (bEmpty && !aEmpty) return "added";
  if (!bEmpty && aEmpty) return "removed";
  return "changed";
}

function pushScalarDiff(out: FieldDiff[], field: string, before: unknown, after: unknown) {
  const b = before === undefined ? null : before;
  const a = after === undefined ? null : after;
  if (Object.is(b, a)) return;
  // Treat null vs "" as equal when both represent an empty optional string
  if ((b === null || b === "") && (a === null || a === "")) return;
  out.push({ field, kind: changeKind(b, a), before: b, after: a });
}

/** Item-level checklist diff (added, removed, toggled, renamed). */
export function diffChecklists(
  before: ChecklistItem[] | null | undefined,
  after: ChecklistItem[] | null | undefined,
): ChecklistItemDiff[] {
  const prev = Array.isArray(before) ? before : [];
  const next = Array.isArray(after) ? after : [];
  const prevById = new Map(prev.map((item) => [item.id, item]));
  const nextById = new Map(next.map((item) => [item.id, item]));
  const diffs: ChecklistItemDiff[] = [];

  for (const item of prev) {
    const cur = nextById.get(item.id);
    if (!cur) {
      diffs.push({
        id: item.id,
        text: item.text,
        kind: "removed",
        beforeText: item.text,
        beforeDone: item.done,
      });
      continue;
    }
    if (item.text !== cur.text) {
      diffs.push({
        id: item.id,
        text: cur.text,
        kind: "renamed",
        beforeText: item.text,
        afterText: cur.text,
        beforeDone: item.done,
        afterDone: cur.done,
      });
    }
    if (Boolean(item.done) !== Boolean(cur.done)) {
      diffs.push({
        id: item.id,
        text: cur.text,
        kind: "toggled",
        beforeDone: Boolean(item.done),
        afterDone: Boolean(cur.done),
      });
    }
  }

  for (const item of next) {
    if (!prevById.has(item.id)) {
      diffs.push({
        id: item.id,
        text: item.text,
        kind: "added",
        afterText: item.text,
        afterDone: Boolean(item.done),
      });
    }
  }

  return diffs;
}

function normalizeLinks(links: TaskLink[] | null | undefined): TaskLink[] {
  if (!Array.isArray(links)) return [];
  return links.map((l) => ({ id: l.id, url: l.url, kind: l.kind, title: l.title }));
}

function linksEqual(a: TaskLink[], b: TaskLink[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].url !== b[i].url || a[i].kind !== b[i].kind || a[i].title !== b[i].title) {
      return false;
    }
  }
  return true;
}

function taskContentText(node: TaskNode | null): string {
  if (!node || !node.content) return "";
  return blocksToPlainText(node.content);
}

function noteContentText(note: Note | null): string {
  if (!note) return "";
  if (note.content !== undefined && note.content !== null) {
    return blocksToPlainText(note.content);
  }
  return note.plainText ?? "";
}

function jsonDifferent(a: unknown, b: unknown): boolean {
  if (a === b) return false;
  if (a == null && b == null) return false;
  try {
    return JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  } catch {
    return true;
  }
}

function diffTask(before: TaskNode | null, after: TaskNode | null): FieldDiff[] {
  const out: FieldDiff[] = [];
  pushScalarDiff(out, "title", before?.title ?? null, after?.title ?? null);
  pushScalarDiff(out, "status", before?.status ?? null, after?.status ?? null);
  pushScalarDiff(out, "priority", before?.priority ?? 0, after?.priority ?? 0);
  pushScalarDiff(out, "taskType", before?.taskType ?? null, after?.taskType ?? null);
  pushScalarDiff(out, "universeId", before?.universeId ?? null, after?.universeId ?? null);
  pushScalarDiff(out, "date", before?.date ?? null, after?.date ?? null);
  pushScalarDiff(out, "startTime", before?.startTime ?? null, after?.startTime ?? null);
  pushScalarDiff(out, "endTime", before?.endTime ?? null, after?.endTime ?? null);
  pushScalarDiff(out, "estimateMin", before?.estimateMin ?? null, after?.estimateMin ?? null);

  const checklistDiffs = diffChecklists(before?.checklist, after?.checklist);
  if (checklistDiffs.length > 0) {
    out.push({
      field: "checklist",
      kind: changeKind(before?.checklist ?? [], after?.checklist ?? []),
      before: before?.checklist ?? [],
      after: after?.checklist ?? [],
      checklistDiffs,
    });
  }

  const bText = taskContentText(before);
  const aText = taskContentText(after);
  if (bText !== aText) {
    out.push({
      field: "content",
      kind: changeKind(bText, aText),
      before: bText || null,
      after: aText || null,
    });
  } else if (before && after && jsonDifferent(before.content, after.content)) {
    // Structural / formatting change in BlockNote document with same extracted text
    out.push({
      field: "content",
      kind: "changed",
      before: bText || null,
      after: aText || null,
    });
  }

  const bLinks = normalizeLinks(before?.links);
  const aLinks = normalizeLinks(after?.links);
  if (!linksEqual(bLinks, aLinks)) {
    out.push({
      field: "links",
      kind: changeKind(bLinks, aLinks),
      before: bLinks,
      after: aLinks,
    });
  }

  pushScalarDiff(out, "icon", before?.icon ?? null, after?.icon ?? null);
  pushScalarDiff(out, "color", before?.color ?? "", after?.color ?? "");
  pushScalarDiff(out, "shape", before?.shape ?? null, after?.shape ?? null);
  if (before && after && Boolean(before.collapsed) !== Boolean(after.collapsed)) {
    pushScalarDiff(out, "collapsed", Boolean(before.collapsed), Boolean(after.collapsed));
  }

  return out;
}

function diffUniverse(before: Universe | null, after: Universe | null): FieldDiff[] {
  const out: FieldDiff[] = [];
  pushScalarDiff(out, "name", before?.name ?? null, after?.name ?? null);
  pushScalarDiff(out, "type", before?.type ?? null, after?.type ?? null);
  pushScalarDiff(out, "description", before?.description ?? "", after?.description ?? "");
  pushScalarDiff(out, "icon", before?.icon ?? null, after?.icon ?? null);
  pushScalarDiff(out, "color", before?.color ?? null, after?.color ?? null);
  pushScalarDiff(out, "code", before?.code ?? "", after?.code ?? "");
  pushScalarDiff(out, "teacher", before?.teacher ?? "", after?.teacher ?? "");
  pushScalarDiff(out, "room", before?.room ?? "", after?.room ?? "");
  pushScalarDiff(out, "semesterId", before?.semesterId ?? null, after?.semesterId ?? null);
  return out;
}

function diffNote(before: Note | null, after: Note | null): FieldDiff[] {
  const out: FieldDiff[] = [];
  pushScalarDiff(out, "title", before?.title ?? "", after?.title ?? "");
  pushScalarDiff(out, "kind", before?.kind ?? null, after?.kind ?? null);
  pushScalarDiff(out, "spaceId", before?.spaceId ?? null, after?.spaceId ?? null);
  pushScalarDiff(out, "format", before ? (before.format ?? "text") : null, after ? (after.format ?? "text") : null);
  pushScalarDiff(out, "cover", before?.cover ?? null, after?.cover ?? null);

  const bText = noteContentText(before);
  const aText = noteContentText(after);
  if (bText !== aText) {
    out.push({
      field: "content",
      kind: changeKind(bText, aText),
      before: bText || null,
      after: aText || null,
    });
  } else if (
    before &&
    after &&
    before.content !== undefined &&
    after.content !== undefined &&
    jsonDifferent(before.content, after.content)
  ) {
    out.push({
      field: "content",
      kind: "changed",
      before: bText || null,
      after: aText || null,
    });
  }

  return out;
}

function diffSemester(before: Semester | null, after: Semester | null): FieldDiff[] {
  const out: FieldDiff[] = [];
  pushScalarDiff(out, "name", before?.name ?? null, after?.name ?? null);
  pushScalarDiff(out, "startsOn", before?.startsOn ?? null, after?.startsOn ?? null);
  pushScalarDiff(out, "endsOn", before?.endsOn ?? null, after?.endsOn ?? null);
  return out;
}

function diffEvent(before: StudyEvent | null, after: StudyEvent | null): FieldDiff[] {
  const out: FieldDiff[] = [];
  pushScalarDiff(out, "kind", before?.kind ?? null, after?.kind ?? null);
  pushScalarDiff(out, "spaceId", before?.spaceId ?? null, after?.spaceId ?? null);
  pushScalarDiff(out, "title", before?.title ?? "", after?.title ?? "");
  pushScalarDiff(out, "weekday", before?.weekday ?? null, after?.weekday ?? null);
  pushScalarDiff(out, "date", before?.date ?? null, after?.date ?? null);
  pushScalarDiff(out, "startTime", before?.startTime ?? null, after?.startTime ?? null);
  pushScalarDiff(out, "endTime", before?.endTime ?? null, after?.endTime ?? null);
  pushScalarDiff(out, "location", before?.location ?? "", after?.location ?? "");
  pushScalarDiff(out, "notes", before?.notes ?? "", after?.notes ?? "");
  return out;
}

/**
 * Computes readable field-level diffs between two snapshots of the same entity type.
 * Returns an empty array when there are no meaningful changes.
 */
export function computeEntityDiffs<T extends HistoryEntityType>(
  entityType: T,
  before: EntitySnapshotMap[T] | null,
  after: EntitySnapshotMap[T] | null,
): FieldDiff[] {
  if (!before && !after) return [];
  switch (entityType) {
    case "task":
      return diffTask(before as TaskNode | null, after as TaskNode | null);
    case "universe":
      return diffUniverse(before as Universe | null, after as Universe | null);
    case "note":
      return diffNote(before as Note | null, after as Note | null);
    case "semester":
      return diffSemester(before as Semester | null, after as Semester | null);
    case "event":
      return diffEvent(before as StudyEvent | null, after as StudyEvent | null);
  }
}
