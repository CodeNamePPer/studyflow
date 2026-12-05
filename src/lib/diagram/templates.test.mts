// Run with: node --test src/lib/diagram/templates.test.mts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HandleSide, NodeKind, TaskEdge, TaskNode } from "../types.ts";
import {
  autoLayoutNodes,
  buildDiagramTemplate,
  DIAGRAM_TEMPLATES,
  type DiagramTemplateId,
} from "./templates.ts";

const VALID_KINDS = new Set<NodeKind>(["main", "task", "shape", "group", "text"]);
const VALID_HANDLES = new Set<HandleSide>(["top", "right", "bottom", "left"]);

function hasCycle(nodes: TaskNode[], edges: TaskEdge[]): boolean {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    adj.get(e.source)?.push(e.target);
  }
  const state = new Map<string, 0 | 1 | 2>();
  const dfs = (u: string): boolean => {
    state.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      const s = state.get(v) ?? 0;
      if (s === 1) return true;
      if (s === 0 && dfs(v)) return true;
    }
    state.set(u, 2);
    return false;
  };
  for (const n of nodes) {
    if ((state.get(n.id) ?? 0) === 0 && dfs(n.id)) return true;
  }
  return false;
}

describe("DIAGRAM_TEMPLATES and buildDiagramTemplate", () => {
  it("lists all four required starter templates with matching node counts", () => {
    const ids = DIAGRAM_TEMPLATES.map((t) => t.id);
    assert.deepEqual(ids, ["flowchart", "system-flow", "mindmap", "swimlane"]);
    for (const spec of DIAGRAM_TEMPLATES) {
      assert.ok(spec.title.length > 0);
      assert.ok(spec.description.length > 0);
      const built = buildDiagramTemplate(spec.id, "u-test", { x: 100, y: 200 });
      assert.equal(built.nodes.length, spec.nodeCount, `nodeCount mismatch for ${spec.id}`);
    }
  });

  it("generates valid nodes, unique IDs, and valid edge references for all 4 templates", () => {
    const templateIds: DiagramTemplateId[] = ["flowchart", "system-flow", "mindmap", "swimlane"];
    for (const id of templateIds) {
      const { nodes, edges } = buildDiagramTemplate(id, "u-42", { x: 240, y: 120 });

      const nodeIds = new Set(nodes.map((n) => n.id));
      const edgeIds = new Set(edges.map((e) => e.id));
      assert.equal(nodeIds.size, nodes.length, `${id}: duplicate node ids`);
      assert.equal(edgeIds.size, edges.length, `${id}: duplicate edge ids`);
      assert.ok(edges.length > 0, `${id}: expected at least one edge`);

      for (const n of nodes) {
        assert.equal(n.universeId, "u-42");
        assert.ok(VALID_KINDS.has(n.kind), `${id}: invalid kind ${n.kind}`);
        assert.ok(Number.isFinite(n.position.x), `${id}: non-finite x`);
        assert.ok(Number.isFinite(n.position.y), `${id}: non-finite y`);
      }

      for (const e of edges) {
        assert.equal(e.universeId, "u-42");
        assert.ok(nodeIds.has(e.source), `${id}: edge source ${e.source} missing`);
        assert.ok(nodeIds.has(e.target), `${id}: edge target ${e.target} missing`);
        assert.ok(e.sourceHandle && VALID_HANDLES.has(e.sourceHandle), `${id}: invalid sourceHandle`);
        assert.ok(e.targetHandle && VALID_HANDLES.has(e.targetHandle), `${id}: invalid targetHandle`);
      }
    }
  });

  it("builds flowchart with labeled branches, animated dots, and a valid feedback loop", () => {
    const { nodes, edges } = buildDiagramTemplate("flowchart", "u1", { x: 0, y: 0 });
    const labels = new Set(edges.map((e) => e.label).filter(Boolean));
    assert.ok(labels.has("Yes"));
    assert.ok(labels.has("No"));
    assert.ok(labels.has("Retry"));

    const retryEdge = edges.find((e) => e.label === "Retry");
    assert.ok(retryEdge);
    assert.equal(retryEdge.pathType, "smoothstep");
    assert.equal(retryEdge.flowAnimation?.enabled, true);
    assert.equal(retryEdge.flowAnimation?.style, "dots");

    assert.equal(hasCycle(nodes, edges), true, "flowchart must include a feedback loop");
  });

  it("builds system-flow with protocol labels and live dots/pulse flow animation", () => {
    const { nodes, edges } = buildDiagramTemplate("system-flow", "u1", { x: 0, y: 0 });
    const shapeTypes = new Set(nodes.map((n) => n.diagram?.shapeType));
    assert.ok(shapeTypes.has("rounded"));
    assert.ok(shapeTypes.has("hexagon"));
    assert.ok(shapeTypes.has("cylinder"));
    assert.ok(shapeTypes.has("cloud"));

    const labels = new Set(edges.map((e) => e.label));
    for (const protocol of ["HTTPS", "JWT", "SQL", "Webhook"]) {
      assert.ok(labels.has(protocol), `missing protocol label ${protocol}`);
    }

    const animStyles = new Set(edges.filter((e) => e.flowAnimation?.enabled).map((e) => e.flowAnimation?.style));
    assert.ok(animStyles.has("dots"));
    assert.ok(animStyles.has("pulse"));
  });

  it("builds mindmap radiating left and right from a central stadium concept with bezier curves", () => {
    const { nodes, edges } = buildDiagramTemplate("mindmap", "u1", { x: 400, y: 300 });
    const center = nodes.find((n) => n.diagram?.shapeType === "stadium");
    assert.ok(center);
    assert.equal(center.diagram?.fill, "amber");

    const handlesUsed = new Set(edges.filter((e) => e.source === center.id).map((e) => e.sourceHandle));
    assert.deepEqual([...handlesUsed].sort(), ["left", "right"]);
    assert.ok(edges.every((e) => e.pathType === "bezier" && Boolean(e.label)));
  });

  it("builds swimlane with 3 side-by-side frames, shapes inside bounds, and cross-lane animated flow", () => {
    const { nodes, edges } = buildDiagramTemplate("swimlane", "u1", { x: 50, y: 50 });
    const groups = nodes.filter((n) => n.kind === "group");
    const shapes = nodes.filter((n) => n.kind === "shape");
    assert.deepEqual(
      groups.map((g) => g.title),
      ["Frontend", "Backend", "Data"],
    );
    assert.ok(shapes.length >= 4);

    // Every shape must sit inside at least one lane group's bounds.
    for (const s of shapes) {
      const sw = s.diagram?.width ?? 160;
      const sh = s.diagram?.height ?? 72;
      const contained = groups.some((g) => {
        const gw = g.diagram?.width ?? 248;
        const gh = g.diagram?.height ?? 320;
        return (
          s.position.x >= g.position.x &&
          s.position.y >= g.position.y &&
          s.position.x + sw <= g.position.x + gw &&
          s.position.y + sh <= g.position.y + gh
        );
      });
      assert.equal(contained, true, `shape "${s.title}" should be inside a swimlane frame`);
    }

    const labels = new Set(edges.map((e) => e.label));
    for (const expected of ["Request", "Query", "Response"]) {
      assert.ok(labels.has(expected), `missing swimlane edge label ${expected}`);
    }
    assert.ok(edges.every((e) => e.pathType === "smoothstep" && e.flowAnimation?.enabled));
  });
});

