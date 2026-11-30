import type { Pt } from "./hit.ts";
import { MIN_IMAGE_SIZE, MIN_TEXT_WIDTH, type PageItem } from "./items.ts";
import type { Bounds, InkStroke } from "./model.ts";

/*
  Pure 2D scale & rotation math and handle geometry for lasso selections (strokes + items).
  No "@/" imports so `node --test` can load this file directly.
*/

export type ScaleCorner = "nw" | "ne" | "sw" | "se";
export type SelectionHandle = ScaleCorner | "rotate";

/** Screen px distance of the rotate handle above the top centre of the selection box. */
export const ROTATE_HANDLE_PX = 28;
/** Screen px hit radius for each handle (18 px radius = 36 px touch target). */
export const HANDLE_HIT_PX = 18;
export const MIN_SELECTION_PT = 12;
export const MAX_SCALE_FACTOR = 12;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Normalizes an angle in radians to (-PI, PI]. */
export function normalizeAngle(rad: number): number {
  let a = ((rad + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if (a <= -Math.PI) a += Math.PI * 2;
  return Math.abs(a) < 1e-6 ? 0 : a;
}

/** Positions of the 4 corner handles and the top rotate handle in page points. */
export function selectionHandles(bounds: Bounds, camScale: number): Record<SelectionHandle, Pt> {
  const s = Math.max(0.1, camScale);
  return {
    nw: { x: bounds.minX, y: bounds.minY },
    ne: { x: bounds.maxX, y: bounds.minY },
    sw: { x: bounds.minX, y: bounds.maxY },
    se: { x: bounds.maxX, y: bounds.maxY },
    rotate: { x: (bounds.minX + bounds.maxX) / 2, y: bounds.minY - ROTATE_HANDLE_PX / s },
  };
}

/** Returns which selection handle (if any) is under page point `pt`. */
export function hitSelectionHandle(bounds: Bounds, pt: Pt, camScale: number): SelectionHandle | null {
  const handles = selectionHandles(bounds, camScale);
  const r = HANDLE_HIT_PX / Math.max(0.1, camScale);
  const r2 = r * r;
  let best: SelectionHandle | null = null;
  let bestD2 = r2;
  for (const key of ["rotate", "nw", "ne", "sw", "se"] as const) {
    const h = handles[key];
    const d2 = (pt.x - h.x) ** 2 + (pt.y - h.y) ** 2;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = key;
    }
  }
  return best;
}

/** The opposite corner of `bounds`, used as the fixed anchor when dragging `corner`. */
export function oppositeCorner(bounds: Bounds, corner: ScaleCorner): Pt {
  switch (corner) {
    case "nw":
      return { x: bounds.maxX, y: bounds.maxY };
    case "ne":
      return { x: bounds.minX, y: bounds.maxY };
    case "sw":
      return { x: bounds.maxX, y: bounds.minY };
    case "se":
      return { x: bounds.minX, y: bounds.minY };
  }
}

/** Computes scale factors `(sx, sy)` from dragging `corner` to `pt`, keeping aspect ratio by default. */
export function computeCornerScale(
  bounds: Bounds,
  corner: ScaleCorner,
  pt: Pt,
  keepAspect = true,
): { pivot: Pt; sx: number; sy: number } {
  const pivot = oppositeCorner(bounds, corner);
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const signX = corner === "ne" || corner === "se" ? 1 : -1;
  const signY = corner === "sw" || corner === "se" ? 1 : -1;

  const rawW = (pt.x - pivot.x) * signX;
  const rawH = (pt.y - pivot.y) * signY;
  const minSx = Math.max(0.1, MIN_SELECTION_PT / bw);
  const minSy = Math.max(0.1, MIN_SELECTION_PT / bh);

  let sx = clamp(rawW / bw, minSx, MAX_SCALE_FACTOR);
  let sy = clamp(rawH / bh, minSy, MAX_SCALE_FACTOR);

  if (keepAspect) {
    // Project onto the box diagonal so dragging diagonally scales smoothly
    const k = clamp((rawW * bw + rawH * bh) / (bw * bw + bh * bh), Math.max(0.1, MIN_SELECTION_PT / Math.max(bw, bh)), MAX_SCALE_FACTOR);
    sx = k;
    sy = k;
  }
  return { pivot, sx, sy };
}

/** Computes rotation delta in radians when dragging the rotate handle; optional 15° snapping. */
export function computeRotateAngle(center: Pt, startAngle: number, pt: Pt, snap15 = false): number {
  const cur = Math.atan2(pt.y - center.y, pt.x - center.x);
  let delta = normalizeAngle(cur - startAngle);
  if (snap15) {
    const step = Math.PI / 12; // 15°
    delta = Math.round(delta / step) * step;
  }
  return normalizeAngle(delta);
}

/* ---------- point / stroke / item transforms ---------- */

export function scalePoint(p: Pt, pivot: Pt, sx: number, sy: number): Pt {
  return {
    x: pivot.x + (p.x - pivot.x) * sx,
    y: pivot.y + (p.y - pivot.y) * sy,
  };
}

export function rotatePoint(p: Pt, pivot: Pt, angle: number): Pt {
  if (!angle) return { x: p.x, y: p.y };
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = p.x - pivot.x;
  const dy = p.y - pivot.y;
  return {
    x: pivot.x + dx * cos - dy * sin,
    y: pivot.y + dx * sin + dy * cos,
  };
}

/** Scales stroke points around `pivot` and scales stroke `size` so lines keep their visual weight. */
export function scaleStroke(s: InkStroke, pivot: Pt, sx: number, sy: number): InkStroke {
  const k = Math.sqrt(Math.abs(sx * sy));
  const nextSize = clamp(Math.round(s.size * k * 100) / 100, 0.5, 120);
  return {
    ...s,
    size: nextSize,
    points: s.points.map((pt) => {
      const q = scalePoint(pt, pivot, sx, sy);
      return { x: q.x, y: q.y, p: pt.p };
    }),
  };
}

/** Rotates stroke points around `pivot` by `angle` radians. */
export function rotateStroke(s: InkStroke, pivot: Pt, angle: number): InkStroke {
  if (!angle) return s;
  return {
    ...s,
    points: s.points.map((pt) => {
      const q = rotatePoint(pt, pivot, angle);
      return { x: q.x, y: q.y, p: pt.p };
    }),
  };
}

/** Scales a text box or image item around `pivot`. */
export function scaleItem(item: PageItem, pivot: Pt, sx: number, sy: number): PageItem {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const nc = scalePoint({ x: cx, y: cy }, pivot, sx, sy);
  const k = Math.sqrt(Math.abs(sx * sy));
  if (item.kind === "text") {
    const nw = clamp(item.w * sx, MIN_TEXT_WIDTH, 14400);
    const nh = clamp(item.h * sy, 16, 14400);
    const fontSize = clamp(Math.round(item.fontSize * k * 10) / 10, 6, 200);
    return { ...item, x: nc.x - nw / 2, y: nc.y - nh / 2, w: nw, h: nh, fontSize };
  }
  const aspect = item.aspect > 0 ? item.aspect : item.w / Math.max(1, item.h);
  const minW = Math.max(MIN_IMAGE_SIZE, MIN_IMAGE_SIZE * aspect);
  const nw = clamp(item.w * k, minW, 14400);
  const nh = nw / aspect;
  return { ...item, x: nc.x - nw / 2, y: nc.y - nh / 2, w: nw, h: nh };
}

/** Rotates a text box or image item around `pivot` by `angle` radians. */
export function rotateItem(item: PageItem, pivot: Pt, angle: number): PageItem {
  if (!angle) return item;
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const nc = rotatePoint({ x: cx, y: cy }, pivot, angle);
  const nextRot = normalizeAngle((item.rotation ?? 0) + angle);
  const out: PageItem = { ...item, x: nc.x - item.w / 2, y: nc.y - item.h / 2 };
  if (nextRot) out.rotation = nextRot;
  else delete out.rotation;
  return out;
}
