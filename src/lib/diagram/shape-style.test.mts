// Run with: node --test src/lib/diagram/shape-style.test.mts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fromTaskRow, toTaskRow } from "../data/mappers.ts";
import { normalizeDiagramMeta, normalizeNode } from "../data/normalize.ts";
import type { DiagramNodeMeta, DiagramShapeType, TaskNode } from "../types.ts";
import { getShapeSpec, resolveDiagramFill, resolveDiagramStroke } from "./palette.ts";
import {
  buildRoundedRectPath,
  computeAspectLockedSize,
  computePresetSize,
  createDefaultShapeDraft,
  defaultCornerRadius,
  draftToDiagramMeta,
  isPresetFillColor,
  isPresetStrokeColor,
  MAX_SHAPE_SIZE,
  normalizeHexColor,
  resolveBoxShadow,
  resolveCornerRadii,
  resolveHexContrastColors,
  resolveOpacity,
  resolveStrokeWidth,
  resolveSvgShadowFilter,
  SHADOW_OPTIONS,
  SHAPE_SIZE_PRESETS,
  STROKE_WIDTH_OPTIONS,
  supportsCornerRadius,
} from "./shape-style.ts";

describe("supportsCornerRadius and defaultCornerRadius", () => {
  it("supports rect, rounded, document, sticky, group, and text only", () => {
    const supportedShapes: DiagramShapeType[] = ["rect", "rounded", "document", "sticky"];
    const unsupportedShapes: DiagramShapeType[] = [
      "diamond",
      "stadium",
      "parallelogram",
      "cylinder",
      "circle",
      "hexagon",
      "cloud",
    ];

    for (const s of supportedShapes) {
      assert.equal(supportsCornerRadius("shape", s), true, `expected ${s} to support radius`);
    }
    for (const s of unsupportedShapes) {
      assert.equal(supportsCornerRadius("shape", s), false, `expected ${s} not to support radius`);
    }
    assert.equal(supportsCornerRadius("group"), true);
    assert.equal(supportsCornerRadius("text"), true);
    assert.equal(supportsCornerRadius("task"), false);
    assert.equal(supportsCornerRadius("main"), false);
  });

  it("returns expected default corner radii per kind/shapeType", () => {
    assert.equal(defaultCornerRadius("shape", "rect"), 3);
    assert.equal(defaultCornerRadius("shape", "rounded"), 12);
    assert.equal(defaultCornerRadius("shape", "document"), 4);
    assert.equal(defaultCornerRadius("shape", "sticky"), 3);
    assert.equal(defaultCornerRadius("group"), 10);
    assert.equal(defaultCornerRadius("text"), 6);
    assert.equal(defaultCornerRadius("shape", "diamond"), 0);
    assert.equal(defaultCornerRadius("task"), 0);
  });
});

describe("resolveCornerRadii", () => {
  it("uses cornerRadii > borderRadius > defaultCornerRadius precedence", () => {
    // Default fallback
    assert.deepEqual(resolveCornerRadii({ shapeType: "rounded" }, "shape", 200, 100), {
      tl: 12,
      tr: 12,
      br: 12,
      bl: 12,
    });
    // Explicit uniform borderRadius (including 0 sharp corners)
    assert.deepEqual(resolveCornerRadii({ shapeType: "rounded", borderRadius: 0 }, "shape", 200, 100), {
      tl: 0,
      tr: 0,
      br: 0,
      bl: 0,
    });
    assert.deepEqual(resolveCornerRadii({ shapeType: "rect", borderRadius: 20 }, "shape", 200, 100), {
      tl: 20,
      tr: 20,
      br: 20,
      bl: 20,
    });
    // Independent cornerRadii overrides uniform borderRadius
    assert.deepEqual(
      resolveCornerRadii(
        { shapeType: "rect", borderRadius: 10, cornerRadii: { tl: 24, tr: 4, br: 16, bl: 0 } },
        "shape",
        200,
        100,
      ),
      { tl: 24, tr: 4, br: 16, bl: 0 },
    );
    // Unsupported shape always resolves to 0
    assert.deepEqual(
      resolveCornerRadii({ shapeType: "diamond", borderRadius: 20 }, "shape", 200, 120),
      { tl: 0, tr: 0, br: 0, bl: 0 },
    );
  });

  it("clamps negatives and scales proportionally per CSS spec so adjacent corners never overlap", () => {
    // Negative corners clamp to 0
    assert.deepEqual(
      resolveCornerRadii(
        { shapeType: "rect", cornerRadii: { tl: -10, tr: 12, br: -5, bl: 8 } },
        "shape",
        100,
        60,
      ),
      { tl: 0, tr: 12, br: 0, bl: 8 },
    );

    // Adjacent pair exceeds height (tl + bl = 80 > h = 40 -> factor = 0.5)
    const scaled = resolveCornerRadii(
      { shapeType: "rect", cornerRadii: { tl: 60, tr: 20, br: 10, bl: 20 } },
      "shape",
      100,
      40,
    );
    assert.deepEqual(scaled, { tl: 30, tr: 10, br: 5, bl: 10 });
    assert.ok(scaled.tl + scaled.tr <= 100);
    assert.ok(scaled.bl + scaled.br <= 100);
    assert.ok(scaled.tl + scaled.bl <= 40);
    assert.ok(scaled.tr + scaled.br <= 40);

    // Extreme huge uniform radius on a thin box clamps to min(w, h) / 2
    const pill = resolveCornerRadii({ shapeType: "rect", borderRadius: 999 }, "shape", 120, 40);
    assert.deepEqual(pill, { tl: 20, tr: 20, br: 20, bl: 20 });
  });
});

