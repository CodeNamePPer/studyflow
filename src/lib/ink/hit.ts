import { boundsOverlap, inkId, strokeBounds, type Bounds, type InkPoint, type InkStroke } from "./model.ts";

/** Geometry for the eraser and the lasso. Page points throughout. */

export interface Pt {
  x: number;
  y: number;
}

export function distSqToSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  let t = len ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  const x = a.x + t * dx - p.x;
  const y = a.y + t * dy - p.y;
  return x * x + y * y;
}

const circleBounds = (c: Pt, r: number): Bounds => ({ minX: c.x - r, minY: c.y - r, maxX: c.x + r, maxY: c.y + r });

/** Does a circle at `c` (radius r) touch the stroke's line, counting half its nib width? */
export function strokeHitsCircle(s: InkStroke, c: Pt, r: number, bounds = strokeBounds(s)) {
  if (!boundsOverlap(bounds, circleBounds(c, r))) return false;
  const reach = r + s.size / 2;
  const r2 = reach * reach;
  const pts = s.points;
  if (pts.length === 1) return distSqToSegment(c, pts[0], pts[0]) <= r2;
  for (let i = 1; i < pts.length; i++) if (distSqToSegment(c, pts[i - 1], pts[i]) <= r2) return true;
  return false;
}

/** Ids of the strokes the eraser circle touches (stroke eraser). */
export function strokesHit(strokes: InkStroke[], c: Pt, r: number, boundsOf?: (s: InkStroke) => Bounds) {
  const ids: string[] = [];
  for (const s of strokes) if (strokeHitsCircle(s, c, r, boundsOf?.(s))) ids.push(s.id);
  return ids;
}

/** Adds points so no two neighbours are more than `step` apart (sparse mouse strokes erase cleanly). */
export function resample(points: InkPoint[], step: number): InkPoint[] {
  if (points.length < 2 || step <= 0) return points.slice();
  const out: InkPoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.floor(d / step);
    for (let k = 1; k <= n; k++) {
      const t = (k * step) / d;
      if (t >= 1) break;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, p: a.p + (b.p - a.p) * t });
    }
    out.push(b);
  }
  return out;
}

/**
 * Partial eraser: cuts out the part of the stroke under the circle.
 * Returns null when the stroke isn't touched, otherwise the pieces that are left (maybe none).
 */
export function eraseFromStroke(s: InkStroke, c: Pt, r: number, bounds = strokeBounds(s)): InkStroke[] | null {
  if (!strokeHitsCircle(s, c, r, bounds)) return null;
  const reach = r + s.size / 4;
  const r2 = reach * reach;
  const pts = resample(s.points, Math.max(0.5, r / 3));
  const pieces: InkStroke[] = [];
  let run: InkPoint[] = [];
  const close = () => {
    if (run.length >= 2) pieces.push({ ...s, id: inkId(), points: run });
    run = [];
  };
  for (const p of pts) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    if (dx * dx + dy * dy <= r2) close();
    else run.push(p);
  }
  close();
  return pieces;
}

export function pointInPolygon(p: Pt, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Strokes at least half inside the lasso loop. */
export function lassoSelect(strokes: InkStroke[], poly: Pt[], boundsOf: (s: InkStroke) => Bounds = strokeBounds): string[] {
  if (poly.length < 3) return [];
  const pb: Bounds = {
    minX: Math.min(...poly.map((p) => p.x)),
    minY: Math.min(...poly.map((p) => p.y)),
    maxX: Math.max(...poly.map((p) => p.x)),
    maxY: Math.max(...poly.map((p) => p.y)),
  };
  const ids: string[] = [];
  for (const s of strokes) {
    if (!boundsOverlap(boundsOf(s), pb)) continue;
    let inside = 0;
    for (const p of s.points) if (pointInPolygon(p, poly)) inside++;
    if (inside * 2 >= s.points.length) ids.push(s.id);
  }
  return ids;
}

export function translateStroke(s: InkStroke, dx: number, dy: number): InkStroke {
  return { ...s, points: s.points.map((p) => ({ x: p.x + dx, y: p.y + dy, p: p.p })) };
}
