// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildClip, instantiateClip, PASTE_OFFSET } from "./clipboard.ts";
import type { TextBoxItem } from "./items.ts";
import type { InkStroke } from "./model.ts";

const stroke: InkStroke = {
  id: "s1",
  tool: "pen",
  color: "#0f172a",
  size: 2,
  points: [
    { x: 20, y: 30, p: 0.5 },
    { x: 60, y: 70, p: 0.5 },
  ],
};

const textItem: TextBoxItem = {
  id: "t1",
  kind: "text",
  x: 30,
  y: 40,
  w: 100,
  h: 40,
  text: "สวัสดี",
  color: "#2563eb",
  fontSize: 16,
};

describe("clipboard: copy / paste / duplicate", () => {
  it("returns null for empty selections", () => {
    assert.equal(buildClip([], [], "n1", "p1"), null);
  });

  it("assigns fresh ids and offsets pastes on the same page", () => {
    const clip = buildClip([stroke], [textItem], "n1", "p1");
    assert.ok(clip);
    const out = instantiateClip(clip, "p1", 595, 842, 1);
    assert.equal(out.strokes.length, 1);
    assert.equal(out.items.length, 1);
    assert.notEqual(out.strokes[0].id, stroke.id);
    assert.notEqual(out.items[0].id, textItem.id);
    assert.equal(out.strokes[0].points[0].x, stroke.points[0].x + PASTE_OFFSET);
    assert.equal(out.items[0].y, textItem.y + PASTE_OFFSET);
  });

  it("clamps pasted content inside smaller target pages", () => {
    const far: TextBoxItem = { ...textItem, x: 500, y: 780, w: 80, h: 40 };
    const clip = buildClip([], [far], "n1", "p1");
    assert.ok(clip);
    const out = instantiateClip(clip, "p2", 300, 300, 1);
    assert.ok(out.bounds.maxX <= 300);
    assert.ok(out.bounds.maxY <= 300);
    assert.ok(out.bounds.minX >= 0);
    assert.ok(out.bounds.minY >= 0);
  });
});
