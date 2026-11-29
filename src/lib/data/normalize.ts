import type { TaskNode, TaskStatus } from "@/lib/types";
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
