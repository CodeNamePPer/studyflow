import { distSqToSegment, type Pt } from "./hit.ts";
import type { InkPoint } from "./model.ts";

/*
  Shape recognition for "draw and hold": a hand-drawn stroke → a clean line, rectangle,
  ellipse, triangle, arrow or polygon, or null when nothing fits well (the stroke stays as drawn).
  Pure geometry in page points. The engine shows the shape, lets the user drag it while still
  holding (adjustShape), and stores it as an ordinary stroke (shapePoints).
*/

export type Shape =
  | { kind: "line"; a: Pt; b: Pt }
  /** a = tail, b = tip; head = barb length, spread = barb angle from the shaft (radians) */
  | { kind: "arrow"; a: Pt; b: Pt; head: number; spread: number }
  /** centre, full width/height, rotation (radians) */
  | { kind: "rect"; cx: number; cy: number; w: number; h: number; rot: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; rot: number }
  /** triangle and other polygons (closed), or an open polyline */
  | { kind: "polygon"; points: Pt[]; closed: boolean };

export interface ShapeOptions {
  /** lines within this many degrees of horizontal / vertical become exactly horizontal / vertical */
  axisSnapDeg?: number;
}

export interface AdjustOptions extends ShapeOptions {
  /** Shift or a second finger: lines in 15° steps, rectangle → square, ellipse → circle */
  constrain?: boolean;
}

const DEG = Math.PI / 180;
const SAMPLES = 96;
const MIN_SIZE = 6;

/* ---------- small geometry ---------- */

const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const mid = (a: Pt, b: Pt): Pt => lerp(a, b, 0.5);
const rot = (p: Pt, ang: number): Pt => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;

export function pathLength(pts: Pt[]) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]);
  return l;
}

/** `n` points spaced evenly along the path. */
export function resampleEven(pts: Pt[], n: number): Pt[] {
  const total = pathLength(pts);
  if (pts.length < 2 || total === 0) return pts.slice(0, 1);
  const step = total / (n - 1);
  const out: Pt[] = [{ x: pts[0].x, y: pts[0].y }];
  let prev: Pt = pts[0];
  let acc = 0;
  for (let i = 1; i < pts.length && out.length < n - 1; i++) {
    const cur = pts[i];
    let d = dist(prev, cur);
    while (acc + d >= step && d > 0 && out.length < n - 1) {
      const q = lerp(prev, cur, (step - acc) / d);
      out.push(q);
      prev = q;
      d = dist(prev, cur);
      acc = 0;
    }
    acc += d;
    prev = cur;
  }
  const last = pts[pts.length - 1];
  while (out.length < n) out.push({ x: last.x, y: last.y });
  return out;
}

/** Douglas–Peucker: indices of the corners that keep the path within `eps`. */
function corners(pts: Pt[], eps: number): number[] {
  const n = pts.length;
  if (n < 3) return pts.map((_, i) => i);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const e2 = eps * eps;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [s, e] = stack.pop() as [number, number];
    let best = -1;
    let bestD = e2;
    for (let i = s + 1; i < e; i++) {
      const d = distSqToSegment(pts[i], pts[s], pts[e]);
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([s, best], [best, e]);
    }
  }
  const out: number[] = [];
  keep.forEach((k, i) => k && out.push(i));
  return out;
}

/** Turn at b going a → b → c, 0 (straight on) to π (straight back). */
function turn(a: Pt, b: Pt, c: Pt) {
  const u = sub(b, a);
  const v = sub(c, b);
  const lu = Math.hypot(u.x, u.y);
  const lv = Math.hypot(v.x, v.y);
  if (!lu || !lv) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (lu * lv))));
}

/** Angle between two directions from a common point, 0..π. */
const angleBetween = (u: Pt, v: Pt) => Math.abs(Math.atan2(cross(u, v), u.x * v.x + u.y * v.y));

function meanDistToPolyline(pts: Pt[], poly: Pt[], closed: boolean) {
  const edges = closed ? poly.length : poly.length - 1;
  let sum = 0;
  for (const p of pts) {
    let best = Infinity;
    for (let i = 0; i < edges; i++) best = Math.min(best, distSqToSegment(p, poly[i], poly[(i + 1) % poly.length]));
    sum += Math.sqrt(best);
  }
  return sum / pts.length;
}

