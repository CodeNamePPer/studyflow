// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exportFileName, outlineSvgPath, paperRulings, parseColor, pdfMapper, pdfRectPlacement } from "./export.ts";

describe("export: PDF page mapping", () => {
  const box = { x: 10, y: 20, width: 200, height: 100 };
  it("unrotated: top-left of the page is the top-left of the box", () => {
    const m = pdfMapper(box, 0);
    assert.deepEqual(m(0, 0), [10, 120]);
    assert.deepEqual(m(200, 100), [210, 20]);
  });
  it("rotated pages: the shown top-left corner lands on the right corner of the box", () => {
    // shown size is 100 × 200 for 90/270
    assert.deepEqual(pdfMapper(box, 90)(0, 0), [10, 20]);
    assert.deepEqual(pdfMapper(box, 90)(100, 200), [210, 120]);
    assert.deepEqual(pdfMapper(box, 180)(0, 0), [210, 20]);
    assert.deepEqual(pdfMapper(box, 270)(0, 0), [210, 120]);
    assert.deepEqual(pdfMapper(box, 270)(100, 200), [10, 20]);
    assert.deepEqual(pdfMapper(box, -90)(0, 0), pdfMapper(box, 270)(0, 0));
  });
  it("places unrotated and rotated rectangles into PDF user space", () => {
    const p0 = pdfRectPlacement(20, 10, 60, 30, 0, pdfMapper(box, 0));
    assert.deepEqual(p0, { x: 30, y: 80, rotateDeg: 0 });
    const pRot = pdfRectPlacement(20, 10, 60, 30, Math.PI / 2, pdfMapper(box, 0));
    assert.ok(Math.abs(pRot.rotateDeg - -90) < 1e-6);
    const pPage90 = pdfRectPlacement(10, 20, 40, 30, 0, pdfMapper(box, 90));
    assert.ok(Math.abs(pPage90.x - 60) < 1e-6);
    assert.ok(Math.abs(pPage90.y - 30) < 1e-6);
    assert.ok(Math.abs(pPage90.rotateDeg - 90) < 1e-6);
  });
});

describe("export: outline path", () => {
  it("smooths through midpoints and closes", () => {
    const d = outlineSvgPath([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    assert.equal(d, "M0 0Q10 0 10 5Q10 10 5 5Z");
  });
  it("maps and flips for pdf-lib", () => {
    const d = outlineSvgPath([[1.234, 2]], (x, y) => [x, 100 - y], true);
    assert.equal(d, "M1.23 -98Z");
  });
  it("empty outline → empty path", () => assert.equal(outlineSvgPath([]), ""));
});

describe("export: paper", () => {
  it("lined paper rules every 28 pt like the CSS, with the margin", () => {
    const r = paperRulings("lined", 595, 842);
    assert.equal(r.rules[0][1], 15.5);
    assert.equal(r.rules[1][1] - r.rules[0][1], 28);
    assert.ok(r.margin);
  });
  it("grid, dots and blank", () => {
    assert.equal(paperRulings("grid", 100, 40).rules.length, 6 + 3);
    assert.equal(paperRulings("dotted", 100, 50).dots.length, 4 * 2);
    assert.deepEqual(paperRulings("blank", 100, 100).rules, []);
  });
});

describe("export: colours and names", () => {
  it("parses hex and rgba", () => {
    assert.deepEqual(parseColor("#ff0000"), { r: 1, g: 0, b: 0, a: 1 });
    const c = parseColor("rgba(225, 112, 112, 0.42)");
    assert.equal(c.a, 0.42);
    assert.ok(Math.abs(c.r - 225 / 255) < 1e-9);
  });
  it("file names are safe and never empty", () => {
    assert.equal(exportFileName("Lecture 3: a/b?", "pdf"), "Lecture 3 a b.pdf");
    assert.equal(exportFileName("  ", "png"), "Notebook.png");
    assert.equal(exportFileName("..hidden..", "pdf"), "hidden.pdf");
    assert.equal(exportFileName("สมุดเคมี", "pdf"), "สมุดเคมี.pdf");
  });
});
