// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { onRulerBody, projectOntoLine, RULER_EDGE_ZONE, RULER_WIDTH, rulerDegrees, rulerEdgeAt, rulerLocal, snapRulerAngle, type Ruler } from "./ruler.ts";

const near = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const level: Ruler = { cx: 400, cy: 300, angle: 0 };

describe("ruler", () => {
  it("local frame: along and across", () => {
    const q = rulerLocal({ cx: 0, cy: 0, angle: Math.PI / 2 }, { x: 0, y: 10 });
    near(q.x, 10);
    near(q.y, 0);
  });

  it("body and edge zones", () => {
    assert.equal(onRulerBody(level, { x: 0, y: 300 + RULER_WIDTH / 2 - 1 }), true);
    assert.equal(onRulerBody(level, { x: 0, y: 300 + RULER_WIDTH / 2 + 1 }), false);
    assert.equal(rulerEdgeAt(level, { x: 0, y: 300 + RULER_WIDTH / 2 + RULER_EDGE_ZONE + 1 }), null);
  });

  it("locks to the nearer edge, normal pointing away from the ruler", () => {
    const below = rulerEdgeAt(level, { x: 123, y: 300 + RULER_WIDTH / 2 + 10 });
    assert.ok(below);
    near(below.point.y, 300 + RULER_WIDTH / 2);
    assert.deepEqual([Math.round(below.normal.x), Math.round(below.normal.y)], [0, 1]);
    const above = rulerEdgeAt(level, { x: 0, y: 290 });
    assert.ok(above);
    near(above.point.y, 300 - RULER_WIDTH / 2);
    near(above.normal.y, -1);
  });

  it("a stroke along a 45° ruler stays on its edge", () => {
    const r: Ruler = { cx: 0, cy: 0, angle: Math.PI / 4 };
    const e = rulerEdgeAt(r, { x: 0, y: 40 });
    assert.ok(e);
    for (const p of [{ x: 50, y: 90 }, { x: -20, y: 30 }]) {
      const q = projectOntoLine(p, e.point, e.dir);
      near(Math.abs(rulerLocal(r, q).y), RULER_WIDTH / 2, 1e-9);
    }
  });

  it("snaps to 0/45/90° and shows degrees like a protractor", () => {
    assert.equal(snapRulerAngle((44 * Math.PI) / 180), Math.PI / 4);
    near(snapRulerAngle((40 * Math.PI) / 180), (40 * Math.PI) / 180);
    assert.equal(snapRulerAngle((-1 * Math.PI) / 180), 0);
    assert.equal(rulerDegrees(0), 0);
    assert.equal(rulerDegrees(-Math.PI / 6), 30);
    assert.equal(rulerDegrees(Math.PI / 6), 150);
    assert.equal(rulerDegrees(Math.PI), 0);
  });
});