function maxDevFromChord(pts: Pt[], from: number, to: number) {
  let m = 0;
  for (let i = from + 1; i < to; i++) m = Math.max(m, distSqToSegment(pts[i], pts[from], pts[to]));
  return Math.sqrt(m);
}

function polyLength(poly: Pt[], closed: boolean) {
  return pathLength(poly) + (closed && poly.length > 1 ? dist(poly[poly.length - 1], poly[0]) : 0);
}

/** Snap an angle to the nearest multiple of `step` when it is within `tol`. */
function snapAngle(ang: number, step: number, tol: number) {
  const k = Math.round(ang / step) * step;
  return Math.abs(ang - k) <= tol ? k : ang;
}

/* ---------- fits ---------- */

function fitEllipse(pts: Pt[]) {
  let cx = 0;
  let cy = 0;
  for (const p of pts) {
    cx += p.x;
    cy += p.y;
  }
  cx /= pts.length;
  cy /= pts.length;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of pts) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const local = pts.map((p) => rot({ x: p.x - cx, y: p.y - cy }, -angle));
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const q of local) {
    minU = Math.min(minU, q.x);
    maxU = Math.max(maxU, q.x);
    minV = Math.min(minV, q.y);
    maxV = Math.max(maxV, q.y);
  }
  const rx = Math.max(0.5, (maxU - minU) / 2);
  const ry = Math.max(0.5, (maxV - minV) / 2);
  const cu = (maxU + minU) / 2;
  const cv = (maxV + minV) / 2;
  let err = 0;
  for (const q of local) {
    const u = q.x - cu;
    const v = q.y - cv;
    const r = Math.hypot(u, v);
    const k = Math.hypot(u / rx, v / ry);
    err += k ? r * Math.abs(1 - 1 / k) : Math.min(rx, ry);
  }
  const c = add({ x: cx, y: cy }, rot({ x: cu, y: cv }, angle));
  const shape: Extract<Shape, { kind: "ellipse" }> = { kind: "ellipse", cx: c.x, cy: c.y, rx, ry, rot: angle };
  return { shape, err: err / pts.length, perimeter: ellipsePerimeter(rx, ry) };
}

const ellipsePerimeter = (a: number, b: number) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

/** Corners of a closed path: merge near ones, drop the ones that don't turn. */
function closedCorners(pts: Pt[], minEdge: number, flat: number): Pt[] {
  let poly = corners(pts, minEdge / 2).map((i) => pts[i]);
  let changed = true;
  while (changed && poly.length > 2) {
    changed = false;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const b = poly[i];
      const c = poly[(i + 1) % n];
      if (dist(b, c) < minEdge) {
        poly = poly.filter((_, k) => k !== i && k !== (i + 1) % n);
        poly.splice(Math.min(i, poly.length), 0, mid(b, c));
        changed = true;
        break;
      }
    }
    if (changed) continue;
    for (let i = 0; i < n; i++) {
      if (turn(poly[(i - 1 + n) % n], poly[i], poly[(i + 1) % n]) < flat) {
        poly.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return poly;
}

function fitRect(v: Pt[]): Extract<Shape, { kind: "rect" }> {
  // average edge direction, folded into a quarter turn
  let s = 0;
  let c = 0;
  for (let i = 0; i < 4; i++) {
    const e = sub(v[(i + 1) % 4], v[i]);
    const a = Math.atan2(e.y, e.x) * 4;
    s += Math.sin(a);
    c += Math.cos(a);
  }
  const angle = snapAngle(Math.atan2(s, c) / 4, Math.PI / 2, 8 * DEG);
  const cen = { x: v.reduce((a, p) => a + p.x, 0) / 4, y: v.reduce((a, p) => a + p.y, 0) / 4 };
  const local = v.map((p) => rot(sub(p, cen), -angle));
  const us = local.map((p) => p.x).sort((a, b) => a - b);
  const vs = local.map((p) => p.y).sort((a, b) => a - b);
  const left = (us[0] + us[1]) / 2;
  const right = (us[2] + us[3]) / 2;
  const top = (vs[0] + vs[1]) / 2;
  const bottom = (vs[2] + vs[3]) / 2;
  let w = right - left;
  let h = bottom - top;
  if (Math.abs(w - h) / Math.max(w, h) < 0.06) w = h = (w + h) / 2;
  const cc = add(cen, rot({ x: (left + right) / 2, y: (top + bottom) / 2 }, angle));
  return { kind: "rect", cx: cc.x, cy: cc.y, w, h, rot: angle || 0 };
}

/** A triangle with an edge close to horizontal gets that edge exactly level. */
function levelTriangle(v: Pt[]): Pt[] {
  const cen = { x: (v[0].x + v[1].x + v[2].x) / 3, y: (v[0].y + v[1].y + v[2].y) / 3 };
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const e = sub(v[(i + 1) % 3], v[i]);
    const a = Math.atan2(e.y, e.x);
    const off = a - Math.round(a / Math.PI) * Math.PI;
    if (Math.abs(off) < Math.abs(best)) best = off;
  }
  if (Math.abs(best) > 6 * DEG) return v;
  return v.map((p) => add(cen, rot(sub(p, cen), -best)));
}

function rectCorners(r: Extract<Shape, { kind: "rect" }>): Pt[] {
  const c = { x: r.cx, y: r.cy };
  const hw = r.w / 2;
  const hh = r.h / 2;
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ].map((p) => add(c, rot(p, r.rot)));
}

