"use client";

import { formatEstimate } from "@/components/panel/TaskDetails";
import type { HistoryAction, HistoryEntityType, RevertWarning } from "@/lib/history";
import { dateLocale, type T } from "@/lib/i18n/useT";
import { WEEKDAYS } from "@/lib/study";
import { formatDate, formatTime, toDateStr } from "@/lib/time";
import {
  NOTE_COVERS,
  NOTE_KINDS,
  PRIORITIES,
  STATUS_LABEL,
  type Priority,
  type Semester,
  type TaskLink,
  type TaskStatus,
  type Universe,
} from "@/lib/types";

export const SESSION_GAP_MS = 30 * 60 * 1000;

export function entityLabel(entityType: HistoryEntityType, subtype: string | undefined, t: T): string {
  switch (entityType) {
    case "task":
      return subtype === "assignment" ? t("Assignment") : t("Task");
    case "universe":
      return subtype === "subject" ? t("Subject") : t("Project");
    case "note":
      return subtype === "notebook" ? t("Notebook") : t("Note");
    case "semester":
      return t("Semester");
    case "event":
      return subtype === "exam" ? t("Exam") : t("Class");
  }
}

export function actionLabel(action: HistoryAction, t: T): string {
  switch (action) {
    case "create":
      return t("Created");
    case "update":
      return t("Edited");
    case "delete":
      return t("Deleted");
    case "revert":
      return t("Restored");
  }
}

export function fieldLabel(field: string, entityType: HistoryEntityType, t: T): string {
  switch (field) {
    case "title":
      return t("Title");
    case "name":
      return t("Name");
    case "status":
      return t("Status");
    case "priority":
      return t("Priority");
    case "taskType":
      return t("Type");
    case "type":
      return t("Type");
    case "universeId":
      return t("Space");
    case "spaceId":
      return t("Space");
    case "semesterId":
      return t("Semester");
    case "date":
      return t("Date");
    case "startsOn":
      return t("Starts");
    case "endsOn":
      return t("Ends");
    case "startTime":
      return t("Start");
    case "endTime":
      return t("End");
    case "weekday":
      return t("Day");
    case "estimateMin":
      return t("Estimate");
    case "checklist":
      return t("Checklist");
    case "content":
      return entityType === "note" ? t("Content") : t("Notes");
    case "description":
      return t("Description");
    case "notes":
      return t("Notes");
    case "links":
      return t("Attachments");
    case "icon":
      return t("Icon");
    case "color":
      return t("Color");
    case "shape":
      return t("Card shape");
    case "collapsed":
      return t("Branch");
    case "kind":
      return t("Category");
    case "format":
      return t("Format");
    case "cover":
      return t("Cover");
    case "code":
      return t("Code");
    case "teacher":
      return t("Teacher");
    case "room":
      return t("Room");
    case "location":
      return t("Location");
    default:
      return field;
  }
}

export function isLongTextField(field: string): boolean {
  return field === "content" || field === "description" || field === "notes";
}

export function fallbackEntityTitle(entityType: HistoryEntityType, subtype: string | undefined, t: T): string {
  switch (entityType) {
    case "task":
      return t("Untitled");
    case "universe":
      return subtype === "subject" ? t("Subject") : t("Project");
    case "note":
      return subtype === "notebook" ? t("Untitled notebook") : t("Untitled note");
    case "semester":
      return t("Semester");
    case "event":
      return subtype === "exam" ? t("Exam") : t("Class");
  }
}

export function dayKeyFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return toDateStr(d);
}

