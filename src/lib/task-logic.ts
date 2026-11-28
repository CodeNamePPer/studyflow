import type { TaskEdge, TaskNode } from "@/lib/types";

export function parentIds(nodeId: string, edges: TaskEdge[]): string[] {
  return edges.filter((e) => e.target === nodeId).map((e) => e.source);
}

export function childIds(nodeId: string, edges: TaskEdge[]): string[] {
  return edges.filter((e) => e.source === nodeId).map((e) => e.target);
}

/** Tasks that still have an unfinished task before them. The Main node never blocks. */
export function blockedSet(nodes: TaskNode[], edges: TaskEdge[]): Set<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const blocked = new Set<string>();
  for (const e of edges) {
    if (e.kind === "group") continue;
    const p = byId.get(e.source);
    const t = byId.get(e.target);
    if (!p || !t || t.kind === "main") continue;
    if (p.kind !== "main" && p.status !== "done") blocked.add(t.id);
  }
  return blocked;
}

/** True if adding source -> target would make a loop (target already reaches source). */
export function wouldCreateCycle(source: string, target: string, edges: TaskEdge[]): boolean {
  if (source === target) return true;
  const stack = [target];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === source) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of childIds(id, edges)) stack.push(c);
  }
  return false;
}

/**
 * Nodes hidden by collapsed branches. Walks from every root (node without parents)
 * and stops expanding at collapsed nodes; whatever is never reached is hidden.
 */
export function computeHidden(nodes: TaskNode[], edges: TaskEdge[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const hasParent = new Set(edges.map((e) => e.target));
  const visible = new Set<string>();
  const queue = nodes.filter((n) => !hasParent.has(n.id)).map((n) => n.id);
  while (queue.length) {
    const id = queue.shift()!;
    if (visible.has(id)) continue;
    visible.add(id);
    if (byId.get(id)?.collapsed) continue;
    for (const c of childIds(id, edges)) queue.push(c);
  }
  const hidden = new Set(nodes.filter((n) => !visible.has(n.id)).map((n) => n.id));

  const hiddenCount = new Map<string, number>();
  for (const n of nodes) {
    if (!n.collapsed || hidden.has(n.id)) continue;
    const seen = new Set<string>();
    const stack = childIds(n.id, edges);
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      if (hidden.has(id)) stack.push(...childIds(id, edges));
    }
    hiddenCount.set(n.id, [...seen].filter((id) => hidden.has(id)).length);
  }
  return { hidden, hiddenCount };
}

export function progressOf(nodes: TaskNode[]) {
  const tasks = nodes.filter((n) => n.kind === "task");
  const done = tasks.filter((n) => n.status === "done").length;
  return { total: tasks.length, done, ratio: tasks.length ? done / tasks.length : 0 };
}
