import { nanoid } from "nanoid";
import type { TaskEdge, TaskNode } from "../types.ts";
import {
  getHandlePoint,
  getNodeRect,
  type Point,
  type Rect,
  type RectCandidate,
} from "./geometry.ts";

export type AlignAxis = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";

export interface NodeMove {
  id: string;
  position: Point;
}

export interface GroupPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const DEFAULT_GROUP_PADDING: GroupPadding = {
  top: 44,
  right: 24,
  bottom: 24,
  left: 24,
};

export interface SelectionClipboard {
  nodes: TaskNode[];
  edges: TaskEdge[];
  bounds: Rect;
  topLeft: Point;
  center: Point;
}

export interface PasteOptions {
  /** Target flow-space anchor (e.g. cursor position on right-click Paste). */
  anchor?: Point;
  /** How `anchor` aligns the pasted selection: `"center"` (default) or `"top-left"`. */
  anchorMode?: "center" | "top-left";
  /** Relative offset from original positions (e.g. `{ x: 32, y: 32 }` for Ctrl+V). Ignored when `anchor` is given. */
  offset?: Point;
  /** Optional grid snap size (> 0 snaps output positions to nearest multiple). */
  snap?: number;
  /** Optional ID generator override (defaults to `nanoid`). */
  makeId?: () => string;
  /** Optional ISO timestamp override (defaults to `new Date().toISOString()`). */
  now?: string;
}

export interface PastePayload {
  nodes: TaskNode[];
  edges: TaskEdge[];
  newIds: string[];
  newEdgeIds: string[];
}

function snapValue(value: number, snap?: number): number {
  const v = Number.isFinite(value) ? value : 0;
  const rounded = snap && snap > 0 ? Math.round(v / snap) * snap : Math.round(v);
  return rounded === 0 ? 0 : rounded;
}

function toIdSet(ids: ReadonlySet<string> | readonly string[]): ReadonlySet<string> {
  return ids instanceof Set ? ids : new Set(ids);
}

