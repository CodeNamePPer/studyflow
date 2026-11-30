// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Pt } from "./hit.ts";
import { adjustShape, recognizeShape, resampleEven, shapePoints, SHAPE_PRESSURE, type Shape } from "./shape.ts";
import { hasPressure } from "./stroke.ts";

/* deterministic "hand": seeded noise plus a slow wobble */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

/** Points every ~1 pt along the polyline, with hand jitter. */
function hand(corners: Pt[], seed = 1, amp = 1.2): Pt[] {
  const r = rng(seed);
  const out: Pt[] = [];
  let t = 0;
  for (let i = 0; i < corners.length - 1; i++) {
    const a = corners[i];
    const b = corners[i + 1];
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      t++;
      const w = Math.sin(t / 23) * amp;
      out.push({ x: a.x + ((b.x - a.x) * k) / n + w + r() * amp, y: a.y + ((b.y - a.y) * k) / n - w + r() * amp });
    }
  }
  return out;
}

function arc(cx: number, cy: number, rx: number, ry: number, from: number, sweep: number, seed = 1, amp = 1.2, tilt = 0): Pt[] {
  const r = rng(seed);
  const n = Math.ceil((Math.abs(sweep) * (rx + ry)) / 2);
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + (sweep * i) / n;
    const w = Math.sin(i / 17) * amp;
    const x = (rx + w) * Math.cos(a) + r() * amp;
    const y = (ry + w) * Math.sin(a) + r() * amp;
    return { x: cx + x * Math.cos(tilt) - y * Math.sin(tilt), y: cy + x * Math.sin(tilt) + y * Math.cos(tilt) };
  });
}

