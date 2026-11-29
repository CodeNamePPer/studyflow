/*
  Ink data model. Pure: no "@/" imports, so `node --test` can load these files directly.
  Coordinates are in page points (1/72 inch), origin at the page's top-left.
*/

export type InkTool = "pen" | "highlighter";

/** x, y in points; p = pressure 0..1 */
export interface InkPoint {
  x: number;
  y: number;
  p: number;
}

export interface InkStroke {
  id: string;
  tool: InkTool;
  /** CSS colour, "#rrggbb" */
  color: string;
  /** nib width in points */
  size: number;
  points: InkPoint[];
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Highlighter strokes are drawn translucent, under the pen. */
export const HIGHLIGHTER_ALPHA = 0.42;

export function strokeBounds(s: InkStroke): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of s.points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const pad = s.size / 2 + 1;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

export const boundsOverlap = (a: Bounds, b: Bounds) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

export function unionBounds(list: Bounds[]): Bounds | null {
  if (!list.length) return null;
  return list.reduce((a, b) => ({
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }));
}

/** Random id that works in Node tests and browsers. */
export function inkId() {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 16);
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
}