/** Computes the enclosing axis-aligned bounding box of `items`, or `null` if empty. */
export function computeBoundingBox(items: readonly RectCandidate[]): Rect | null {
  if (items.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const item of items) {
    const { x, y, width, height } = item.rect;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x + width > maxX) maxX = x + width;
    if (y + height > maxY) maxY = y + height;
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

/**
 * Captures a deep-cloned clipboard snapshot of the selected copyable nodes (excluding `kind === "main"`)
 * and all internal edges whose source AND target are both inside the copied node set.
 */
export function createSelectionClipboard(
  selectedNodeIds: ReadonlySet<string> | readonly string[],
  nodes: readonly TaskNode[],
  edges: readonly TaskEdge[],
): SelectionClipboard | null {
  const wanted = toIdSet(selectedNodeIds);
  if (wanted.size === 0) return null;

  const seenNodeIds = new Set<string>();
  const copiedNodes: TaskNode[] = [];
  for (const node of nodes) {
    if (!wanted.has(node.id) || node.kind === "main" || seenNodeIds.has(node.id)) continue;
    seenNodeIds.add(node.id);
    copiedNodes.push(structuredClone(node));
  }

  if (copiedNodes.length === 0) return null;

  const seenEdgeIds = new Set<string>();
  const copiedEdges: TaskEdge[] = [];
  for (const edge of edges) {
    if (
      !seenNodeIds.has(edge.source) ||
      !seenNodeIds.has(edge.target) ||
      seenEdgeIds.has(edge.id)
    ) {
      continue;
    }
    seenEdgeIds.add(edge.id);
    copiedEdges.push(structuredClone(edge));
  }

  const candidates: RectCandidate[] = copiedNodes.map((n) => ({
    id: n.id,
    kind: n.kind,
    rect: getNodeRect(n),
  }));
  const bounds = computeBoundingBox(candidates)!;

  return {
    nodes: copiedNodes,
    edges: copiedEdges,
    bounds,
    topLeft: { x: bounds.x, y: bounds.y },
    center: {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    },
  };
}

/**
 * Builds fresh nodes & internal edges from a `SelectionClipboard` with uniquely remapped IDs,
 * positioned either around an explicit `anchor` or shifted by `offset` (default `+32, +32`).
 * Never produces a `"main"` node.
 */
export function buildPastePayload(
  clipboard: SelectionClipboard,
  universeId: string,
  options: PasteOptions = {},
): PastePayload {
  const sourceNodes = clipboard.nodes.filter((n) => n.kind !== "main");
  if (sourceNodes.length === 0) {
    return { nodes: [], edges: [], newIds: [], newEdgeIds: [] };
  }

  const makeId = options.makeId ?? nanoid;
  const timestamp = options.now ?? new Date().toISOString();
  const snap = options.snap && options.snap > 0 ? options.snap : 0;

  let dx: number;
  let dy: number;
  if (
    options.anchor &&
    Number.isFinite(options.anchor.x) &&
    Number.isFinite(options.anchor.y)
  ) {
    const ref = options.anchorMode === "top-left" ? clipboard.topLeft : clipboard.center;
    dx = options.anchor.x - ref.x;
    dy = options.anchor.y - ref.y;
  } else {
    dx = options.offset && Number.isFinite(options.offset.x) ? options.offset.x : 32;
    dy = options.offset && Number.isFinite(options.offset.y) ? options.offset.y : 32;
  }

  const idMap = new Map<string, string>();
  const nextNodes: TaskNode[] = sourceNodes.map((n) => {
    const newId = makeId();
    idMap.set(n.id, newId);
    return {
      ...structuredClone(n),
      id: newId,
      universeId,
      position: {
        x: snapValue(n.position.x + dx, snap),
        y: snapValue(n.position.y + dy, snap),
      },
      gcalEventId: null,
      source: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  });

  const nextEdges: TaskEdge[] = [];
  for (const e of clipboard.edges) {
    const nextSource = idMap.get(e.source);
    const nextTarget = idMap.get(e.target);
    if (!nextSource || !nextTarget) continue;
    nextEdges.push({
      ...structuredClone(e),
      id: makeId(),
      universeId,
      source: nextSource,
      target: nextTarget,
      createdAt: timestamp,
    });
  }

  return {
    nodes: nextNodes,
    edges: nextEdges,
    newIds: nextNodes.map((n) => n.id),
    newEdgeIds: nextEdges.map((e) => e.id),
  };
}

/**
 * Aligns 2+ selected items against their shared bounding box along `axis`.
 * Returns moves only for items whose position changes.
 */
export function computeAlignMoves(
  items: readonly RectCandidate[],
  axis: AlignAxis,
  snap?: number,
): NodeMove[] {
  if (items.length < 2) return [];
  const bounds = computeBoundingBox(items);
  if (!bounds) return [];

  const minX = bounds.x;
  const maxX = bounds.x + bounds.width;
  const centerX = bounds.x + bounds.width / 2;
  const minY = bounds.y;
  const maxY = bounds.y + bounds.height;
  const centerY = bounds.y + bounds.height / 2;

  const moves: NodeMove[] = [];
  for (const item of items) {
    let nextX = item.rect.x;
    let nextY = item.rect.y;

    switch (axis) {
      case "left":
        nextX = snapValue(minX, snap);
        break;
      case "center":
        nextX = snapValue(centerX - item.rect.width / 2, snap);
        break;
      case "right":
        nextX = snapValue(maxX - item.rect.width, snap);
        break;
      case "top":
        nextY = snapValue(minY, snap);
        break;
      case "middle":
        nextY = snapValue(centerY - item.rect.height / 2, snap);
        break;
      case "bottom":
        nextY = snapValue(maxY - item.rect.height, snap);
        break;
    }

    if (nextX !== item.rect.x || nextY !== item.rect.y) {
      moves.push({ id: item.id, position: { x: nextX, y: nextY } });
    }
  }

  return moves;
}

/**
 * Distributes 3+ selected items evenly along `axis`, keeping the outermost two items fixed
 * and equalizing the gaps between consecutive interior items.
 * Returns moves only for interior items whose position changes.
 */
export function computeDistributeMoves(
  items: readonly RectCandidate[],
  axis: DistributeAxis,
  snap?: number,
): NodeMove[] {
  if (items.length < 3) return [];

  const indexed = items.map((item, idx) => ({ item, idx }));
  if (axis === "horizontal") {
    indexed.sort(
      (a, b) =>
        a.item.rect.x - b.item.rect.x ||
        a.item.rect.x + a.item.rect.width - (b.item.rect.x + b.item.rect.width) ||
        a.idx - b.idx,
    );
  } else {
    indexed.sort(
      (a, b) =>
        a.item.rect.y - b.item.rect.y ||
        a.item.rect.y + a.item.rect.height - (b.item.rect.y + b.item.rect.height) ||
        a.idx - b.idx,
    );
  }

  const sorted = indexed.map((entry) => entry.item);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const moves: NodeMove[] = [];

  if (axis === "horizontal") {
    const startEdge = first.rect.x + first.rect.width;
    const endEdge = last.rect.x;
    let interiorWidths = 0;
    for (let i = 1; i < sorted.length - 1; i++) {
      interiorWidths += sorted[i].rect.width;
    }
    const gap = (endEdge - startEdge - interiorWidths) / (sorted.length - 1);
    let cursor = startEdge + gap;

    for (let i = 1; i < sorted.length - 1; i++) {
      const item = sorted[i];
      const nextX = snapValue(cursor, snap);
      if (nextX !== item.rect.x) {
        moves.push({ id: item.id, position: { x: nextX, y: item.rect.y } });
      }
      cursor += item.rect.width + gap;
    }
  } else {
    const startEdge = first.rect.y + first.rect.height;
    const endEdge = last.rect.y;
    let interiorHeights = 0;
    for (let i = 1; i < sorted.length - 1; i++) {
      interiorHeights += sorted[i].rect.height;
    }
    const gap = (endEdge - startEdge - interiorHeights) / (sorted.length - 1);
    let cursor = startEdge + gap;

    for (let i = 1; i < sorted.length - 1; i++) {
      const item = sorted[i];
      const nextY = snapValue(cursor, snap);
      if (nextY !== item.rect.y) {
        moves.push({ id: item.id, position: { x: item.rect.x, y: nextY } });
      }
      cursor += item.rect.height + gap;
    }
  }

  return moves;
}

/**
 * Computes the enclosing rectangle for wrapping selected items in a `"group"` frame node.
 * Defaults to generous top padding (`44px`) for the frame title header and `24px` sides/bottom.
 */
export function computeGroupBounds(
  items: readonly RectCandidate[],
  padding?: Partial<GroupPadding>,
): Rect | null {
  const bounds = computeBoundingBox(items);
  if (!bounds) return null;

  const top = padding?.top ?? DEFAULT_GROUP_PADDING.top;
  const right = padding?.right ?? DEFAULT_GROUP_PADDING.right;
  const bottom = padding?.bottom ?? DEFAULT_GROUP_PADDING.bottom;
  const left = padding?.left ?? DEFAULT_GROUP_PADDING.left;

  return {
    x: snapValue(bounds.x - left),
    y: snapValue(bounds.y - top),
    width: snapValue(bounds.width + left + right),
    height: snapValue(bounds.height + top + bottom),
  };
}

/** Returns IDs of edges whose source AND target are both in `selectedNodeIds`. */
export function findConnectedSelectionEdges(
  selectedNodeIds: ReadonlySet<string> | readonly string[],
  allEdges: readonly TaskEdge[],
): string[] {
  const wanted = toIdSet(selectedNodeIds);
  if (wanted.size < 2) return [];
  const ids: string[] = [];
  for (const edge of allEdges) {
    if (wanted.has(edge.source) && wanted.has(edge.target)) {
      ids.push(edge.id);
    }
  }
  return ids;
}

function pointInRect(p: Point, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

function segmentIntersectsRect(p1: Point, p2: Point, r: Rect): boolean {
  if (pointInRect(p1, r) || pointInRect(p2, r)) return true;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  let t0 = 0;
  let t1 = 1;
  const checks: [number, number][] = [
    [-dx, p1.x - r.x],
    [dx, r.x + r.width - p1.x],
    [-dy, p1.y - r.y],
    [dy, r.y + r.height - p1.y],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

function normalizeRect(rect: Rect): Rect {
  const x = rect.width >= 0 ? rect.x : rect.x + rect.width;
  const y = rect.height >= 0 ? rect.y : rect.y + rect.height;
  return {
    x,
    y,
    width: Math.abs(rect.width),
    height: Math.abs(rect.height),
  };
}

/**
 * Finds IDs of edges whose endpoint segment intersects (mode `"partial"`, default)
 * or lies completely inside (mode `"full"`) the given flow-space `rect`.
 */
export function findEdgesInRect(
  rect: Rect,
  nodes: readonly RectCandidate[],
  allEdges: readonly TaskEdge[],
  mode: "partial" | "full" = "partial",
): string[] {
  if (nodes.length === 0 || allEdges.length === 0) return [];
  const box = normalizeRect(rect);
  const rectById = new Map<string, Rect>(nodes.map((n) => [n.id, n.rect]));
  const ids: string[] = [];

  for (const edge of allEdges) {
    const srcRect = rectById.get(edge.source);
    const tgtRect = rectById.get(edge.target);
    if (!srcRect || !tgtRect) continue;

    const p1: Point = edge.sourceHandle
      ? getHandlePoint(srcRect, edge.sourceHandle)
      : { x: srcRect.x + srcRect.width / 2, y: srcRect.y + srcRect.height / 2 };
    const p2: Point = edge.targetHandle
      ? getHandlePoint(tgtRect, edge.targetHandle)
      : { x: tgtRect.x + tgtRect.width / 2, y: tgtRect.y + tgtRect.height / 2 };

    const hit =
      mode === "full"
        ? pointInRect(p1, box) && pointInRect(p2, box)
        : segmentIntersectsRect(p1, p2, box);
    if (hit) ids.push(edge.id);
  }

  return ids;
}
