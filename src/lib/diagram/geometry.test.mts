import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findNodeAtPoint,
  getHandlePoint,
  getNodeRect,
  normalizeDrawRect,
  pickBestHandlePair,
  pickBestHandleSide,
  type RectCandidate,
} from "./geometry.ts";

describe("diagram geometry helpers", () => {
  it("computes node rects with measured override and kind-aware fallbacks", () => {
    assert.deepEqual(
      getNodeRect({ kind: "task", position: { x: 10, y: 20 }, diagram: null }),
      { x: 10, y: 20, width: 224, height: 88 },
    );
    assert.deepEqual(
      getNodeRect(
        { kind: "shape", position: { x: 0, y: 0 }, diagram: { shapeType: "diamond", width: 200, height: 140 } },
        { width: 210, height: 150 },
      ),
      { x: 0, y: 0, width: 210, height: 150 },
    );
  });

  it("prefers foreground shapes over surrounding group frames in findNodeAtPoint", () => {
    const candidates: RectCandidate[] = [
      { id: "grp", kind: "group", rect: { x: 0, y: 0, width: 400, height: 300 } },
      { id: "box", kind: "shape", rect: { x: 80, y: 80, width: 160, height: 80 } },
    ];
    assert.equal(findNodeAtPoint(candidates, { x: 120, y: 120 })?.id, "box");
    assert.equal(findNodeAtPoint(candidates, { x: 20, y: 20 })?.id, "grp");
    assert.equal(findNodeAtPoint(candidates, { x: 120, y: 120 }, { excludeId: "box" })?.id, "grp");
    assert.equal(findNodeAtPoint(candidates, { x: 250, y: 120 }, { padding: 18 })?.id, "box");
  });

  it("picks the cleanest handle side normalized by box aspect ratio", () => {
    const rect = { x: 0, y: 0, width: 200, height: 80 };
    assert.equal(pickBestHandleSide(rect, { x: 300, y: 40 }), "right");
    assert.equal(pickBestHandleSide(rect, { x: -100, y: 40 }), "left");
    assert.equal(pickBestHandleSide(rect, { x: 100, y: 200 }), "bottom");
    assert.equal(pickBestHandleSide(rect, { x: 100, y: -120 }), "top");
  });

  it("picks optimal source and target handle pairs and honors drop near edge", () => {
    const leftBox = { x: 0, y: 0, width: 160, height: 80 };
    const rightBox = { x: 300, y: 0, width: 160, height: 80 };
    assert.deepEqual(pickBestHandlePair(leftBox, rightBox), {
      sourceHandle: "right",
      targetHandle: "left",
    });

    const bottomBox = { x: 0, y: 240, width: 160, height: 80 };
    assert.deepEqual(pickBestHandlePair(leftBox, bottomBox), {
      sourceHandle: "bottom",
      targetHandle: "top",
    });

    // Respects fixedSourceHandle + drop near right edge of target box
    assert.deepEqual(
      pickBestHandlePair(leftBox, bottomBox, {
        fixedSourceHandle: "right",
        dropPoint: { x: 155, y: 280 },
      }),
      { sourceHandle: "right", targetHandle: "right" },
    );
  });

  it("computes handle midpoints accurately", () => {
    const rect = { x: 100, y: 200, width: 160, height: 80 };
    assert.deepEqual(getHandlePoint(rect, "top"), { x: 180, y: 200 });
    assert.deepEqual(getHandlePoint(rect, "right"), { x: 260, y: 240 });
    assert.deepEqual(getHandlePoint(rect, "bottom"), { x: 180, y: 280 });
    assert.deepEqual(getHandlePoint(rect, "left"), { x: 100, y: 240 });
  });

  it("normalizes drag-to-draw rects across all quadrants with snap and square lock", () => {
    assert.deepEqual(normalizeDrawRect({ x: 100, y: 100 }, { x: 260, y: 180 }), {
      x: 100,
      y: 100,
      width: 160,
      height: 80,
    });
    // Dragging up-left
    assert.deepEqual(normalizeDrawRect({ x: 200, y: 200 }, { x: 40, y: 120 }), {
      x: 40,
      y: 120,
      width: 160,
      height: 80,
    });
    // Grid snap + square lock
    assert.deepEqual(
      normalizeDrawRect({ x: 15, y: 17 }, { x: 110, y: 60 }, { snap: 16, lockSquare: true }),
      { x: 16, y: 16, width: 96, height: 96 },
    );
  });
});