describe("buildRoundedRectPath", () => {
  it("builds valid sharp, uniform, and 4-corner SVG paths without self-intersection", () => {
    const sharp = buildRoundedRectPath(1, 1, 100, 50, { tl: 0, tr: 0, br: 0, bl: 0 });
    assert.equal(sharp, "M 1 1 H 101 V 51 H 1 V 1 Z");
    assert.equal(sharp.includes("A "), false);

    const asym = buildRoundedRectPath(0, 0, 100, 60, { tl: 16, tr: 0, br: 12, bl: 4 });
    assert.ok(asym.startsWith("M 16 0 H 100 V 48 A 12 12 0 0 1 88 60 H 4 A 4 4 0 0 1 0 56 V 16 A 16 16 0 0 1 16 0 Z"));

    // Oversized radii passed directly are defensively clamped
    const clamped = buildRoundedRectPath(0, 0, 60, 40, { tl: 50, tr: 50, br: 50, bl: 50 });
    assert.ok(clamped.includes("A 20 20 0 0 1"));
    assert.ok(clamped.endsWith("Z"));
  });
});

describe("resolveStrokeWidth, resolveOpacity, and shadow resolvers", () => {
  it("resolves strokeWidth with 0 preserved and clamped to [0, 8]", () => {
    assert.equal(resolveStrokeWidth(undefined), 1.5);
    assert.equal(resolveStrokeWidth({}), 1.5);
    assert.equal(resolveStrokeWidth({ strokeWidth: 0 }), 0);
    assert.equal(resolveStrokeWidth({ strokeWidth: 1 }), 1);
    assert.equal(resolveStrokeWidth({ strokeWidth: 3 }), 3);
    assert.equal(resolveStrokeWidth({ strokeWidth: -5 }), 0);
    assert.equal(resolveStrokeWidth({ strokeWidth: 20 }), 8);
    assert.deepEqual(
      STROKE_WIDTH_OPTIONS.map((o) => o.value),
      [0, 1, 1.5, 3],
    );
  });

  it("resolves opacity clamped to [0.1, 1] and defaults to 1", () => {
    assert.equal(resolveOpacity(undefined), 1);
    assert.equal(resolveOpacity({ opacity: 0.65 }), 0.65);
    assert.equal(resolveOpacity({ opacity: 0 }), 0.1);
    assert.equal(resolveOpacity({ opacity: -2 }), 0.1);
    assert.equal(resolveOpacity({ opacity: 1.5 }), 1);
  });

  it("resolves SVG filter and CSS box-shadow presets cleanly", () => {
    assert.equal(resolveSvgShadowFilter(undefined), undefined);
    assert.equal(resolveSvgShadowFilter("none"), undefined);
    assert.ok(resolveSvgShadowFilter("soft")?.includes("drop-shadow("));
    assert.ok(resolveSvgShadowFilter("strong")?.includes("drop-shadow("));

    assert.equal(resolveBoxShadow(undefined), undefined);
    assert.equal(resolveBoxShadow("none"), undefined);
    assert.ok(resolveBoxShadow("soft")?.includes("rgb(0 0 0"));
    assert.ok(resolveBoxShadow("strong")?.includes("rgb(0 0 0"));
    assert.deepEqual(
      SHADOW_OPTIONS.map((o) => o.value),
      ["none", "soft", "strong"],
    );
  });
});