const near = (a: number, b: number, tol: number, what = "") => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} not within ${tol} of ${b}`);
const deg = (r: number) => (r * 180) / Math.PI;
function as<K extends Shape["kind"]>(s: Shape | null, kind: K): Extract<Shape, { kind: K }> {
  assert.ok(s, `expected a ${kind}, got nothing`);
  assert.equal(s.kind, kind);
  return s as Extract<Shape, { kind: K }>;
}

describe("shape recognition: lines", () => {
  it("a wobbly near-horizontal line becomes exactly horizontal", () => {
    const s = as(recognizeShape(hand([{ x: 50, y: 100 }, { x: 350, y: 108 }])), "line");
    assert.equal(s.a.y, s.b.y);
    near(Math.abs(s.b.x - s.a.x), 300, 6, "length");
  });

  it("a slanted line keeps its angle", () => {
    const s = as(recognizeShape(hand([{ x: 0, y: 0 }, { x: 173, y: 100 }], 3)), "line");
    near(deg(Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x)), 30, 2, "angle");
  });

  it("the highlighter snaps a wider angle to horizontal", () => {
    const pts = hand([{ x: 0, y: 0 }, { x: 300, y: 40 }], 5); // ~7.6°
    assert.notEqual(as(recognizeShape(pts), "line").a.y, as(recognizeShape(pts), "line").b.y);
    const s = as(recognizeShape(pts, { axisSnapDeg: 10 }), "line");
    assert.equal(s.a.y, s.b.y);
  });

  it("near-vertical snaps to vertical", () => {
    const s = as(recognizeShape(hand([{ x: 100, y: 0 }, { x: 106, y: 200 }], 7)), "line");
    near(s.a.x, s.b.x, 1e-9);
  });
});

describe("shape recognition: closed shapes", () => {
  it("a wobbly rectangle", () => {
    const s = as(
      recognizeShape(hand([{ x: 100, y: 100 }, { x: 300, y: 102 }, { x: 299, y: 200 }, { x: 101, y: 199 }, { x: 102, y: 103 }], 11)),
      "rect",
    );
    near(s.w, 200, 6, "w");
    near(s.h, 100, 6, "h");
    assert.equal(s.rot, 0);
    near(s.cx, 200, 4, "cx");
    near(s.cy, 150, 4, "cy");
  });

  it("a rectangle started halfway along an edge, with a small gap", () => {
    const s = as(recognizeShape(hand([{ x: 200, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 220 }, { x: 100, y: 220 }, { x: 100, y: 100 }, { x: 180, y: 100 }], 12)), "rect");
    near(s.w, 200, 6, "w");
    near(s.h, 120, 6, "h");
  });

  it("a rotated rectangle keeps its rotation", () => {
    const c = { x: 200, y: 200 };
    const a = (30 * Math.PI) / 180;
    const corner = (x: number, y: number) => ({ x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a) });
    const pts = hand([corner(-100, -50), corner(100, -50), corner(100, 50), corner(-100, 50), corner(-100, -50)], 13);
    const s = as(recognizeShape(pts), "rect");
    const r = ((deg(s.rot) % 90) + 90) % 90;
    near(r, 30, 3, "rotation");
  });

  it("a square-ish rectangle becomes a square", () => {
    const s = as(recognizeShape(hand([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 96 }, { x: 0, y: 96 }, { x: 0, y: 0 }], 14)), "rect");
    assert.equal(s.w, s.h);
  });

  it("a wobbly circle becomes a circle", () => {
    const s = as(recognizeShape(arc(200, 200, 80, 80, 0.3, Math.PI * 2 + 0.2, 21, 2)), "ellipse");
    assert.equal(s.rx, s.ry);
    near(s.rx, 80, 5, "r");
    near(s.cx, 200, 4, "cx");
    near(s.cy, 200, 4, "cy");
  });

  it("a slightly squashed circle is still a circle; a 2:1 ellipse is an ellipse", () => {
    assert.equal(as(recognizeShape(arc(0, 0, 80, 74, 0, Math.PI * 2, 22)), "ellipse").rx, as(recognizeShape(arc(0, 0, 80, 74, 0, Math.PI * 2, 22)), "ellipse").ry);
    const e = as(recognizeShape(arc(300, 200, 120, 60, 1, Math.PI * 2 + 0.15, 23)), "ellipse");
    const [big, small] = [Math.max(e.rx, e.ry), Math.min(e.rx, e.ry)];
    near(big, 120, 7, "major");
    near(small, 60, 6, "minor");
    near(Math.abs(Math.sin(e.rot)) < 0.5 ? e.rx : e.ry, 120, 7, "horizontal major axis");
  });

  it("a tilted ellipse keeps its tilt", () => {
    const e = as(recognizeShape(arc(0, 0, 120, 50, 0, Math.PI * 2, 24, 1, Math.PI / 4)), "ellipse");
    const major = e.rx > e.ry ? e.rot : e.rot + Math.PI / 2;
    near(((deg(major) % 180) + 180) % 180, 45, 4, "tilt");
  });

  it("a triangle, with its base levelled", () => {
    const s = as(recognizeShape(hand([{ x: 100, y: 300 }, { x: 200, y: 120 }, { x: 304, y: 306 }, { x: 101, y: 301 }], 31)), "polygon");
    assert.equal(s.closed, true);
    assert.equal(s.points.length, 3);
    const ys = s.points.map((p) => p.y).sort((a, b) => b - a);
    near(ys[0], ys[1], 1e-6, "level base");
  });
});

describe("shape recognition: open shapes", () => {
  it("an arrow drawn tail → tip → barb → tip → barb", () => {
    const tip = { x: 300, y: 100 };
    const s = as(recognizeShape(hand([{ x: 50, y: 100 }, tip, { x: 265, y: 75 }, tip, { x: 265, y: 125 }], 41, 0.8)), "arrow");
    near(s.b.x, 300, 4, "tip x");
    near(s.b.y, 100, 4, "tip y");
    assert.equal(s.a.y, s.b.y, "shaft levelled");
    near(s.head, 43, 8, "head");
  });

  it("an arrow with a single barb", () => {
    const s = as(recognizeShape(hand([{ x: 0, y: 0 }, { x: 200, y: 200 }, { x: 160, y: 205 }], 42, 0.8)), "arrow");
    near(s.b.x, 200, 4, "tip");
  });

  it("an L-shaped polyline", () => {
    const s = as(recognizeShape(hand([{ x: 0, y: 0 }, { x: 0, y: 150 }, { x: 120, y: 150 }], 43)), "polygon");
    assert.equal(s.closed, false);
    assert.equal(s.points.length, 3);
  });
});

describe("shape recognition: leaves other strokes alone", () => {
  it("a random scribble", () => {
    const r = rng(51);
    let p = { x: 200, y: 200 };
    const pts: Pt[] = [p];
    let dir = 0;
    for (let i = 0; i < 400; i++) {
      dir += r() * 1.4;
      p = { x: p.x + Math.cos(dir) * 2, y: p.y + Math.sin(dir) * 2 };
      pts.push(p);
    }
    assert.equal(recognizeShape(pts), null);
  });

  it("a back-and-forth colouring-in scribble", () => {
    const corners: Pt[] = [];
    for (let i = 0; i < 12; i++) corners.push({ x: i % 2 ? 160 : 40, y: 100 + i * 6 });
    assert.equal(recognizeShape(hand(corners, 52)), null);
  });

  it("a spiral", () => {
    const pts = Array.from({ length: 400 }, (_, i) => {
      const a = i / 20;
      return { x: 200 + Math.cos(a) * (10 + i / 4), y: 200 + Math.sin(a) * (10 + i / 4) };
    });
    assert.equal(recognizeShape(pts), null);
  });

  it("a half-circle arc and an S curve", () => {
    assert.equal(recognizeShape(arc(100, 100, 80, 80, 0, Math.PI, 53)), null);
    const s = [...arc(100, 100, 50, 50, -Math.PI / 2, -Math.PI, 54), ...arc(100, 200, 50, 50, -Math.PI / 2, Math.PI, 55)];
    assert.equal(recognizeShape(s), null);
  });

  it("joined-up loops like cursive “eee”", () => {
    const pts = Array.from({ length: 300 }, (_, i) => {
      const t = i / 20;
      return { x: 50 + t * 12 + Math.cos(t * 2) * -14, y: 100 + Math.sin(t * 2) * 14 };
    });
    assert.equal(recognizeShape(pts), null);
  });

  it("something too small, or a dot", () => {
    assert.equal(recognizeShape(hand([{ x: 0, y: 0 }, { x: 3, y: 0 }], 56, 0.2)), null);
    assert.equal(recognizeShape([{ x: 5, y: 5 }]), null);
  });
});

describe("shape adjust while held", () => {
  it("a line's end follows the pen; constrained to 15° steps", () => {
    const base: Shape = { kind: "line", a: { x: 0, y: 0 }, b: { x: 100, y: 0 } };
    const moved = as(adjustShape(base, { x: 100, y: 0 }, { x: 150, y: 80 }), "line");
    assert.deepEqual(moved.a, { x: 0, y: 0 });
    assert.deepEqual(moved.b, { x: 150, y: 80 });
    const c = as(adjustShape(base, { x: 100, y: 0 }, { x: 100, y: 52 }, { constrain: true }), "line");
    near(deg(Math.atan2(c.b.y, c.b.x)), 30, 1e-6, "15° step");
  });

  it("a rectangle's corner follows the pen, opposite corner stays; constrained → square", () => {
    const base: Shape = { kind: "rect", cx: 150, cy: 150, w: 100, h: 100, rot: 0 };
    const r = as(adjustShape(base, { x: 200, y: 200 }, { x: 250, y: 220 }), "rect");
    near(r.cx - r.w / 2, 100, 1e-9, "left");
    near(r.cy - r.h / 2, 100, 1e-9, "top");
    near(r.w, 150, 1e-9, "w");
    near(r.h, 120, 1e-9, "h");
    const sq = as(adjustShape(base, { x: 200, y: 200 }, { x: 250, y: 220 }, { constrain: true }), "rect");
    assert.equal(sq.w, sq.h);
  });

  it("an ellipse grows towards the pen; constrained → circle", () => {
    const base: Shape = { kind: "ellipse", cx: 0, cy: 0, rx: 100, ry: 50, rot: 0 };
    const e = as(adjustShape(base, { x: 100, y: 0 }, { x: 130, y: 0 }), "ellipse");
    assert.equal(e.rx, 130);
    assert.equal(e.ry, 50);
    const c = as(adjustShape(base, { x: 100, y: 0 }, { x: 100, y: 0 }, { constrain: true }), "ellipse");
    assert.equal(c.rx, c.ry);
  });

  it("a polygon scales about its centre", () => {
    const base: Shape = { kind: "polygon", closed: true, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 10 }] };
    const p = as(adjustShape(base, { x: 10, y: 0 }, { x: 15, y: -10 / 3 }), "polygon");
    near(p.points[1].x - p.points[0].x, 20, 0.01, "doubled");
  });
});

describe("shape → stroke points", () => {
  it("rectangle: closed, exact corners, dense, constant pressure", () => {
    const pts = shapePoints({ kind: "rect", cx: 50, cy: 50, w: 100, h: 60, rot: 0 }, 2);
    assert.deepEqual([pts[0].x, pts[0].y], [pts[pts.length - 1].x, pts[pts.length - 1].y]);
    for (const c of [{ x: 0, y: 20 }, { x: 100, y: 20 }, { x: 100, y: 80 }, { x: 0, y: 80 }]) {
      assert.ok(pts.some((p) => Math.abs(p.x - c.x) < 1e-9 && Math.abs(p.y - c.y) < 1e-9), `corner ${c.x},${c.y}`);
    }
    for (let i = 1; i < pts.length; i++) assert.ok(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) <= 2 + 1e-9);
    assert.ok(pts.every((p) => p.p === SHAPE_PRESSURE));
    assert.equal(hasPressure(pts), true);
  });

  it("ellipse is closed; arrow ends on its second barb", () => {
    const e = shapePoints({ kind: "ellipse", cx: 0, cy: 0, rx: 40, ry: 20, rot: 0.3 });
    near(e[0].x, e[e.length - 1].x, 1e-9);
    near(e[0].y, e[e.length - 1].y, 1e-9);
    const a = shapePoints({ kind: "arrow", a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, head: 20, spread: Math.PI / 6 });
    const end = a[a.length - 1];
    near(Math.hypot(end.x - 100, end.y), 20, 1e-9, "barb length");
  });

  it("even resampling", () => {
    const r = resampleEven([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 21);
    assert.equal(r.length, 21);
    assert.deepEqual(r[10], { x: 10, y: 0 });
  });
});
