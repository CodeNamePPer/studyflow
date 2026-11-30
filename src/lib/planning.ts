import type { TaskEdge, TaskNode } from "./types";

/*
  "Do first" ranking and free time for Today. Pure, no "@/" imports, so `node --test` can load it.
  The rule is visible on purpose: every pick carries the reasons it scored high.
*/

/** Why a task was picked. The UI turns each one into a sentence in the current language. */
export type Reason =
  | { kind: "overdue"; date: string }
  | { kind: "overdueToday"; time: string | null }
  | { kind: "dueToday"; time: string | null }
  | { kind: "dueTomorrow" }
  | { kind: "dueIn"; days: number }
  | { kind: "priority"; level: 1 | 2 }
  | { kind: "doing" }
  | { kind: "unlocks"; n: number };

export interface Ranked {
  node: TaskNode;
  score: number;
  reasons: Reason[];
}

const at = (date: string) => new Date(`${date}T00:00:00`).getTime();
const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / 86_400_000);
const PRIORITY_WEIGHT: Record<number, number> = { 1: 2, 2: 1.5, 3: 1.2 };

/** Open tasks that only wait for this one (flow links, not import groups). */
function unlockCount(id: string, edges: TaskEdge[], byId: Map<string, TaskNode>) {
  return edges.filter((e) => e.source === id && e.kind !== "group" && byId.get(e.target)?.status !== "done" && byId.get(e.target)?.kind === "task")
    .length;
}

/**
 * Score every open task and return the best `limit`.
 * score = urgency × priority weight + bonuses
 *   urgency: overdue 100 (+5 per day late, up to 140) · today 80 · tomorrow 60 · within 3 days 40 · within 7 days 20 · later 10 · no date 5
 *   weight: P1 ×2 · P2 ×1.5 · P3 ×1.2
 *   bonus: already started +15 · +10 for each task it unlocks (up to +30)
 * Blocked tasks never show. A task makes the list only with a real reason: a date within 7 days,
 * overdue, started, high priority, or unlocking other work.
 */
export function rankDoFirst(
  tasks: TaskNode[],
  opts: { today: string; nowTime: string; blocked: Set<string>; edges: TaskEdge[]; limit?: number },
): Ranked[] {
  const { today, nowTime, blocked, edges, limit = 3 } = opts;
  const byId = new Map(tasks.map((n) => [n.id, n]));
  const out: Ranked[] = [];

  for (const n of tasks) {
    if (n.kind !== "task" || n.status === "done" || blocked.has(n.id)) continue;
    const reasons: Reason[] = [];
    let urgency = 5;
    let pressing = false;

    if (n.date) {
      const d = daysBetween(today, n.date);
      const time = n.endTime ?? n.startTime;
      if (d < 0) {
        urgency = Math.min(140, 100 + 5 * -d);
        reasons.push({ kind: "overdue", date: n.date });
        pressing = true;
      } else if (d === 0 && time && time <= nowTime) {
        urgency = 100;
        reasons.push({ kind: "overdueToday", time });
        pressing = true;
      } else if (d === 0) {
        urgency = 80;
        reasons.push({ kind: "dueToday", time: n.startTime });
        pressing = true;
      } else if (d === 1) {
        urgency = 60;
        reasons.push({ kind: "dueTomorrow" });
        pressing = true;
      } else if (d <= 7) {
        urgency = d <= 3 ? 40 : 20;
        reasons.push({ kind: "dueIn", days: d });
        pressing = true;
      } else {
        urgency = 10;
      }
    }

    let score = urgency * (PRIORITY_WEIGHT[n.priority] ?? 1);
    if (n.priority === 1 || n.priority === 2) {
      reasons.unshift({ kind: "priority", level: n.priority });
      pressing = true;
    }
    if (n.status === "doing") {
      score += 15;
      reasons.push({ kind: "doing" });
      pressing = true;
    }
    const unlocks = unlockCount(n.id, edges, byId);
    if (unlocks > 0) {
      score += Math.min(30, unlocks * 10);
      reasons.push({ kind: "unlocks", n: unlocks });
      pressing = true;
    }
    if (pressing) out.push({ node: n, score, reasons });
  }

  const when = (n: TaskNode) => `${n.date ?? "9999-99-99"}${n.startTime ?? "99:99"}`;
  return out
    .sort((a, b) => b.score - a.score || when(a.node).localeCompare(when(b.node)) || (a.node.priority || 9) - (b.node.priority || 9))
    .slice(0, limit);
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/**
 * Minutes still free today inside working hours: from now (or the start of the day) to the end,
 * minus busy blocks (classes, timed tasks). Overlapping blocks count once.
 */
export function freeMinutes(opts: { dayStart: string; dayEnd: string; nowTime: string; busy: { start: string; end: string }[] }) {
  const from = Math.max(toMin(opts.dayStart), toMin(opts.nowTime));
  const to = toMin(opts.dayEnd);
  if (to <= from) return 0;
  const spans = opts.busy
    .map((b) => [Math.max(from, toMin(b.start)), Math.min(to, toMin(b.end))] as const)
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  let busy = 0;
  let curS = -1;
  let curE = -1;
  for (const [s, e] of spans) {
    if (s > curE) {
      busy += curE - curS;
      curS = s;
      curE = e;
    } else curE = Math.max(curE, e);
  }
  busy += curE - curS;
  return to - from - busy;
}