describe("size presets and aspect-locked resizing", () => {
  it("computes S / M / L / Square presets respecting min and max bounds", () => {
    assert.deepEqual(
      SHAPE_SIZE_PRESETS.map((p) => p.id),
      ["sm", "md", "lg", "square"],
    );
    const rectSpec = getShapeSpec("rect"); // default 168x76, min 96x44
    assert.deepEqual(computePresetSize(rectSpec, "sm", 168, 76), { width: 126, height: 57 });
    assert.deepEqual(computePresetSize(rectSpec, "md", 300, 200), { width: 168, height: 76 });
    assert.deepEqual(computePresetSize(rectSpec, "lg", 168, 76), { width: 252, height: 114 });

    const sq = computePresetSize(rectSpec, "square", 168, 76);
    assert.equal(sq.width, sq.height);
    assert.equal(sq.width, 122);
    assert.ok(sq.width >= rectSpec.minWidth && sq.height >= rectSpec.minHeight);

    // Square clamps up to max(minWidth, minHeight) if current is tiny
    const tinySq = computePresetSize(rectSpec, "square", 40, 40);
    assert.deepEqual(tinySq, { width: 96, height: 96 });

    // Clamps down to MAX_SHAPE_SIZE
    const hugeSq = computePresetSize(rectSpec, "square", 5000, 5000);
    assert.deepEqual(hugeSq, { width: MAX_SHAPE_SIZE, height: MAX_SHAPE_SIZE });
  });

  it("scales proportionally when aspect ratio is locked and honors min/max bounds", () => {
    // 2:1 box -> change width to 300 => height 150
    assert.deepEqual(computeAspectLockedSize("width", 300, 200, 100, 96, 44), {
      width: 300,
      height: 150,
    });
    // 2:1 box -> change height to 200 => width 400
    assert.deepEqual(computeAspectLockedSize("height", 200, 200, 100, 96, 44), {
      width: 400,
      height: 200,
    });
    // Clamping width below minW keeps height >= minH
    assert.deepEqual(computeAspectLockedSize("width", 40, 200, 100, 96, 60), {
      width: 120,
      height: 60,
    });
    // Clamping height above maxH caps both cleanly
    assert.deepEqual(computeAspectLockedSize("height", 2000, 200, 100, 96, 44, 1600, 1600), {
      width: 1600,
      height: 800,
    });
  });
});

describe("ShapeCreateDraft helpers", () => {
  it("creates sensible defaults and converts drafts into DiagramNodeMeta with optional rect override", () => {
    const rounded = getShapeSpec("rounded");
    const draft = createDefaultShapeDraft(rounded);
    assert.equal(draft.width, rounded.defaultWidth);
    assert.equal(draft.height, rounded.defaultHeight);
    assert.equal(draft.borderRadius, 12);
    assert.equal(draft.strokeWidth, 1.5);
    assert.equal(draft.opacity, 1);
    assert.equal(draft.shadow, "none");

    const customMeta = draftToDiagramMeta(
      rounded,
      {
        ...draft,
        fill: "#ff8800",
        stroke: "#112233",
        cornerRadii: { tl: 20, tr: 0, br: 20, bl: 0 },
        strokeWidth: 3,
        opacity: 0.85,
        shadow: "strong",
      },
      { width: 240, height: 120 },
    );
    assert.deepEqual(customMeta, {
      shapeType: "rounded",
      width: 240,
      height: 120,
      textAlign: "center",
      fontSize: "md",
      fill: "#ff8800",
      stroke: "#112233",
      cornerRadii: { tl: 20, tr: 0, br: 20, bl: 0 },
      strokeWidth: 3,
      opacity: 0.85,
      shadow: "strong",
    });

    // Diamond ignores corner radius even if present on draft
    const diamond = getShapeSpec("diamond");
    const diamondDraft = createDefaultShapeDraft(diamond);
    assert.equal(diamondDraft.borderRadius, undefined);
    const diamondMeta = draftToDiagramMeta(diamond, { ...diamondDraft, borderRadius: 24 });
    assert.equal(diamondMeta.borderRadius, undefined);
    assert.equal(diamondMeta.cornerRadii, undefined);

    // Group defaults to dashed strokeStyle and left textAlign
    const group = getShapeSpec("group");
    const groupMeta = draftToDiagramMeta(group, createDefaultShapeDraft(group));
    assert.equal(groupMeta.strokeStyle, "dashed");
    assert.equal(groupMeta.textAlign, "left");
    assert.equal(groupMeta.borderRadius, 10);
  });
});

