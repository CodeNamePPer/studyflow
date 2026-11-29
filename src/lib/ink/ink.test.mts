// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeStrokes, encodeStrokes, packPoints, unpackPoints } from "./encode.ts";
import { applyStrokeChange, History, pageChangeOps, strokeChange } from "./history.ts";
import { eraseFromStroke, lassoSelect, pointInPolygon, resample, strokesHit, translateStroke } from "./hit.ts";
import { strokeBounds, type InkStroke } from "./model.ts";
import { byOrder, needsRebalance, orderBetween, orderForMove, rebalance } from "./order.ts";
import { hasPressure, strokeOutline } from "./stroke.ts";

const line = (id: string, x0: number, y0: number, x1: number, y1: number, n = 11): InkStroke => ({
  id,
  tool: "pen",
  color: "#112233",
  size: 2,
  points: Array.from({ length: n }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / (n - 1), y: y0 + ((y1 - y0) * i) / (n - 1), p: 0.5 })),
});

describe("encode", () => {
  it("round-trips points to a tenth of a point and pressure to 1/255", () => {
    const pts = [
      { x: 10.04, y: 20.06, p: 0.1 },
      { x: 595.3, y: 841.9, p: 1 },
      { x: 0, y: 0, p: 0 },
      { x: 3000.5, y: 12.25, p: 0.5 },
    ];
    const back = unpackPoints(packPoints(pts));
    assert.equal(back.length, pts.length);
    back.forEach((b, i) => {
      assert.ok(Math.abs(b.x - pts[i].x) <= 0.05 + 1e-9);
      assert.ok(Math.abs(b.y - pts[i].y) <= 0.05 + 1e-9);
      assert.ok(Math.abs(b.p - pts[i].p) <= 1 / 255 + 1e-9);
    });
  });

  it("round-trips strokes and stays small", () => {
    const strokes = [line("a", 0, 0, 100, 50, 200), { ...line("b", 5, 5, 6, 6), tool: "highlighter" as const, color: "#ffee00", size: 14 }];
    const data = encodeStrokes(strokes);
    const back = decodeStrokes(data);
    assert.deepEqual(
      back.map((s) => [s.id, s.tool, s.color, s.size, s.points.length]),
      [
        ["a", "pen", "#112233", 2, 200],
        ["b", "highlighter", "#ffee00", 14, 11],
      ],
    );
    assert.ok(data.length < JSON.stringify(strokes).length / 5);
  });

  it("empty and damaged data give no strokes instead of throwing", () => {
    assert.equal(encodeStrokes([]), "");
    assert.deepEqual(decodeStrokes(""), []);
    assert.deepEqual(decodeStrokes("not json"), []);
    assert.deepEqual(decodeStrokes('{"v":1,"s":[["x","p","#000000",2,"@@@"],[1,2]]}'), []);
  });

  it("falls back to safe colour and size", () => {
    const data = JSON.stringify({ v: 1, s: [["x", "p", "red;}", -3, packPoints([{ x: 1, y: 1, p: 0.5 }])]] });
    const [s] = decodeStrokes(data);
    assert.equal(s.color, "#1f2937");
    assert.equal(s.size, 2);
  });
});

describe("eraser", () => {
  it("stroke eraser finds strokes under the circle only", () => {
    const a = line("a", 0, 0, 100, 0);
    const b = line("b", 0, 50, 100, 50);
    assert.deepEqual(strokesHit([a, b], { x: 50, y: 3 }, 3), ["a"]);
    assert.deepEqual(strokesHit([a, b], { x: 50, y: 25 }, 3), []);
  });

  it("partial eraser splits a line in two", () => {
    const a = line("a", 0, 0, 100, 0, 3);
    const pieces = eraseFromStroke(a, { x: 50, y: 0 }, 5);
    assert.ok(pieces);
    assert.equal(pieces.length, 2);
    assert.ok(pieces.every((p) => p.id !== "a" && p.color === a.color));
    assert.ok(Math.max(...pieces[0].points.map((p) => p.x)) < 50);
    assert.ok(Math.min(...pieces[1].points.map((p) => p.x)) > 50);
  });

  it("partial eraser leaves an untouched stroke alone and can remove all of a tiny one", () => {
    const a = line("a", 0, 0, 100, 0);
    assert.equal(eraseFromStroke(a, { x: 50, y: 40 }, 5), null);
    assert.deepEqual(eraseFromStroke(line("t", 0, 0, 1, 0), { x: 0.5, y: 0 }, 5), []);
  });

  it("resample fills long gaps", () => {
    const pts = resample(line("a", 0, 0, 10, 0, 2).points, 1);
    assert.equal(pts.length, 11);
  });
});

