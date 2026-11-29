import { classesOn } from "./study.ts";
import type { Semester, StudyEvent, TaskNode, Universe } from "./types";

/*
  What the shared calendar shows. Pure, no "@/" imports, so `node --test` can load it.
  Tasks stay TaskNodes (they can be dragged); classes and exams become read-only items.
*/

export type CalendarKind = "task" | "class" | "exam" | "google";
export const CALENDAR_KINDS: CalendarKind[] = ["task", "class", "exam", "google"];

/** Filter key for tasks that aren't in any subject/project yet. */
export const INBOX_KEY = "inbox";

export interface CalendarFilters {
  hiddenSpaces: string[];
  hiddenKinds: CalendarKind[];
}

export interface CalendarItem {
  /** class: `${event id}@${date}` (one per week), exam: the event id */
  id: string;
  kind: "class" | "exam";
  eventId: string;
  spaceId: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  /** "SE101" or the subject name, plus the exam's own title */
  title: string;
  color: string;
  location: string;
}

/** Google tasks are the ones that came from Google Calendar. */
export const taskKind = (n: Pick<TaskNode, "source">): CalendarKind => (n.source?.type === "gcal" ? "google" : "task");

/** Weekly classes (inside their semester) and exams on the given dates. */
export function calendarItems(
  dates: string[],
  events: StudyEvent[],
  universes: Record<string, Universe>,
  semesters: Record<string, Semester>,
): CalendarItem[] {
  const out: CalendarItem[] = [];
  for (const date of dates) {
    for (const { event, subject } of classesOn(date, events, universes, semesters)) {
      out.push({
        id: `${event.id}@${date}`,
        kind: "class",
        eventId: event.id,
        spaceId: subject.id,
        date,
        startTime: event.startTime,
        endTime: event.endTime,
        title: event.title || subject.code || subject.name,
        color: subject.color,
        location: event.location || subject.room,
      });
    }
  }
  const inRange = new Set(dates);
  for (const e of events) {
    if (e.kind !== "exam" || !e.date || !inRange.has(e.date)) continue;
    const subject = universes[e.spaceId];
    if (!subject) continue;
    const name = subject.code || subject.name;
    out.push({
      id: e.id,
      kind: "exam",
      eventId: e.id,
      spaceId: subject.id,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      title: e.title ? `${name} · ${e.title}` : name,
      color: subject.color,
      location: e.location || subject.room,
    });
  }
  return out;
}

const spaceKey = (spaceId: string | null) => spaceId ?? INBOX_KEY;

/** Dated tasks the filters let through. */
export function visibleTasks(tasks: TaskNode[], f: CalendarFilters) {
  const spaces = new Set(f.hiddenSpaces);
  const kinds = new Set(f.hiddenKinds);
  return tasks.filter((n) => n.kind === "task" && n.date && !kinds.has(taskKind(n)) && !spaces.has(spaceKey(n.universeId)));
}

export function visibleItems(items: CalendarItem[], f: CalendarFilters) {
  const spaces = new Set(f.hiddenSpaces);
  const kinds = new Set(f.hiddenKinds);
  return items.filter((i) => !kinds.has(i.kind) && !spaces.has(i.spaceId));
}

export type AgendaEntry =
  | { type: "task"; key: string; time: string | null; end: string | null; task: TaskNode }
  | { type: "item"; key: string; time: string | null; end: string | null; item: CalendarItem };

/** Day-by-day list for the Agenda: only days with something on them; all-day things first, then by time. */
export function agendaDays(dates: string[], tasks: TaskNode[], items: CalendarItem[]) {
  return dates
    .map((date) => {
      const entries: AgendaEntry[] = [
        ...tasks
          .filter((n) => n.date === date)
          .map((task): AgendaEntry => ({ type: "task", key: task.id, time: task.startTime, end: task.endTime, task })),
        ...items.filter((i) => i.date === date).map((item): AgendaEntry => ({ type: "item", key: item.id, time: item.startTime, end: item.endTime, item })),
      ].sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "") || (a.end ?? "").localeCompare(b.end ?? ""));
      return { date, entries };
    })
    .filter((d) => d.entries.length > 0);
}
