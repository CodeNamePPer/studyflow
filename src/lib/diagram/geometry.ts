import type { HandleSide, TaskNode } from "../types.ts";
import { getShapeSpec } from "./palette.ts";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface RectCandidate {
  id: string;
  kind: TaskNode["kind"];
  rect: Rect;
}

const DEFAULT_TASK_W = 224;
const DEFAULT_TASK_H = 88;
const DEFAULT_MAIN_W = 256;
const DEFAULT_MAIN_H = 120;

/** Computes the flow-space bounding box of a TaskNode, preferring React Flow's measured size when available. */
export function getNodeRect(
  node: Pick<TaskNode, "kind" | "position" | "diagram">,
  measured?: { width?: number; height?: number },
): Rect {
  const isDiagram = node.kind === "shape" || node.kind === "group" || node.kind === "text";
  let fallbackW = node.kind === "main" ? DEFAULT_MAIN_W : DEFAULT_TASK_W;
  let fallbackH = node.kind === "main" ? DEFAULT_MAIN_H : DEFAULT_TASK_H;
  if (isDiagram) {
    const spec = getShapeSpec(node.kind === "shape" ? node.diagram?.shapeType : node.kind);
    fallbackW = node.diagram?.width ?? spec.defaultWidth;
    fallbackH = node.diagram?.height ?? spec.defaultHeight;
  }
  return {
    x: node.position.x,
    y: node.position.y,
    width: measured?.width && measured.width > 0 ? measured.width : fallbackW,
    height: measured?.height && measured.height > 0 ? measured.height : fallbackH,
  };
}

/**
 * Finds the best node under `point` in flow coordinates.
 * Prefers foreground nodes (task, main, shape, text) over background `group` frames so
 * dropping onto a box inside a swimlane connects to the box, not its surrounding frame.
 */
export function findNodeAtPoint(
  candidates: readonly RectCandidate[],
  point: Point,
  opts: { excludeId?: string; padding?: number } = {},
): RectCandidate | null {
  const pad = opts.padding ?? 0;
  let groupHit: RectCandidate | null = null;
  let foregroundHit: RectCandidate | null = null;
  let bestFgDist = Infinity;

  for (const c of candidates) {
    if (c.id === opts.excludeId) continue;
    const { x, y, width, height } = c.rect;
    const inside =
      point.x >= x - pad &&
      point.x <= x + width + pad &&
      point.y >= y - pad &&
      point.y <= y + height + pad;
    if (!inside) continue;

    if (c.kind === "group") {
      // Among nested groups, prefer the smallest enclosing group
      if (!groupHit || width * height < groupHit.rect.width * groupHit.rect.height) {
        groupHit = c;
      }
      continue;
    }

    const cx = x + width / 2;
    const cy = y + height / 2;
    const dist = Math.hypot(point.x - cx, point.y - cy);
    if (!foregroundHit || dist < bestFgDist) {
      foregroundHit = c;
      bestFgDist = dist;
    }
  }

  return foregroundHit ?? groupHit;
}

/** Picks the handle side on `rect` facing `point` most directly (aspect-ratio normalized). */
export function pickBestHandleSide(rect: Rect, point: Point): HandleSide {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const halfW = Math.max(1, rect.width / 2);
  const halfH = Math.max(1, rect.height / 2);
  const nx = (point.x - cx) / halfW;
  const ny = (point.y - cy) / halfH;

  if (Math.abs(nx) >= Math.abs(ny)) {
    return nx >= 0 ? "right" : "left";
  }
  return ny >= 0 ? "bottom" : "top";
}

/**
 * Picks the cleanest (sourceHandle, targetHandle) pair between two node rects.
 * If `fixedSourceHandle` is provided (e.g. user started dragging from a specific handle),
 * keeps it and picks the best `targetHandle` using `dropPoint` (if on the target edge) or relative centers.
 */
export function pickBestHandlePair(
  sourceRect: Rect,
  targetRect: Rect,
  opts: { fixedSourceHandle?: HandleSide | null; dropPoint?: Point } = {},
): { sourceHandle: HandleSide; targetHandle: HandleSide } {
  const tCenter: Point = {
    x: targetRect.x + targetRect.width / 2,
    y: targetRect.y + targetRect.height / 2,
  };

  const sourceHandle: HandleSide = opts.fixedSourceHandle ?? pickBestHandleSide(sourceRect, tCenter);

  // If the user dropped near a specific side of the target box (outside its inner 40% core),
  // honor that side; otherwise face the source box's anchor point cleanly.
  let targetHandle: HandleSide;
  if (opts.dropPoint) {
    const halfW = Math.max(1, targetRect.width / 2);
    const halfH = Math.max(1, targetRect.height / 2);
    const nx = (opts.dropPoint.x - tCenter.x) / halfW;
    const ny = (opts.dropPoint.y - tCenter.y) / halfH;
    const nearEdge = Math.max(Math.abs(nx), Math.abs(ny)) >= 0.42;
    targetHandle = nearEdge
      ? pickBestHandleSide(targetRect, opts.dropPoint)
      : pickBestHandleSide(targetRect, getHandlePoint(sourceRect, sourceHandle));
  } else {
    targetHandle = pickBestHandleSide(targetRect, getHandlePoint(sourceRect, sourceHandle));
  }

  return { sourceHandle, targetHandle };
}

/** Returns the exact flow-space midpoint coordinates of a handle side on `rect`. */
export function getHandlePoint(rect: Rect, side: HandleSide): Point {
  switch (side) {
    case "top":
      return { x: rect.x + rect.width / 2, y: rect.y };
    case "right":
      return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
    case "bottom":
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
    case "left":
      return { x: rect.x, y: rect.y + rect.height / 2 };
  }
}

/**
 * Converts a drag-start and drag-current flow point into a normalized positive Rect.
 * Supports dragging in any quadrant, optional grid snapping, and optional 1:1 Shift lock.
 */
export function normalizeDrawRect(
  start: Point,
  current: Point,
  opts: { snap?: number; lockSquare?: boolean } = {},
): Rect {
  const snap = opts.snap && opts.snap > 0 ? opts.snap : 0;
  const s = (v: number) => (snap ? Math.round(v / snap) * snap : Math.round(v));

  const x1 = s(start.x);
  const y1 = s(start.y);
  let x2 = s(current.x);
  let y2 = s(current.y);

  if (opts.lockSquare) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    x2 = x1 + (dx >= 0 ? side : -side);
    y2 = y1 + (dy >= 0 ? side : -side);
  }

  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}