describe("autoLayoutNodes", () => {
  it("lays out a DAG cleanly in both TB and LR directions with distinct finite positions", () => {
    const { nodes, edges } = buildDiagramTemplate("system-flow", "u1", { x: 100, y: 100 });
    // Collapse all nodes onto the exact same spot to simulate an overlapping mess.
    const overlapping = nodes.map((n) => ({ ...n, position: { x: 100, y: 100 } }));

    for (const dir of ["TB", "LR"] as const) {
      const laid = autoLayoutNodes(overlapping, edges, dir);
      assert.equal(laid.length, overlapping.length);

      const posKeys = new Set<string>();
      const posById = new Map<string, { x: number; y: number }>();
      for (const item of laid) {
        assert.ok(Number.isFinite(item.position.x) && !Number.isNaN(item.position.x));
        assert.ok(Number.isFinite(item.position.y) && !Number.isNaN(item.position.y));
        posKeys.add(`${item.position.x},${item.position.y}`);
        posById.set(item.id, item.position);
      }
      assert.equal(posKeys.size, laid.length, `${dir}: positions must all be distinct`);

      const [client, gateway, , core, db] = overlapping;
      if (dir === "TB") {
        assert.ok(posById.get(client.id)!.y < posById.get(gateway.id)!.y);
        assert.ok(posById.get(gateway.id)!.y < posById.get(core.id)!.y);
        assert.ok(posById.get(core.id)!.y < posById.get(db.id)!.y);
      } else {
        assert.ok(posById.get(client.id)!.x < posById.get(gateway.id)!.x);
        assert.ok(posById.get(gateway.id)!.x < posById.get(core.id)!.x);
        assert.ok(posById.get(core.id)!.x < posById.get(db.id)!.x);
      }
    }
  });

  it("handles feedback loops and pure cycles without infinite loops", () => {
    const flow = buildDiagramTemplate("flowchart", "u1", { x: 0, y: 0 });
    const laidFlow = autoLayoutNodes(flow.nodes, flow.edges, "TB");
    assert.equal(laidFlow.length, flow.nodes.length);
    assert.equal(new Set(laidFlow.map((p) => `${p.position.x},${p.position.y}`)).size, flow.nodes.length);

    // Pure 2-node cycle A -> B -> A with no roots
    const a = flow.nodes[0];
    const b = flow.nodes[1];
    const pureEdges: TaskEdge[] = [
      { id: "e1", universeId: "u1", source: a.id, target: b.id, kind: "diagram", createdAt: a.createdAt },
      { id: "e2", universeId: "u1", source: b.id, target: a.id, kind: "diagram", createdAt: a.createdAt },
    ];
    const laidCycle = autoLayoutNodes([a, b], pureEdges, "LR");
    assert.equal(laidCycle.length, 2);
    assert.notDeepEqual(laidCycle[0].position, laidCycle[1].position);
  });

  it("skips group frames while laying out non-group nodes", () => {
    const swim = buildDiagramTemplate("swimlane", "u1", { x: 0, y: 0 });
    const groupIds = new Set(swim.nodes.filter((n) => n.kind === "group").map((n) => n.id));
    const laid = autoLayoutNodes(swim.nodes, swim.edges, "LR");
    assert.equal(laid.length, swim.nodes.length - groupIds.size);
    for (const item of laid) {
      assert.equal(groupIds.has(item.id), false);
      assert.ok(Number.isFinite(item.position.x) && Number.isFinite(item.position.y));
    }
  });

  it("returns an empty array when given no layoutable nodes", () => {
    assert.deepEqual(autoLayoutNodes([], [], "TB"), []);
  });
});
