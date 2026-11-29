import type { Semester, StudyEvent, Universe } from "./types";

/*
  Pure helpers for the student side: which semester is "now", which classes happen on a day,
  and how far away an exam is. No imports with "@/" so `node --test` can load this file directly.
*/

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (date: string) => new Date(`${date}T00:00:00`);

/** Whole days from `from` to `to` (both YYYY-MM-DD, local). Negative when `to` is earlier. */
export function daysBetween(from: string, to: string) {
  return Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000);
}

export function addDaysStr(date: string, n: number) {
  const d = at(date);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

export const weekdayOf = (date: string) => at(date).getDay();

type Tr = (key: string, vars?: Record<string, string | number>) => string;
const defaultTr: Tr = (k, v) => (v ? k.replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m)) : k);

/** "Today", "Tomorrow", "In 5 days", "3 days ago" */
export function countdownLabel(days: number, t: Tr = defaultTr) {
  if (days === 0) return t("Today");
  if (days === 1) return t("Tomorrow");
  if (days === -1) return t("Yesterday");
  return days > 0 ? t("In {days} days", { days }) : t("{days} days ago", { days: -days });
}

/** The semester that contains `today`; otherwise the next one to start; otherwise the one that ended last. */
export function currentSemester(semesters: Semester[], today: string): Semester | null {
  const valid = semesters.filter((m) => m.startsOn && m.endsOn);
  const now = valid.filter((m) => m.startsOn <= today && today <= m.endsOn).sort((a, b) => b.startsOn.localeCompare(a.startsOn));
  if (now.length) return now[0];
  const next = valid.filter((m) => m.startsOn > today).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  if (next.length) return next[0];
  const past = [...valid].sort((a, b) => b.endsOn.localeCompare(a.endsOn));
  return past[0] ?? null;
}

/** Does a subject have class on this date? Classes run only inside the subject's semester (if it has one). */
export function inTerm(subject: Pick<Universe, "semesterId">, semesters: Record<string, Semester>, date: string) {
  const m = subject.semesterId ? semesters[subject.semesterId] : undefined;
  if (!m) return true;
  return m.startsOn <= date && date <= m.endsOn;
}

export interface ClassOccurrence {
  event: StudyEvent;
  subject: Universe;
  date: string;
}

const byStart = (a: { event: StudyEvent }, b: { event: StudyEvent }) =>
  (a.event.startTime ?? "99:99").localeCompare(b.event.startTime ?? "99:99");

/** Every class on `date`, earliest first. */
export function classesOn(
  date: string,
  events: StudyEvent[],
  universes: Record<string, Universe>,
  semesters: Record<string, Semester>,
): ClassOccurrence[] {
  const wd = weekdayOf(date);
  const out: ClassOccurrence[] = [];
  for (const event of events) {
    if (event.kind !== "class" || event.weekday !== wd) continue;
    const subject = universes[event.spaceId];
    if (!subject || subject.type !== "subject" || !inTerm(subject, semesters, date)) continue;
    out.push({ event, subject, date });
  }
  return out.sort(byStart);
}

/**
 * The next class of one subject from `today` at `nowTime` (HH:mm), looking two weeks ahead.
 * A class that has already ended today doesn't count.
 */
export function nextClass(
  subjectId: string,
  events: StudyEvent[],
  universes: Record<string, Universe>,
  semesters: Record<string, Semester>,
  today: string,
  nowTime: string,
): ClassOccurrence | null {
  const mine = events.filter((e) => e.spaceId === subjectId && e.kind === "class");
  if (!mine.length) return null;
  for (let i = 0; i <= 14; i++) {
    const date = addDaysStr(today, i);
    const found = classesOn(date, mine, universes, semesters).filter(
      (o) => i > 0 || (o.event.endTime ?? o.event.startTime ?? "23:59") > nowTime,
    );
    if (found.length) return found[0];
  }
  return null;
}

/** Exams from `today` on (optionally only the next `withinDays`), soonest first. */
export function upcomingExams(events: StudyEvent[], today: string, withinDays?: number) {
  return events
    .filter((e) => e.kind === "exam" && e.date && e.date >= today && (withinDays == null || daysBetween(today, e.date) <= withinDays))
    .sort((a, b) => `${a.date}${a.startTime ?? ""}`.localeCompare(`${b.date}${b.startTime ?? ""}`));
}

/** "SE101 · Software Engineering", or just the name when there's no code. */
export const subjectLabel = (s: Pick<Universe, "code" | "name">) => (s.code ? `${s.code} · ${s.name}` : s.name);

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Ready-made steps for handing in an assignment. */
export const SUBMISSION_STEPS = ["Check the required format", "Add your name and student ID", "Submit or upload it"];
