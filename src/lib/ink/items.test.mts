// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyItemChange, itemChange } from "./history.ts";
import {
  closestTextSize,
  downscaleSize,
  estimateTextHeight,
  fitImageOnPage,
  itemBounds,
  itemCorners,
  lassoSelectItems,
  normalizeItems,
  pointInItem,
  TEXT_FONT_PT,
  translateItem,
  type TextBoxItem,
} from "./items.ts";

const box = (id: string, x: number, y: number, w = 100, h = 40, extra: Partial<TextBoxItem> = {}): TextBoxItem => ({
  id,
  kind: "text",
  x,
  y,
  w,
  h,
  text: "Hello สวัสดี",
  color: "#0f172a",
  fontSize: TEXT_FONT_PT.m,
  ...extra,
});

describe("items: normalize & presets", () => {
  it("sanitizes valid and invalid entries safely", () => {
    const out = normalizeItems([
      null,
      { kind: "unknown", id: "x" },
      { kind: "text", id: "", text: "no id" },
      { kind: "text", id: "t1", x: 10, y: 20, w: 120, h: 36, text: "ภาษาไทย", color: "#2563eb", fontSize: 16 },
      { kind: "text", id: "t2", x: "bad", w: 5, color: "red", fontSize: 500 },
    ]);
    assert.equal(out.length, 2);
    assert.equal(out[0].kind, "text");
    assert.equal(out[0].id, "t1");
    if (out[0].kind === "text") {
      assert.equal(out[0].text, "ภาษาไทย");
      assert.equal(out[0].color, "#2563eb");
    }
    assert.equal(out[1].kind, "text");
    assert.equal(out[1].id, "t2");
    assert.equal(out[1].x, 0);
    assert.equal(out[1].w, 48); // clamped to MIN_TEXT_WIDTH
    if (out[1].kind === "text") {
      assert.equal(out[1].color, "#0f172a"); // fallback hex
      assert.equal(out[1].fontSize, 200);
    }
  });

  it("normalizes image items and computes downscale & fit sizes", () => {
    const out = normalizeItems([
      { kind: "image", id: "i1", imageId: "bin1", mime: "image/jpeg", aspect: 2, x: 20, y: 30, w: 200, h: 100 },
      { kind: "image", id: "i2", imageId: "", w: 100, h: 100 }, // missing imageId dropped
    ]);
    assert.equal(out.length, 1);
    assert.equal(out[0].kind, "image");
    assert.equal(out[0].imageId, "bin1");

    assert.deepEqual(downscaleSize(4000, 2000, 2000), { width: 2000, height: 1000 });
    assert.deepEqual(downscaleSize(800, 600, 2000), { width: 800, height: 600 });

    const fit = fitImageOnPage(1600, 800, 595, 842);
    assert.ok(fit.w <= 595 * 0.65 + 1);
    assert.ok(Math.abs(fit.w / fit.h - 2) < 0.02);
  });

  it("maps font sizes to closest S/M/L preset", () => {
    assert.equal(closestTextSize(12), "s");
    assert.equal(closestTextSize(16), "m");
    assert.equal(closestTextSize(24), "l");
    assert.equal(closestTextSize(10), "s");
    assert.equal(closestTextSize(30), "l");
  });

  it("estimates taller height for multiline text", () => {
    const one = estimateTextHeight("Hi", 200, 16);
    const three = estimateTextHeight("Line 1\nLine 2\nLine 3", 200, 16);
    assert.ok(three > one * 2);
  });
});

describe("items: geometry, hit-testing, and lasso", () => {
  it("computes unrotated and rotated bounds and hit tests", () => {
    const a = box("a", 10, 20, 100, 40);
    assert.deepEqual(itemBounds(a), { minX: 10, minY: 20, maxX: 110, maxY: 60 });
    assert.equal(pointInItem(a, { x: 60, y: 40 }), true);
    assert.equal(pointInItem(a, { x: 120, y: 40 }), false);

    // 90° rotation swaps effective width & height around centre (60, 40)
    const r = box("r", 10, 20, 100, 40, { rotation: Math.PI / 2 });
    const b = itemBounds(r);
    assert.ok(Math.abs(b.minX - 40) < 1e-6);
    assert.ok(Math.abs(b.maxX - 80) < 1e-6);
    assert.ok(Math.abs(b.minY - -10) < 1e-6);
    assert.ok(Math.abs(b.maxY - 90) < 1e-6);
    assert.equal(itemCorners(r).length, 4);
    assert.equal(pointInItem(r, { x: 60, y: 80 }), true);
    assert.equal(pointInItem(r, { x: 100, y: 40 }), false);
  });

  it("translates items preserving id and properties", () => {
    const m = translateItem(box("a", 10, 20), 15, -5);
    assert.equal(m.id, "a");
    assert.equal(m.x, 25);
    assert.equal(m.y, 15);
  });

  it("lasso selects items whose centre or majority is inside the loop", () => {
    const loop = [
      { x: 0, y: 0 },
      { x: 120, y: 0 },
      { x: 120, y: 120 },
      { x: 0, y: 120 },
    ];
    const inside = box("in", 20, 20, 60, 30);
    const outside = box("out", 150, 20, 60, 30);
    assert.deepEqual(lassoSelectItems([inside, outside], loop), ["in"]);
  });
});

describe("items: history", () => {
  it("applies and undoes item changes preserving order", () => {
    const a = box("a", 0, 0);
    const b = box("b", 10, 10);
    const c = box("c", 20, 20);
    const ch = itemChange("p", [a, b, c], ["b"], [{ ...b, text: "edited" }]);
    const after = applyItemChange([a, b, c], ch, "forward");
    assert.deepEqual(after.map((i) => i.id), ["a", "c", "b"]);
    assert.equal(after[2].kind === "text" && after[2].text, "edited");
    const back = applyItemChange(after, ch, "back");
    assert.deepEqual(back.map((i) => i.id), ["a", "b", "c"]);
    assert.equal(back[1].kind === "text" && back[1].text, "Hello สวัสดี");
  });
});