export function dayGroupLabel(dayKey: string, todayKey: string, yesterdayKey: string, t: T): string {
  if (dayKey === todayKey) return t("Today");
  if (dayKey === yesterdayKey) return t("Yesterday");
  return formatDate(dayKey, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

export function formatExactTimestamp(iso: string, use24h: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(dateLocale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: !use24h,
  });
}

export function formatRelativeTimestamp(iso: string, nowMs: number, use24h: boolean, t: T): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const timeStr = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (!nowMs) return formatTime(timeStr, use24h);
  const diffMs = nowMs - d.getTime();
  if (diffMs < 60_000) return t("Just now");
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return t("{n}m ago", { n: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24 && toDateStr(d) === toDateStr(new Date(nowMs))) {
    return t("{n}h ago", { n: hours });
  }
  return formatTime(timeStr, use24h);
}

export interface FormatValueContext {
  t: T;
  use24h: boolean;
  universes: Record<string, Universe>;
  semesters: Record<string, Semester>;
  entityType: HistoryEntityType;
}

export interface FormattedValue {
  text: string;
  empty?: boolean;
  dotColor?: string;
  dotClass?: string;
}

export function formatScalarValue(field: string, value: unknown, ctx: FormatValueContext): FormattedValue {
  const { t, use24h, universes, semesters, entityType } = ctx;

  if (field === "universeId" || field === "spaceId") {
    if (typeof value !== "string" || !value) {
      return {
        text: entityType === "task" ? t("Inbox") : t("Unfiled"),
        dotClass: "bg-muted/45",
      };
    }
    const u = universes[value];
    if (u) {
      return {
        text: u.type === "subject" && u.code ? `${u.code} ${u.name}` : u.name,
        dotColor: u.color || undefined,
        dotClass: u.color ? undefined : "bg-muted",
      };
    }
    return { text: t("Deleted space"), dotClass: "bg-muted/45" };
  }

  if (field === "semesterId") {
    if (typeof value !== "string" || !value) return { text: t("None"), empty: true };
    const s = semesters[value];
    return { text: s ? s.name : t("Deleted semester") };
  }

  if (field === "priority") {
    const p = Number(value) as Priority;
    if (!p) return { text: t("None"), empty: true };
    const found = PRIORITIES.find((item) => item.value === p);
    return { text: found ? t(found.label) : String(value) };
  }

  if (value === null || value === undefined || value === "") {
    return { text: t("None"), empty: true };
  }

  if (field === "status" && typeof value === "string") {
    const s = value as TaskStatus;
    const label = STATUS_LABEL[s] ? t(STATUS_LABEL[s]) : value;
    const dotClass = s === "done" ? "bg-success" : s === "doing" ? "bg-accent" : "bg-muted/45";
    return { text: label, dotClass };
  }

  if (field === "taskType" && typeof value === "string") {
    return { text: value === "assignment" ? t("Assignment") : t("Task") };
  }

  if (field === "type" && typeof value === "string") {
    return { text: value === "subject" ? t("Subject") : t("Project") };
  }

  if (field === "kind" && typeof value === "string") {
    if (entityType === "event") {
      return { text: value === "exam" ? t("Exam") : t("Class") };
    }
    const nk = NOTE_KINDS.find((k) => k.value === value);
    return { text: nk ? t(nk.label) : value };
  }

  if (field === "format" && typeof value === "string") {
    return { text: value === "notebook" ? t("Notebook") : t("Text") };
  }

  if (field === "shape" && typeof value === "string") {
    switch (value) {
      case "rounded":
        return { text: t("Rounded") };
      case "sharp":
        return { text: t("Sharp") };
      case "pill":
        return { text: t("Pill") };
      case "bubble":
        return { text: t("Bubble") };
      default:
        return { text: value };
    }
  }

  if (field === "collapsed" && typeof value === "boolean") {
    return { text: value ? t("Collapsed") : t("Expanded") };
  }

  if ((field === "date" || field === "startsOn" || field === "endsOn") && typeof value === "string") {
    return { text: formatDate(value, { day: "numeric", month: "short", year: "numeric" }) };
  }

  if ((field === "startTime" || field === "endTime") && typeof value === "string") {
    return { text: formatTime(value, use24h) };
  }

  if (field === "weekday" && typeof value === "number") {
    const day = WEEKDAYS[value];
    return { text: day ? t(day) : String(value) };
  }

  if (field === "estimateMin" && typeof value === "number") {
    return { text: formatEstimate(value) };
  }

  if (field === "cover" && typeof value === "string") {
    const preset = NOTE_COVERS.find((c) => c.id === value);
    if (preset) return { text: t(preset.label), dotColor: preset.bg };
    if (value.startsWith("data:")) return { text: t("Custom image") };
    return { text: value };
  }

  if (field === "color" && typeof value === "string") {
    return { text: value, dotColor: value };
  }

  if (field === "links" && Array.isArray(value)) {
    const links = value as TaskLink[];
    if (links.length === 0) return { text: t("None"), empty: true };
    if (links.length === 1) return { text: links[0].title || links[0].url };
    return { text: t("{n} links", { n: links.length }) };
  }

  return { text: String(value) };
}

export function warningMessage(warning: RevertWarning, entityType: HistoryEntityType, t: T): string {
  const parentName =
    warning.parentTitle ||
    (warning.code === "missing_parent_semester" ? t("Deleted semester") : t("Deleted space"));
  switch (warning.code) {
    case "missing_parent_universe":
      return warning.canRestoreParent
        ? t("“{name}” was deleted. You can restore it together with this item, or restore this item without it.", { name: parentName })
        : t("“{name}” was deleted and can no longer be restored. This item will be restored without its original space.", { name: parentName });
    case "missing_parent_semester":
      return warning.canRestoreParent
        ? t("Semester “{name}” was deleted. You can restore it together with this subject, or clear the semester link.", { name: parentName })
        : t("Semester “{name}” was deleted and can no longer be restored. This subject will be restored without a semester link.", { name: parentName });
    case "missing_parent_unrecoverable":
      return t("“{name}” was deleted and its snapshot is no longer available. This schedule item can’t be restored without its subject.", { name: parentName });
    case "will_delete_entity":
      return t("Undoing creation will remove this item from your workspace. You can still restore it from History afterward.");
    case "will_restore_entity":
      return t("This deleted item will be restored to your workspace.");
    case "will_restore_cascade_children": {
      const count = warning.affectedCount ?? 0;
      if (count === 1) {
        return t("1 related item (tasks, notes, or schedule items) will also be restored.");
      }
      return t("{n} related items (tasks, notes, or schedule items) will also be restored.", { n: count });
    }
    case "partial_notebook_assets":
      return t("Notebook metadata will be restored, though previously deleted PDF files may not be recoverable.");
    case "no_changes_needed":
      return t("Current version already matches this snapshot.");
  }
}

export function detachOptionCopy(entityType: HistoryEntityType, t: T): { label: string; hint: string } {
  switch (entityType) {
    case "task":
      return {
        label: t("Move to Inbox instead"),
        hint: t("Restores only this task without bringing back the deleted space."),
      };
    case "note":
      return {
        label: t("Keep unfiled"),
        hint: t("Restores only this note without bringing back the deleted space."),
      };
    case "universe":
      return {
        label: t("Remove semester link"),
        hint: t("Restores this subject without bringing back the deleted semester."),
      };
    default:
      return {
        label: t("Restore without parent"),
        hint: t("Restores only this item without bringing back the deleted parent."),
      };
  }
}

export function revertErrorMessage(reason: string | undefined, t: T): string {
  switch (reason) {
    case "entry_not_found":
      return t("This history entry is no longer available.");
    case "missing_parent_unrecoverable":
      return t("Its parent was deleted and can no longer be restored.");
    case "no_changes_needed":
      return t("Current version already matches this snapshot.");
    case "cannot_revert":
      return t("This version can’t be restored right now.");
    case "persist_failed":
    default:
      return t("Couldn’t restore this version. Try again.");
  }
}