function snapLine<T extends { a: Pt; b: Pt }>(s: T, tolDeg: number, keepA: boolean): T {
  const d = sub(s.b, s.a);
  const len = Math.hypot(d.x, d.y);
  const ang = Math.atan2(d.y, d.x);
  const snapped = snapAngle(ang, Math.PI / 2, tolDeg * DEG);
  if (snapped === ang) return s;
  const dir = { x: Math.cos(snapped) * len, y: Math.sin(snapped) * len };
  if (keepA) return { ...s, b: add(s.a, dir) };
  const m = mid(s.a, s.b);
  return { ...s, a: sub(m, { x: dir.x / 2, y: dir.y / 2 }), b: add(m, { x: dir.x / 2, y: dir.y / 2 }) };
}

/* ---------- recognition ---------- */

/** The clean shape this stroke looks like, or null to leave it as drawn. */
export function recognizeShape(input: Pt[], opts: ShapeOptions = {}): Shape | null {
  const axis = opts.axisSnapDeg ?? 5;
  if (input.length < 2) return null;
  const total = pathLength(input);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of input) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const diag = Math.hypot(maxX - minX, maxY - minY);
  if (total < MIN_SIZE * 1.5 || diag < MIN_SIZE) return null;

  const pts = resampleEven(input, SAMPLES);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const chord = dist(first, last);
  // length of the evenly resampled path: sample-to-sample jitter doesn't count
  const smooth = pathLength(pts);

  // straight line
  if (chord > 0 && smooth / chord < 1.12 && maxDevFromChord(pts, 0, pts.length - 1) <= Math.max(1.5, 0.05 * chord)) {
    return snapLine({ kind: "line" as const, a: first, b: last }, axis, false);
  }

  if (chord < 0.22 * smooth) return recognizeClosed(pts, smooth, diag);
  return recognizeOpen(pts, smooth, diag, axis);
}

function recognizeClosed(pts: Pt[], total: number, diag: number): Shape | null {
  const e = fitEllipse(pts);
  const eRatio = total / e.perimeter;
  const ellipseOk = e.err / diag < 0.045 && eRatio > 0.8 && eRatio < 1.4;

  let poly: { shape: Shape; err: number } | null = null;
  const v = closedCorners(pts, 0.1 * diag, 32 * DEG);
  if (v.length === 4) {
    const quadAngles = v.map((p, i) => Math.PI - turn(v[(i + 3) % 4], p, v[(i + 1) % 4]));
    if (quadAngles.every((a) => Math.abs(a - Math.PI / 2) < 25 * DEG)) {
      const r = fitRect(v);
      poly = { shape: r, err: meanDistToPolyline(pts, rectCorners(r), true) };
    } else {
      poly = { shape: { kind: "polygon", points: v, closed: true }, err: meanDistToPolyline(pts, v, true) };
    }
  } else if (v.length === 3 || v.length === 5 || v.length === 6) {
    const points = v.length === 3 ? levelTriangle(v) : v;
    poly = { shape: { kind: "polygon", points, closed: true }, err: meanDistToPolyline(pts, points, true) };
  }
  if (poly) {
    const ratio = total / polyLength(v, true);
    const ok = poly.err / diag < 0.04 && ratio > 0.8 && ratio < 1.4;
    if (ok && (!ellipseOk || poly.err < 0.6 * e.err)) return poly.shape;
  }
  if (!ellipseOk) return null;

  const s = e.shape;
  if (Math.min(s.rx, s.ry) / Math.max(s.rx, s.ry) > 0.88) {
    const r = (s.rx + s.ry) / 2;
    return { ...s, rx: r, ry: r, rot: 0 };
  }
  return { ...s, rot: snapAngle(s.rot, Math.PI / 2, 10 * DEG) };
}