describe("lasso", () => {
  const square = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];
  it("point in polygon", () => {
    assert.equal(pointInPolygon({ x: 50, y: 50 }, square), true);
    assert.equal(pointInPolygon({ x: 150, y: 50 }, square), false);
  });
  it("selects strokes mostly inside", () => {
    const inside = line("in", 10, 10, 90, 90);
    const half = line("half", 60, 50, 140, 50);
    const out = line("out", 120, 10, 190, 90);
    assert.deepEqual(lassoSelect([inside, half, out], square), ["in"]);
  });
  it("translate keeps ids and moves points", () => {
    const moved = translateStroke(line("a", 0, 0, 10, 0), 5, -2);
    assert.equal(moved.id, "a");
    assert.deepEqual(moved.points[0], { x: 5, y: -2, p: 0.5 });
  });
});

describe("history", () => {
  const a = line("a", 0, 0, 1, 1);
  const b = line("b", 0, 0, 2, 2);
  const c = line("c", 0, 0, 3, 3);

  it("undo puts erased strokes back at the same depth", () => {
    const before = [a, b, c];
    const ch = strokeChange("p", before, ["b"]);
    const after = applyStrokeChange(before, ch, "forward");
    assert.deepEqual(after.map((s) => s.id), ["a", "c"]);
    assert.deepEqual(applyStrokeChange(after, ch, "back").map((s) => s.id), ["a", "b", "c"]);
  });

  it("a move (same ids) goes on top and comes back", () => {
    const before = [a, b, c];
    const ch = strokeChange("p", before, ["a"], [translateStroke(a, 10, 0)]);
    const after = applyStrokeChange(before, ch, "forward");
    assert.deepEqual(after.map((s) => s.id), ["b", "c", "a"]);
    assert.equal(after[2].points[0].x, 10);
    const back = applyStrokeChange(after, ch, "back");
    assert.deepEqual(back.map((s) => s.id), ["a", "b", "c"]);
    assert.equal(back[0].points[0].x, 0);
  });

  it("page changes: delete, then undo puts the page back", () => {
    const page = { id: "p1", order: 1 };
    assert.deepEqual(pageChangeOps({ kind: "pages", removed: [page], added: [] }, "forward"), { put: [], del: ["p1"] });
    assert.deepEqual(pageChangeOps({ kind: "pages", removed: [page], added: [] }, "back"), { put: [page], del: [] });
    const moved = { id: "p1", order: 5 };
    assert.deepEqual(pageChangeOps({ kind: "pages", removed: [page], added: [moved] }, "forward"), { put: [moved], del: [] });
  });

  it("stack: undo, redo, new edit clears redo, limit", () => {
    const h = new History<number>(3);
    [1, 2, 3, 4].forEach((n) => h.push(n));
    assert.equal(h.undo(), 4);
    assert.equal(h.redo(), 4);
    assert.equal(h.undo(), 4);
    h.push(5);
    assert.equal(h.canRedo, false);
    assert.equal(h.undo(), 5);
    assert.equal(h.undo(), 3);
    assert.equal(h.undo(), 2);
    assert.equal(h.undo(), undefined);
  });
});

describe("page order", () => {
  it("between, start and end", () => {
    assert.equal(orderBetween(undefined, undefined), 1024);
    assert.equal(orderBetween(1024, undefined), 2048);
    assert.equal(orderBetween(undefined, 1024), 0);
    assert.equal(orderBetween(1024, 2048), 1536);
  });
  it("move to an index", () => {
    const pages = [1, 2, 3].map((n) => ({ id: `p${n}`, order: n * 1024 }));
    assert.equal(orderForMove(pages, "p3", 0), 0);
    assert.equal(orderForMove(pages, "p1", 2), 4096);
    assert.equal(orderForMove(pages, "p1", 1), 2560);
  });
  it("rebalance when keys get too close", () => {
    const pages = [
      { id: "a", order: 1 },
      { id: "b", order: 1 + 1e-9 },
      { id: "c", order: 2 },
    ].sort(byOrder);
    assert.equal(needsRebalance(pages), true);
    const changed = rebalance(pages);
    assert.deepEqual(
      changed.map((p) => [p.id, p.order]),
      [
        ["a", 1024],
        ["b", 2048],
        ["c", 3072],
      ],
    );
  });
});

describe("stroke outline", () => {
  it("gives a closed outline around the line", () => {
    const s = line("a", 0, 0, 100, 0, 30);
    const outline = strokeOutline(s.points, { tool: "pen", size: 4, pressure: false, done: true });
    assert.ok(outline.length > 4);
    const b = strokeBounds(s);
    for (const [x, y] of outline) {
      assert.ok(x >= b.minX - 4 && x <= b.maxX + 4);
      assert.ok(y >= b.minY - 4 && y <= b.maxY + 4);
    }
  });
  it("detects real pressure", () => {
    assert.equal(hasPressure(line("a", 0, 0, 1, 1).points), false);
    assert.equal(hasPressure([{ x: 0, y: 0, p: 0.8 }]), true);
  });
});
