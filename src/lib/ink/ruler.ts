import type { Pt } from "./hit.ts";

/*
  The ruler: a straight-edge overlay in screen space (it stays put while the pages scroll).
  Pure geometry for hit testing, angle snapping and locking a stroke to its edge.
*/

export interface Ruler {
  /** centre, viewport px */
  cx: number;
  cy: number;
  /** radians, clockwise on screen */
  angle: number;
}

/** body width, px */
export const RULER_WIDTH = 72;
/** strokes starting this close (px) outside an edge lock to it */
export const RULER_EDGE_ZONE = 22;
/** 1 mm in points */
export const MM_PT = 72 / 25.4;

/** p in the ruler's frame: u along it, v across (v < 0 = the top edge side). */
export function rulerLocal(r: Ruler, p: Pt): Pt {
  const dx = p.x - r.cx;
  const dy = p.y - r.cy;
  const c = Math.cos(r.angle);
  const s = Math.sin(r.angle);
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

export const onRulerBody = (r: Ruler, p: Pt, width = RULER_WIDTH) => Math.abs(rulerLocal(r, p).y) <= width / 2;

export interface RulerEdge {
  /** a point on the edge line, px */
  point: Pt;
  /** unit direction along the edge */
  dir: Pt;
  /** unit normal pointing away from the ruler */
  normal: Pt;
}

/** The edge a stroke starting at `p` locks to: the nearer one, if p is on the ruler or within `zone` of it. */
export function rulerEdgeAt(r: Ruler, p: Pt, width = RULER_WIDTH, zone = RULER_EDGE_ZONE): RulerEdge | null {
  const v = rulerLocal(r, p).y;
  if (Math.abs(v) > width / 2 + zone) return null;
  const side = v < 0 ? -1 : 1;
  const c = Math.cos(r.angle);
  const s = Math.sin(r.angle);
  const normal = { x: -s * side + 0, y: c * side + 0 }; // + 0: no -0
  return { point: { x: r.cx + (normal.x * width) / 2, y: r.cy + (normal.y * width) / 2 }, dir: { x: c, y: s }, normal };
}

/** The foot of p on the line through `origin` along unit `dir`. */
export function projectOntoLine(p: Pt, origin: Pt, dir: Pt): Pt {
  const t = (p.x - origin.x) * dir.x + (p.y - origin.y) * dir.y;
  return { x: origin.x + dir.x * t, y: origin.y + dir.y * t };
}

/** Snap to 0 / 45 / 90 / … degrees when within `tolDeg`. */
export function snapRulerAngle(angle: number, tolDeg = 3): number {
  const step = Math.PI / 4;
  const k = Math.round(angle / step) * step + 0;
  return Math.abs(angle - k) <= (tolDeg * Math.PI) / 180 ? k : angle;
}

/** The angle to show, 0–179°, counter-clockwise like a protractor (the ruler has no front or back). */
export function rulerDegrees(angle: number): number {
  const d = Math.round((-angle * 180) / Math.PI) % 180;
  return (d + 180) % 180;
}