function recognizeOpen(pts: Pt[], total: number, diag: number, axis: number): Shape | null {
  // corners of the open path, endpoints fixed
  let idx = corners(pts, 0.05 * diag);
  let changed = true;
  while (changed && idx.length > 2) {
    changed = false;
    for (let k = 1; k < idx.length - 1; k++) {
      const a = pts[idx[k - 1]];
      const b = pts[idx[k]];
      const c = pts[idx[k + 1]];
      if (dist(a, b) < 0.04 * diag || turn(a, b, c) < 25 * DEG) {
        idx = idx.filter((_, j) => j !== k);
        changed = true;
        break;
      }
    }
  }
  const v = idx.map((i) => pts[i]);
  if (v.length < 3 || v.length > 5) return null;
  const straight = (k: number) => maxDevFromChord(pts, idx[k], idx[k + 1]) <= Math.max(1, 0.07 * dist(v[k], v[k + 1]));

  // arrow: shaft, then one or two barbs at the tip (with an optional return to the tip in between)
  const [tail, tip] = v;
  const shaft = dist(tail, tip);
  const back = sub(tail, tip);
  const rest = v.slice(2);
  const reach = Math.max(...rest.map((p) => dist(p, tip)));
  const barbs = rest.filter((p) => dist(p, tip) >= 0.35 * reach);
  const returns = rest.length - barbs.length;
  if (shaft >= 0.4 * total && straight(0) && barbs.length >= 1 && barbs.length <= 2 && returns <= 1) {
    const ok = barbs.every((p) => {
      const len = dist(p, tip);
      const ang = angleBetween(back, sub(p, tip));
      return len >= 0.06 * shaft && len <= 0.6 * shaft && ang >= 12 * DEG && ang <= 75 * DEG;
    });
    const sides = barbs.length < 2 || cross(back, sub(barbs[0], tip)) * cross(back, sub(barbs[1], tip)) < 0;
    if (ok && sides && meanDistToPolyline(pts, v, false) / diag < 0.04) {
      const head = barbs.reduce((s, p) => s + dist(p, tip), 0) / barbs.length;
      const spread = barbs.reduce((s, p) => s + angleBetween(back, sub(p, tip)), 0) / barbs.length;
      return snapLine({ kind: "arrow" as const, a: tail, b: tip, head, spread: Math.max(20 * DEG, Math.min(50 * DEG, spread)) }, axis, true);
    }
  }

  // open polyline of two or three straight segments
  if (v.length > 4) return null;
  for (let k = 0; k < v.length - 1; k++) {
    if (!straight(k) || dist(v[k], v[k + 1]) < 0.15 * total) return null;
  }
  for (let k = 1; k < v.length - 1; k++) if (turn(v[k - 1], v[k], v[k + 1]) < 30 * DEG) return null;
  if (meanDistToPolyline(pts, v, false) / diag > 0.035) return null;
  return { kind: "polygon", points: v, closed: false };
}

/* ---------- adjusting while held ---------- */

/**
 * The shape after the pen moved from `from` (where it was when the shape snapped) to `to`:
 * a line's end follows the pen, a rectangle's nearest corner follows it, an ellipse grows
 * towards it, other shapes scale about their centre.
 */