describe("custom color helpers and palette hex fidelity", () => {
  it("classifies preset colors vs custom hex colors and normalizes hex values", () => {
    assert.equal(isPresetFillColor(""), true);
    assert.equal(isPresetFillColor("sky"), true);
    assert.equal(isPresetFillColor("SKY"), true);
    assert.equal(isPresetFillColor("#3b82f6"), false);

    assert.equal(isPresetStrokeColor(""), true);
    assert.equal(isPresetStrokeColor("focus"), true);
    assert.equal(isPresetStrokeColor("crimson"), true);
    assert.equal(isPresetStrokeColor("#e11d48"), false);

    assert.equal(normalizeHexColor("#AbC"), "#aabbcc");
    assert.equal(normalizeHexColor("  #3B82F6  "), "#3b82f6");
    assert.equal(normalizeHexColor("sky"), null);
    assert.equal(normalizeHexColor(""), null);
    assert.equal(normalizeHexColor("#12345"), null);
  });

  it("renders custom hex colors accurately while preserving curated palette token washes", () => {
    assert.equal(resolveDiagramFill("#3b82f6"), "#3b82f6");
    assert.equal(resolveDiagramStroke("#e11d48"), "#e11d48");
    // Curated palette tokens keep their theme-adaptive color-mix wash
    assert.ok(resolveDiagramFill("sky").includes("color-mix("));
    // Unsafe strings still fall back to paper/line
    assert.equal(resolveDiagramFill("url(javascript:alert(1))"), "var(--paper)");
    assert.equal(resolveDiagramStroke("expression(alert(1))"), "var(--line)");
  });

  it("computes WCAG contrast text colors for custom hex fills and returns null for palette tokens", () => {
    assert.equal(resolveHexContrastColors(undefined), null);
    assert.equal(resolveHexContrastColors(""), null);
    assert.equal(resolveHexContrastColors("sky"), null);
    assert.equal(resolveHexContrastColors("not-a-hex"), null);

    const darkInk = { text: "#1d1e22", muted: "#52555c" };
    const lightInk = { text: "#ffffff", muted: "rgba(255, 255, 255, 0.78)" };

    // Light fills -> dark ink
    assert.deepEqual(resolveHexContrastColors("#e0f2fe"), darkInk);
    assert.deepEqual(resolveHexContrastColors("#ffffff"), darkInk);
    assert.deepEqual(resolveHexContrastColors("#fef08a"), darkInk);
    assert.deepEqual(resolveHexContrastColors("#abc"), darkInk);

    // Dark/saturated fills -> light ink
    assert.deepEqual(resolveHexContrastColors("#1e3a8a"), lightInk);
    assert.deepEqual(resolveHexContrastColors("#000000"), lightInk);
    assert.deepEqual(resolveHexContrastColors("#3b82f6"), lightInk);
    assert.deepEqual(resolveHexContrastColors("#111"), lightInk);
  });
});

describe("normalizeDiagramMeta and mappers persistence for Phase 2 fields", () => {
  it("round-trips borderRadius, cornerRadii, strokeWidth, opacity, and shadow cleanly", () => {
    const meta: DiagramNodeMeta = {
      shapeType: "rect",
      width: 220,
      height: 110,
      borderRadius: 0,
      cornerRadii: { tl: 20, tr: 8, br: 20, bl: 8 },
      fill: "#fef08a",
      stroke: "#ca8a04",
      strokeStyle: "solid",
      strokeWidth: 0,
      opacity: 0.75,
      shadow: "soft",
      textAlign: "center",
      fontSize: "md",
    };

    const node: TaskNode = normalizeNode({
      id: "s-phase2",
      universeId: "u1",
      kind: "shape",
      title: "Styled Box",
      diagram: meta,
      createdAt: "2026-12-06T10:00:00.000Z",
      updatedAt: "2026-12-06T10:00:00.000Z",
    });
    assert.deepEqual(node.diagram, meta);

    // Round-trip through Supabase row mappers
    const row = toTaskRow(node);
    assert.deepEqual(fromTaskRow(row), node);
  });

  it("clamps and sanitizes invalid Phase 2 diagram meta fields", () => {
    const sanitized = normalizeDiagramMeta({
      borderRadius: 9999,
      cornerRadii: { tl: 12, tr: 500, br: 0, bl: 4 },
      strokeWidth: 25,
      opacity: 0.01,
      shadow: "soft",
    });
    assert.deepEqual(sanitized, {
      borderRadius: 400,
      cornerRadii: { tl: 12, tr: 400, br: 0, bl: 4 },
      strokeWidth: 8,
      opacity: 0.1,
      shadow: "soft",
    });

    const bad = normalizeDiagramMeta({
      borderRadius: -5,
      cornerRadii: { tl: "bad", tr: 4, br: 4, bl: 4 },
      strokeWidth: -2,
      opacity: NaN,
      shadow: "mega",
    });
    assert.equal(bad, null);
  });
});
