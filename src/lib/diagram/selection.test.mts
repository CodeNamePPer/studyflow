// Run with: node --test src/lib/diagram/selection.test.mts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RectCandidate } from "./geometry.ts";
import {
  buildPastePayload,
  computeAlignMoves,
  computeBoundingBox,
  computeDistributeMoves,
  computeGroupBounds,
  createSelectionClipboard,
  DEFAULT_GROUP_PADDING,
  findConnectedSelectionEdges,
  findEdgesInRect,
  type SelectionClipboard,
} from "./selection.ts";
import type { TaskEdge, TaskNode } from "../types.ts";

function makeTestNode(overrides: Partial<TaskNode> & { id: string }): TaskNode {
  return {
    universeId: "u-1",
    kind: "shape",
    taskType: "task",
    title: overrides.id,
    icon: "shapes",
    color: "",
    shape: null,
    status: "todo",
    priority: 0,
    estimateMin: null,
    checklist: [],
    date: null,
    startTime: null,
    endTime: null,
    content: null,
    links: [],
    position: { x: 0, y: 0 },
    collapsed: false,
    diagram: { shapeType: "rect", width: 160, height: 80 },
    gcalEventId: null,
    source: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeTestEdge(
  overrides: Partial<TaskEdge> & { id: string; source: string; target: string },
): TaskEdge {
  return {
    universeId: "u-1",
    kind: "diagram",
    sourceHandle: "right",
    targetHandle: "left",
    pathType: "smoothstep",
    markerEnd: "arrowclosed",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("computeBoundingBox", () => {
  it("returns null for empty input and computes exact bounds including negative coords", () => {
    assert.equal(computeBoundingBox([]), null);

    const items: RectCandidate[] = [
      { id: "a", kind: "shape", rect: { x: -40, y: 20, width: 100, height: 60 } },
      { id: "b", kind: "task", rect: { x: 120, y: -30, width: 200, height: 150 } },
    ];
    assert.deepEqual(computeBoundingBox(items), {
      x: -40,
      y: -30,
      width: 360,
      height: 150,
    });
  });
});

describe("createSelectionClipboard", () => {
  const main = makeTestNode({
    id: "main",
    kind: "main",
    diagram: null,
    position: { x: 0, y: 0 },
  });
  const a = makeTestNode({
    id: "a",
    kind: "shape",
    position: { x: 100, y: 100 },
    diagram: { shapeType: "rect", width: 160, height: 80 },
  });
  const b = makeTestNode({
    id: "b",
    kind: "task",
    diagram: null,
    position: { x: 340, y: 200 },
    gcalEventId: "gcal-123",
    source: { type: "gcal", id: "ext-1" },
  });
  const c = makeTestNode({
    id: "c",
    kind: "shape",
    position: { x: 600, y: 100 },
  });

  const edges: TaskEdge[] = [
    makeTestEdge({ id: "e-main-a", source: "main", target: "a", kind: "flow" }),
    makeTestEdge({
      id: "e-a-b",
      source: "a",
      target: "b",
      label: "Next",
      flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
    }),
    makeTestEdge({ id: "e-b-c", source: "b", target: "c" }),
  ];

  it("returns null for empty selection, unknown IDs, or main-only selection", () => {
    assert.equal(createSelectionClipboard(new Set(), [main, a], edges), null);
    assert.equal(createSelectionClipboard(new Set(["missing"]), [main, a], edges), null);
    assert.equal(createSelectionClipboard(new Set(["main"]), [main, a], edges), null);
  });

  it("excludes main nodes, keeps only internal edges, and computes bounds/center/topLeft", () => {
    const clip = createSelectionClipboard(new Set(["main", "a", "b"]), [main, a, b, c], edges);
    assert.ok(clip);
    assert.deepEqual(
      clip.nodes.map((n) => n.id),
      ["a", "b"],
    );
    assert.deepEqual(
      clip.edges.map((e) => e.id),
      ["e-a-b"],
    );
    // a: x=100..260, y=100..180; b (default task 224x88): x=340..564, y=200..288
    assert.deepEqual(clip.bounds, { x: 100, y: 100, width: 464, height: 188 });
    assert.deepEqual(clip.topLeft, { x: 100, y: 100 });
    assert.deepEqual(clip.center, { x: 332, y: 194 });
  });

  it("deep-clones nodes and edges so later mutations to originals do not corrupt clipboard", () => {
    const mutable = makeTestNode({
      id: "m1",
      position: { x: 10, y: 20 },
      diagram: { shapeType: "rect", width: 120, height: 60, fill: "sky" },
    });
    const clip = createSelectionClipboard(["m1"], [mutable], []);
    assert.ok(clip);
    mutable.position.x = 999;
    mutable.diagram!.fill = "rose";
    assert.equal(clip.nodes[0].position.x, 10);
    assert.equal(clip.nodes[0].diagram?.fill, "sky");
  });
});

describe("buildPastePayload", () => {
  const a = makeTestNode({
    id: "a",
    position: { x: 100, y: 100 },
    diagram: { shapeType: "rect", width: 100, height: 60 },
  });
  const b = makeTestNode({
    id: "b",
    kind: "task",
    diagram: null,
    position: { x: 300, y: 200 },
    gcalEventId: "gcal-99",
    source: { type: "notion", id: "n-1" },
  });
  const abEdge = makeTestEdge({
    id: "e1",
    source: "a",
    target: "b",
    label: "Handoff",
    color: "emerald",
    flowAnimation: { enabled: true, style: "pulse", direction: "both", speed: "fast" },
  });

  const clipboard = createSelectionClipboard(new Set(["a", "b"]), [a, b], [abEdge])!;

  it("remaps node and edge IDs uniquely, preserves internal edge metadata, and applies default +32 offset", () => {
    let seq = 0;
    const payload = buildPastePayload(clipboard, "u-target", {
      makeId: () => `id-${++seq}`,
      now: "2026-06-01T12:00:00.000Z",
    });

    assert.deepEqual(payload.newIds, ["id-1", "id-2"]);
    assert.deepEqual(payload.newEdgeIds, ["id-3"]);
    assert.equal(payload.nodes.length, 2);
    assert.equal(payload.edges.length, 1);

    const [na, nb] = payload.nodes;
    assert.equal(na.id, "id-1");
    assert.equal(na.universeId, "u-target");
    assert.deepEqual(na.position, { x: 132, y: 132 });
    assert.equal(na.createdAt, "2026-06-01T12:00:00.000Z");

    assert.equal(nb.id, "id-2");
    assert.deepEqual(nb.position, { x: 332, y: 232 });
    assert.equal(nb.gcalEventId, null);
    assert.equal(nb.source, null);

    const [edge] = payload.edges;
    assert.equal(edge.id, "id-3");
    assert.equal(edge.universeId, "u-target");
    assert.equal(edge.source, "id-1");
    assert.equal(edge.target, "id-2");
    assert.equal(edge.label, "Handoff");
    assert.equal(edge.color, "emerald");
    assert.deepEqual(edge.flowAnimation, {
      enabled: true,
      style: "pulse",
      direction: "both",
      speed: "fast",
    });
  });

  it("supports explicit offset and grid snapping", () => {
    const payload = buildPastePayload(clipboard, "u-1", {
      offset: { x: 65, y: -15 },
      snap: 16,
    });
    assert.deepEqual(payload.nodes[0].position, { x: 160, y: 80 });
    assert.deepEqual(payload.nodes[1].position, { x: 368, y: 192 });
    for (const n of payload.nodes) {
      assert.equal(n.position.x % 16, 0);
      assert.equal(n.position.y % 16, 0);
    }
  });

  it("places pasted group centered at anchor by default and supports top-left anchorMode", () => {
    // clipboard bounds: x=100..524 (w=424, cx=312), y=100..288 (h=188, cy=194)
    const centered = buildPastePayload(clipboard, "u-1", {
      anchor: { x: 500, y: 400 },
      offset: { x: 999, y: 999 }, // anchor must take precedence over offset
    });
    // dx = 500 - 312 = 188, dy = 400 - 194 = 206
    assert.deepEqual(centered.nodes[0].position, { x: 288, y: 306 });
    assert.deepEqual(centered.nodes[1].position, { x: 488, y: 406 });

    const topLeft = buildPastePayload(clipboard, "u-1", {
      anchor: { x: 500, y: 400 },
      anchorMode: "top-left",
    });
    // dx = 500 - 100 = 400, dy = 400 - 100 = 300
    assert.deepEqual(topLeft.nodes[0].position, { x: 500, y: 400 });
    assert.deepEqual(topLeft.nodes[1].position, { x: 700, y: 500 });
  });

  it("defensively strips main nodes and edges touching them even from hand-built clipboards", () => {
    const fakeMain = makeTestNode({ id: "m", kind: "main", diagram: null });
    const fakeClip: SelectionClipboard = {
      nodes: [fakeMain, a],
      edges: [makeTestEdge({ id: "em", source: "m", target: "a" })],
      bounds: { x: 0, y: 0, width: 256, height: 180 },
      topLeft: { x: 0, y: 0 },
      center: { x: 128, y: 90 },
    };
    const payload = buildPastePayload(fakeClip, "u-1");
    assert.equal(payload.nodes.length, 1);
    assert.equal(payload.nodes[0].kind, "shape");
    assert.equal(payload.edges.length, 0);
  });

  it("produces fresh unique IDs on repeated pastes without mutating clipboard", () => {
    const p1 = buildPastePayload(clipboard, "u-1");
    const p2 = buildPastePayload(clipboard, "u-1");
    const allIds = new Set([...p1.newIds, ...p2.newIds, "a", "b"]);
    assert.equal(allIds.size, 6);
    assert.equal(clipboard.nodes[0].id, "a");
  });
});

describe("computeAlignMoves", () => {
  const items: RectCandidate[] = [
    { id: "n1", kind: "shape", rect: { x: 20, y: 10, width: 100, height: 40 } },
    { id: "n2", kind: "shape", rect: { x: 120, y: 80, width: 200, height: 60 } },
    { id: "n3", kind: "shape", rect: { x: 60, y: 200, width: 80, height: 100 } },
  ];
  // Shared bounds: x=20..320 (w=300, cx=170), y=10..300 (h=290, cy=155)

  it("returns empty array for fewer than 2 items", () => {
    assert.deepEqual(computeAlignMoves([], "left"), []);
    assert.deepEqual(computeAlignMoves([items[0]], "left"), []);
  });

  it("aligns accurately across all 6 axes while preserving cross-axis coordinates", () => {
    // left -> x = 20 (n1 already at 20)
    assert.deepEqual(computeAlignMoves(items, "left"), [
      { id: "n2", position: { x: 20, y: 80 } },
      { id: "n3", position: { x: 20, y: 200 } },
    ]);

    // center -> cx = 170 => n1: 120, n2: 70, n3: 130
    assert.deepEqual(computeAlignMoves(items, "center"), [
      { id: "n1", position: { x: 120, y: 10 } },
      { id: "n2", position: { x: 70, y: 80 } },
      { id: "n3", position: { x: 130, y: 200 } },
    ]);

    // right -> maxX = 320 => n1: 220, n2 already at 120, n3: 240
    assert.deepEqual(computeAlignMoves(items, "right"), [
      { id: "n1", position: { x: 220, y: 10 } },
      { id: "n3", position: { x: 240, y: 200 } },
    ]);

    // top -> y = 10 (n1 already at 10)
    assert.deepEqual(computeAlignMoves(items, "top"), [
      { id: "n2", position: { x: 120, y: 10 } },
      { id: "n3", position: { x: 60, y: 10 } },
    ]);

    // middle -> cy = 155 => n1: 135, n2: 125, n3: 105
    assert.deepEqual(computeAlignMoves(items, "middle"), [
      { id: "n1", position: { x: 20, y: 135 } },
      { id: "n2", position: { x: 120, y: 125 } },
      { id: "n3", position: { x: 60, y: 105 } },
    ]);

    // bottom -> maxY = 300 => n1: 260, n2: 240, n3 already at 200
    assert.deepEqual(computeAlignMoves(items, "bottom"), [
      { id: "n1", position: { x: 20, y: 260 } },
      { id: "n2", position: { x: 120, y: 240 } },
    ]);
  });

  it("snaps aligned coordinates when snap > 0 and skips moves when already aligned", () => {
    const snapped = computeAlignMoves(items, "left", 16);
    // minX = 20 -> snap 16 => 16 (all 3 move to x=16)
    assert.deepEqual(snapped, [
      { id: "n1", position: { x: 16, y: 10 } },
      { id: "n2", position: { x: 16, y: 80 } },
      { id: "n3", position: { x: 16, y: 200 } },
    ]);

    const alreadyAligned: RectCandidate[] = [
      { id: "a", kind: "shape", rect: { x: 50, y: 0, width: 100, height: 40 } },
      { id: "b", kind: "shape", rect: { x: 50, y: 100, width: 140, height: 40 } },
    ];
    assert.deepEqual(computeAlignMoves(alreadyAligned, "left"), []);
  });
});

describe("computeDistributeMoves", () => {
  it("returns empty array for fewer than 3 items", () => {
    const two: RectCandidate[] = [
      { id: "a", kind: "shape", rect: { x: 0, y: 0, width: 100, height: 60 } },
      { id: "b", kind: "shape", rect: { x: 300, y: 0, width: 100, height: 60 } },
    ];
    assert.deepEqual(computeDistributeMoves([], "horizontal"), []);
    assert.deepEqual(computeDistributeMoves([two[0]], "horizontal"), []);
    assert.deepEqual(computeDistributeMoves(two, "horizontal"), []);
    assert.deepEqual(computeDistributeMoves(two, "vertical"), []);
  });

  it("distributes 4 items horizontally with equal gaps while keeping outermost two fixed", () => {
    // Passed intentionally unsorted!
    // Sorted order: a(x=0,w=60), b(x=80,w=40), c(x=130,w=100), d(x=500,w=80)
    // Available space between a.right(60) and d.left(500) = 440; interior widths = 140 => gap = 100
    // Expected: b -> 160, c -> 300; a and d untouched
    const items: RectCandidate[] = [
      { id: "d", kind: "shape", rect: { x: 500, y: 40, width: 80, height: 60 } },
      { id: "b", kind: "shape", rect: { x: 80, y: 20, width: 40, height: 60 } },
      { id: "a", kind: "shape", rect: { x: 0, y: 10, width: 60, height: 60 } },
      { id: "c", kind: "shape", rect: { x: 130, y: 30, width: 100, height: 60 } },
    ];
    const moves = computeDistributeMoves(items, "horizontal");
    assert.deepEqual(moves, [
      { id: "b", position: { x: 160, y: 20 } },
      { id: "c", position: { x: 300, y: 30 } },
    ]);
  });

  it("distributes 3 items vertically with equal gaps and supports grid snap", () => {
    // a: y=0,h=80 (bottom=80); b: y=100,h=60; c: y=340,h=80
    // available = 340 - 80 = 260; interior = 60; gap = 100 => b -> 180
    const items: RectCandidate[] = [
      { id: "a", kind: "shape", rect: { x: 10, y: 0, width: 120, height: 80 } },
      { id: "b", kind: "shape", rect: { x: 20, y: 100, width: 120, height: 60 } },
      { id: "c", kind: "shape", rect: { x: 30, y: 340, width: 120, height: 80 } },
    ];
    assert.deepEqual(computeDistributeMoves(items, "vertical"), [
      { id: "b", position: { x: 20, y: 180 } },
    ]);
    // With snap=16: round(180 / 16) * 16 = 176
    assert.deepEqual(computeDistributeMoves(items, "vertical", 16), [
      { id: "b", position: { x: 20, y: 176 } },
    ]);
  });

  it("returns empty array when already evenly spaced and handles overlapping items cleanly", () => {
    const even: RectCandidate[] = [
      { id: "a", kind: "shape", rect: { x: 0, y: 0, width: 100, height: 50 } },
      { id: "b", kind: "shape", rect: { x: 150, y: 0, width: 100, height: 50 } },
      { id: "c", kind: "shape", rect: { x: 300, y: 0, width: 100, height: 50 } },
    ];
    assert.deepEqual(computeDistributeMoves(even, "horizontal"), []);

    const overlapping: RectCandidate[] = [
      { id: "a", kind: "shape", rect: { x: 0, y: 0, width: 100, height: 50 } },
      { id: "b", kind: "shape", rect: { x: 10, y: 0, width: 100, height: 50 } },
      { id: "c", kind: "shape", rect: { x: 40, y: 0, width: 100, height: 50 } },
    ];
    // available = 40 - 100 = -60; interior = 100; gap = -80 => b -> 100 - 80 = 20
    assert.deepEqual(computeDistributeMoves(overlapping, "horizontal"), [
      { id: "b", position: { x: 20, y: 0 } },
    ]);
  });
});

describe("computeGroupBounds", () => {
  it("returns null for empty items and computes padded bounds with defaults and overrides", () => {
    assert.equal(computeGroupBounds([]), null);

    const items: RectCandidate[] = [
      { id: "a", kind: "shape", rect: { x: 100, y: 100, width: 160, height: 80 } },
      { id: "b", kind: "shape", rect: { x: 300, y: 220, width: 140, height: 60 } },
    ];
    // Raw bounds: x=100..440 (w=340), y=100..280 (h=180)
    assert.deepEqual(computeGroupBounds(items), {
      x: 100 - DEFAULT_GROUP_PADDING.left,
      y: 100 - DEFAULT_GROUP_PADDING.top,
      width: 340 + DEFAULT_GROUP_PADDING.left + DEFAULT_GROUP_PADDING.right,
      height: 180 + DEFAULT_GROUP_PADDING.top + DEFAULT_GROUP_PADDING.bottom,
    });

    assert.deepEqual(computeGroupBounds([items[0]], { top: 60, left: 16 }), {
      x: 84,
      y: 40,
      width: 160 + 16 + DEFAULT_GROUP_PADDING.right,
      height: 80 + 60 + DEFAULT_GROUP_PADDING.bottom,
    });
  });
});

describe("findConnectedSelectionEdges and findEdgesInRect", () => {
  const candidates: RectCandidate[] = [
    { id: "a", kind: "shape", rect: { x: 0, y: 0, width: 100, height: 60 } },
    { id: "b", kind: "shape", rect: { x: 300, y: 0, width: 100, height: 60 } },
    { id: "c", kind: "shape", rect: { x: 300, y: 200, width: 100, height: 60 } },
  ];
  const edges: TaskEdge[] = [
    makeTestEdge({ id: "e-ab", source: "a", target: "b", sourceHandle: "right", targetHandle: "left" }),
    makeTestEdge({ id: "e-bc", source: "b", target: "c", sourceHandle: "bottom", targetHandle: "top" }),
    makeTestEdge({ id: "e-ac", source: "a", target: "c", sourceHandle: null, targetHandle: null }),
  ];

  it("finds only internal edges whose both endpoints are selected", () => {
    assert.deepEqual(findConnectedSelectionEdges(new Set(), edges), []);
    assert.deepEqual(findConnectedSelectionEdges(new Set(["a"]), edges), []);
    assert.deepEqual(findConnectedSelectionEdges(new Set(["a", "b"]), edges), ["e-ab"]);
    assert.deepEqual(findConnectedSelectionEdges(["a", "b", "c"], edges), ["e-ab", "e-bc", "e-ac"]);
  });

  it("finds edges intersecting or contained in a marquee rect in partial and full modes", () => {
    assert.deepEqual(findEdgesInRect({ x: 0, y: 0, width: 500, height: 500 }, [], edges), []);

    // Rect right in the middle between a (right=100,y=30) and b (left=300,y=30):
    // e-ab crosses it horizontally even though neither endpoint is inside!
    const midBand = { x: 150, y: 10, width: 100, height: 50 };
    assert.deepEqual(findEdgesInRect(midBand, candidates, edges, "partial"), ["e-ab"]);
    assert.deepEqual(findEdgesInRect(midBand, candidates, edges, "full"), []);

    // Rect enclosing a.right (100,30) and b.left (300,30), plus crossing e-ac (50,30 -> 350,230)
    const topBox = { x: 90, y: 0, width: 220, height: 70 };
    assert.deepEqual(findEdgesInRect(topBox, candidates, edges, "full"), ["e-ab"]);
    assert.deepEqual(findEdgesInRect(topBox, candidates, edges, "partial"), ["e-ab", "e-ac"]);

    // Far away rect misses all edges
    assert.deepEqual(findEdgesInRect({ x: 800, y: 800, width: 100, height: 100 }, candidates, edges), []);

    // Inverted rect (negative width/height) is normalized cleanly
    assert.deepEqual(
      findEdgesInRect({ x: 250, y: 60, width: -100, height: -50 }, candidates, edges, "partial"),
      ["e-ab"],
    );
  });
});