export function adjustShape(base: Shape, from: Pt, to: Pt, opts: AdjustOptions = {}): Shape {
  const constrain = !!opts.constrain;
  switch (base.kind) {
    case "line":
    case "arrow": {
      const d = sub(to, base.a);
      const len = Math.hypot(d.x, d.y);
      if (constrain && len > 0) {
        const ang = Math.round(Math.atan2(d.y, d.x) / (15 * DEG)) * 15 * DEG;
        return { ...base, b: add(base.a, { x: Math.cos(ang) * len, y: Math.sin(ang) * len }) };
      }
      return snapLine({ ...base, b: to }, opts.axisSnapDeg ?? 5, true);
    }
    case "rect": {
      const c = { x: base.cx, y: base.cy };
      const f = rot(sub(from, c), -base.rot);
      const t = rot(sub(to, c), -base.rot);
      const sx = f.x >= 0 ? 1 : -1;
      const sy = f.y >= 0 ? 1 : -1;
      const fixed = { x: (-sx * base.w) / 2, y: (-sy * base.h) / 2 };
      let w = (sx * base.w) / 2 + (t.x - f.x) - fixed.x;
      let h = (sy * base.h) / 2 + (t.y - f.y) - fixed.y;
      if (constrain) {
        const m = Math.max(Math.abs(w), Math.abs(h));
        w = (w < 0 ? -1 : 1) * m;
        h = (h < 0 ? -1 : 1) * m;
      }
      if (Math.abs(w) < 1) w = w < 0 ? -1 : 1;
      if (Math.abs(h) < 1) h = h < 0 ? -1 : 1;
      const cc = add(c, rot({ x: fixed.x + w / 2, y: fixed.y + h / 2 }, base.rot));
      return { ...base, cx: cc.x, cy: cc.y, w: Math.abs(w), h: Math.abs(h) };
    }
    case "ellipse": {
      const c = { x: base.cx, y: base.cy };
      const f = rot(sub(from, c), -base.rot);
      const t = rot(sub(to, c), -base.rot);
      let rx = Math.max(1, base.rx + Math.abs(t.x) - Math.abs(f.x));
      let ry = Math.max(1, base.ry + Math.abs(t.y) - Math.abs(f.y));
      if (constrain) rx = ry = Math.max(rx, ry);
      return { ...base, rx, ry };
    }
    case "polygon": {
      const n = base.points.length;
      const c = { x: base.points.reduce((s, p) => s + p.x, 0) / n, y: base.points.reduce((s, p) => s + p.y, 0) / n };
      const d0 = dist(from, c);
      if (d0 < 1) return base;
      const k = Math.max(0.05, dist(to, c) / d0);
      return { ...base, points: base.points.map((p) => add(c, { x: (p.x - c.x) * k, y: (p.y - c.y) * k })) };
    }
  }
}

/* ---------- shape → stroke points ---------- */

/** Pressure of shape strokes: constant (and not 0.5, so the outline treats it as real pressure, not simulated). */
export const SHAPE_PRESSURE = 0.55;

/** Points along the shape, every `step` points or less, corners exact; closed shapes end where they start. */
export function shapePoints(s: Shape, step = 1.5): InkPoint[] {
  const out: InkPoint[] = [];
  const at = (p: Pt) => out.push({ x: p.x, y: p.y, p: SHAPE_PRESSURE });
  const seg = (a: Pt, b: Pt) => {
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    const lastOut = out[out.length - 1];
    if (!lastOut || lastOut.x !== a.x || lastOut.y !== a.y) at(a);
    for (let i = 1; i <= n; i++) at(lerp(a, b, i / n));
  };
  const path = (pts: Pt[], closed: boolean) => {
    for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1]);
    if (closed) seg(pts[pts.length - 1], pts[0]);
  };
  switch (s.kind) {
    case "line":
      seg(s.a, s.b);
      break;
    case "arrow": {
      const back = sub(s.a, s.b);
      const len = Math.hypot(back.x, back.y) || 1;
      const unit = { x: (back.x / len) * s.head, y: (back.y / len) * s.head };
      const b1 = add(s.b, rot(unit, s.spread));
      const b2 = add(s.b, rot(unit, -s.spread));
      path([s.a, s.b, b1, s.b, b2], false);
      break;
    }
    case "rect":
      path(rectCorners(s), true);
      break;
    case "ellipse": {
      const n = Math.max(32, Math.ceil(ellipsePerimeter(s.rx, s.ry) / step));
      const c = { x: s.cx, y: s.cy };
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        at(add(c, rot({ x: s.rx * Math.cos(a), y: s.ry * Math.sin(a) }, s.rot)));
      }
      break;
    }
    case "polygon":
      path(s.points, s.closed);
      break;
  }
  return out;
}
