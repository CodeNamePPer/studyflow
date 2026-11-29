import { toIconName } from "@/lib/icons";
import type { TaskEdge, TaskNode, Universe } from "@/lib/types";
import { normalizeNode } from "./normalize";

/** App objects <-> Supabase rows (supabase/migrations/*_phase0_core.sql). user_id is filled by the DB default. */

export type Row = Record<string, unknown>;

export const toSpaceRow = (u: Universe): Row => ({
  id: u.id,
  type: "project",
  name: u.name.trim() || "Untitled",
  description: u.description ?? "",
  icon: u.icon,
  color: u.color,
  created_at: u.createdAt,
  updated_at: u.updatedAt,
});

export const fromSpaceRow = (r: Row): Universe => ({
  id: String(r.id),
  name: String(r.name ?? ""),
  description: String(r.description ?? ""),
  icon: toIconName(r.icon as string),
  color: String(r.color ?? "#3e63dd"),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

export const toTaskRow = (n: TaskNode): Row => ({
  id: n.id,
  space_id: n.universeId,
  kind: n.kind,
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
    gcalEventId: r.gcal_event_id,
    source: r.source,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

export const toLinkRow = (e: TaskEdge): Row => ({
  id: e.id,
  space_id: e.universeId,
  source: e.source,
  target: e.target,
  kind: e.kind ?? "flow",
  created_at: e.createdAt,
});

export const fromLinkRow = (r: Row): TaskEdge => ({
  id: String(r.id),
  universeId: String(r.space_id),
  source: String(r.source),
  target: String(r.target),
  kind: r.kind === "group" ? "group" : "flow",
  createdAt: iso(r.created_at),
});

/** Postgres returns "+00:00" offsets; keep everything as JS ISO strings so comparisons are simple. */
function iso(v: unknown) {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
}

/** Last-write-wins helper: is `incoming` at least as new as `current`? */
export const isNewerOrSame = (incoming: string, current?: string) => !current || Date.parse(incoming) >= Date.parse(current);
