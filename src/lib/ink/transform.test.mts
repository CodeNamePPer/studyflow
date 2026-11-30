// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ImageItem, TextBoxItem } from "./items.ts";
import type { Bounds, InkStroke } from "./model.ts";
import {
  computeCornerScale,
  computeRotateAngle,
  hitSelectionHandle,
  rotateItem,
  rotateStroke,
  scaleItem,
  scaleStroke,
  selectionHandles,
} from "./transform.ts";

const stroke: InkStroke = {
  id: "s1",
  tool: "pen",
  color: "#0f172a",
  size: 4,
  points: [
    { x: 10, y: 20, p: 0.6 },
    { x: 50, y: 20, p: 0.8 },
  ],
};

const textBox: TextBoxItem = {
  id: "t1",
  kind: "text",
  x: 10,
  y: 20,
  w: 100,
  h: 40,
  text: "ทดสอบ",
  color: "#0f172a",
  fontSize: 16,
};

const imageBox: ImageItem = {
  id: "img1",
  kind: "image",
  imageId: "bin1",
  mime: "image/webp",
  aspect: 2,
  x: 20,
  y: 30,
  w: 100,
  h: 50,
};

describe("transform: selection handles", () => {
  const b: Bounds = { minX: 100, minY: 100, maxX: 200, maxY: 180 };

  it("places corners and rotate handle above top centre", () => {
    const h = selectionHandles(b, 1);
    assert.deepEqual(h.nw, { x: 100, y: 100 });
    assert.deepEqual(h.se, { x: 200, y: 180 });
    assert.equal(h.rotate.x, 150);
    assert.ok(h.rotate.y < 100);
  });

  it("hit-tests handles with zoom-adjusted radius", () => {
    const h = selectionHandles(b, 2);
    assert.equal(hitSelectionHandle(b, h.se, 2), "se");
    assert.equal(hitSelectionHandle(b, h.rotate, 2), "rotate");
    assert.equal(hitSelectionHandle(b, { x: 150, y: 140 }, 2), null);
  });
});

describe("transform: scaling", () => {
  const b: Bounds = { minX: 0, minY: 0, maxX: 100, maxY: 50 };

  it("computes uniform aspect-preserving scale by default", () => {
    const res = computeCornerScale(b, "se", { x: 200, y: 100 }, true);
    assert.deepEqual(res.pivot, { x: 0, y: 0 });
    assert.ok(Math.abs(res.sx - 2) < 1e-6);
    assert.ok(Math.abs(res.sy - 2) < 1e-6);
  });

  it("scales stroke points and stroke size proportionally", () => {
    const scaled = scaleStroke(stroke, { x: 10, y: 20 }, 2, 2);
    assert.equal(scaled.size, 8);
    assert.deepEqual(scaled.points[0], { x: 10, y: 20, p: 0.6 });
    assert.deepEqual(scaled.points[1], { x: 90, y: 20, p: 0.8 });
  });

  it("scales text boxes and images keeping image aspect ratio", () => {
    const t = scaleItem(textBox, { x: 10, y: 20 }, 1.5, 1.5);
    assert.equal(t.kind, "text");
    assert.ok(Math.abs(t.w - 150) < 1e-6);
    assert.ok(Math.abs(t.h - 60) < 1e-6);
    if (t.kind === "text") assert.ok(Math.abs(t.fontSize - 24) < 1e-6);

    const im = scaleItem(imageBox, { x: 20, y: 30 }, 2, 2);
    assert.equal(im.kind, "image");
    assert.ok(Math.abs(im.w - 200) < 1e-6);
    assert.ok(Math.abs(im.h - 100) < 1e-6);
    assert.ok(Math.abs(im.w / im.h - 2) < 1e-6);
  });
});

describe("transform: rotation", () => {
  it("rotates strokes around pivot preserving pressure and size", () => {
    const r = rotateStroke(stroke, { x: 10, y: 20 }, Math.PI / 2);
    assert.equal(r.size, stroke.size);
    assert.ok(Math.abs(r.points[0].x - 10) < 1e-6);
    assert.ok(Math.abs(r.points[0].y - 20) < 1e-6);
    assert.ok(Math.abs(r.points[1].x - 10) < 1e-6);
    assert.ok(Math.abs(r.points[1].y - 60) < 1e-6);
    assert.equal(r.points[1].p, 0.8);
  });

  it("rotates text boxes and images around selection centre and accumulates rotation", () => {
    const pivot = { x: 0, y: 0 };
    const t = rotateItem(textBox, pivot, Math.PI / 2);
    // old centre (60, 40) rotated +90° around (0,0) -> (-40, 60)
    assert.ok(Math.abs(t.x + t.w / 2 - -40) < 1e-6);
    assert.ok(Math.abs(t.y + t.h / 2 - 60) < 1e-6);
    assert.ok(Math.abs((t.rotation ?? 0) - Math.PI / 2) < 1e-6);

    const t2 = rotateItem(t, pivot, -Math.PI / 2);
    assert.equal(t2.rotation, undefined);
  });

  it("snaps rotate handle angle to 15° steps when requested", () => {
    const c = { x: 100, y: 100 };
    const startAngle = -Math.PI / 2; // straight up
    // ~13° clockwise from up -> snaps to 15° (PI / 12)
    const pt = { x: 100 + Math.sin((13 * Math.PI) / 180) * 50, y: 100 - Math.cos((13 * Math.PI) / 180) * 50 };
    const a = computeRotateAngle(c, startAngle, pt, true);
    assert.ok(Math.abs(a - Math.PI / 12) < 1e-6);
  });
});
