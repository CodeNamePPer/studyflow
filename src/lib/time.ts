import { dateLocale, tr } from "@/lib/i18n/useT";
import type { TaskNode } from "@/lib/types";

const pad = (n: number) => String(n).padStart(2, "0");

/** Local YYYY-MM-DD */
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => toDateStr(new Date());
export const parseDate = (s: string) => new Date(s + "T00:00:00");

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const startOfWeek = (d: Date, weekStartsOn: 0 | 1) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (x.getDay() - weekStartsOn + 7) % 7;
  return addDays(x, -diff);
};

/** "HH:mm" -> minutes after midnight */
export const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

export const fromMinutes = (mins: number) => {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(mins)));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

export function formatTime(t: string, use24h: boolean) {
  if (use24h) return t;
  const mins = toMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h < 12 ? "am" : "pm";
  const h12 = h % 12 || 12;
  return m ? `${h12}:${pad(m)}${suffix}` : `${h12}${suffix}`;
}

export function formatDate(s: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  return parseDate(s).toLocaleDateString(dateLocale(), opts);
}

/** Short label for when a task happens: "Today, 9–10:30am", "Fri 3 Dec", "Overdue: 2 Dec". */
export function describeWhen(node: Pick<TaskNode, "date" | "startTime" | "endTime" | "status">, use24h: boolean) {
  if (!node.date) return null;
  const today = todayStr();
  const tomorrow = toDateStr(addDays(new Date(), 1));
  const day =
    node.date === today
      ? tr("Today")
      : node.date === tomorrow
        ? tr("Tomorrow")
        : formatDate(node.date, { weekday: "short", month: "short", day: "numeric" });
  const time = node.startTime
    ? node.endTime
      ? `${formatTime(node.startTime, use24h)}–${formatTime(node.endTime, use24h)}`
      : formatTime(node.startTime, use24h)
    : "";
  const overdue = node.status !== "done" && isOverdue(node);
  return { label: time ? `${day}, ${time}` : day, overdue };
}

export function isOverdue(node: Pick<TaskNode, "date" | "endTime" | "startTime">) {
  if (!node.date) return false;
  const end = node.endTime ?? node.startTime ?? "23:59";
  return new Date(`${node.date}T${end}:00`) < new Date();
}
