import type { TaskEdge, TaskNode } from "./types.ts";

export const isDiagramNode = (n: Pick<TaskNode, "kind">): boolean =>
  n.kind === "shape" || n.kind === "group" || n.kind === "text";

export function parentIds(nodeId: string, edges: TaskEdge[]): string[] {
  return edges.filter((e) => e.target === nodeId).map((e) => e.source);
}

export function childIds(nodeId: string, edges: TaskEdge[]): string[] {
  return edges.filter((e) => e.source === nodeId).map((e) => e.target);
}

/** Tasks that still have an unfinished task before them. The Main node and diagram nodes never block or get blocked. */
export function blockedSet(nodes: TaskNode[], edges: TaskEdge[]): Set<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const blocked = new Set<string>();
  for (const e of edges) {
    if ((e.kind ?? "flow") !== "flow") continue;
    const p = byId.get(e.source);
    const t = byId.get(e.target);
    if (!p || !t) continue;
    if (p.kind !== "task" || t.kind !== "task") continue;
    if (p.status !== "done") blocked.add(t.id);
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
 * and stops expanding at collapsed nodes; cycle-only components not behind any
 * collapsed ancestor remain visible (so diagram loops A <-> B never disappear).
 */
export function computeHidden(nodes: TaskNode[], edges: TaskEdge[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const children = new Map<string, string[]>();
  const parents = new Map<string, string[]>();
  for (const n of nodes) {
    children.set(n.id, []);
    parents.set(n.id, []);
  }
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    children.get(e.source)!.push(e.target);
    parents.get(e.target)!.push(e.source);
  }

  const visible = new Set<string>();
  const behindCollapsed = new Set<string>();

  const expandVisible = (seeds: string[]) => {
    const queue = [...seeds];
    const newlyCollapsed: string[] = [];
    while (queue.length) {
      const id = queue.shift()!;
      if (visible.has(id)) continue;
      visible.add(id);
      if (byId.get(id)?.collapsed) {
        newlyCollapsed.push(id);
        continue;
      }
      for (const c of children.get(id) ?? []) {
        if (!visible.has(c)) queue.push(c);
      }
    }
    const hideQueue: string[] = [];
    for (const cid of newlyCollapsed) {
      for (const c of children.get(cid) ?? []) {
        if (!behindCollapsed.has(c)) hideQueue.push(c);
      }
    }
    while (hideQueue.length) {
      const id = hideQueue.shift()!;
      if (behindCollapsed.has(id)) continue;
      behindCollapsed.add(id);
      for (const c of children.get(id) ?? []) {
        if (!behindCollapsed.has(c)) hideQueue.push(c);
      }
    }
  };

  // 1. Walk from all roots (nodes with no incoming edge from an existing node)
  expandVisible(nodes.filter((n) => (parents.get(n.id)?.length ?? 0) === 0).map((n) => n.id));

  // 2. Resolve pure cyclic components (no roots, and not behind any visible collapsed node)
  while (true) {
    const remaining = new Set<string>();
    for (const n of nodes) {
      if (!visible.has(n.id) && !behindCollapsed.has(n.id)) remaining.add(n.id);
    }
    if (!remaining.size) break;

    // Kosaraju pass 1 on remaining subgraph -> finish order puts a source SCC node last
    const visited = new Set<string>();
    const order: string[] = [];
    for (const start of remaining) {
      if (visited.has(start)) continue;
      const stack: [string, boolean][] = [[start, false]];
      while (stack.length) {
        const [id, done] = stack.pop()!;
        if (done) {
          order.push(id);
          continue;
        }
        if (visited.has(id)) continue;
        visited.add(id);
        stack.push([id, true]);
        for (const c of children.get(id) ?? []) {
          if (remaining.has(c) && !visited.has(c)) stack.push([c, false]);
        }
      }
    }

    // Kosaraju pass 2 from the last-finished node on transposed remaining subgraph -> exact source SCC
    const rootCandidate = order[order.length - 1];
    const sourceScc: string[] = [];
    const sccSeen = new Set<string>([rootCandidate]);
    const backStack = [rootCandidate];
    while (backStack.length) {
      const id = backStack.pop()!;
      sourceScc.push(id);
      for (const p of parents.get(id) ?? []) {
        if (remaining.has(p) && !sccSeen.has(p)) {
          sccSeen.add(p);
          backStack.push(p);
        }
      }
    }

    // If any member of this source cycle is collapsed, keep collapsed members visible so user can expand them
    const collapsedInScc = sourceScc.filter((id) => byId.get(id)?.collapsed);
    expandVisible(collapsedInScc.length ? collapsedInScc : [rootCandidate]);
  }

  const hidden = new Set(nodes.filter((n) => !visible.has(n.id)).map((n) => n.id));

  const hiddenCount = new Map<string, number>();
  for (const n of nodes) {
    if (!n.collapsed || hidden.has(n.id)) continue;
    const seen = new Set<string>();
    const stack = [...(children.get(n.id) ?? [])];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      if (hidden.has(id)) stack.push(...(children.get(id) ?? []));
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
