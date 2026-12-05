import { nanoid } from "nanoid";
import type {
  DiagramNodeMeta,
  DiagramShapeType,
  EdgeFlowAnimation,
  EdgeMarkerType,
  EdgePathType,
  HandleSide,
  NodeKind,
  StrokeStyle,
  TaskEdge,
  TaskNode,
} from "../types.ts";
import { getShapeSpec } from "./palette.ts";

export type DiagramTemplateId = "flowchart" | "system-flow" | "mindmap" | "swimlane";

export interface DiagramTemplateSpec {
  id: DiagramTemplateId;
  /** Plain sentence-case English key for i18n */
  title: string;
  /** Plain sentence-case English key for i18n */
  description: string;
  nodeCount: number;
}

export const DIAGRAM_TEMPLATES: DiagramTemplateSpec[] = [
  {
    id: "flowchart",
    title: "Decision flowchart",
    description: "Start, process, decision branch, and retry feedback loop",
    nodeCount: 5,
  },
  {
    id: "system-flow",
    title: "System and data flow",
    description: "Client, API gateway, services, database, and live packet flow",
    nodeCount: 6,
  },
  {
    id: "mindmap",
    title: "Mind map",
    description: "Central concept radiating into four curved topic branches",
    nodeCount: 5,
  },
  {
    id: "swimlane",
    title: "Swimlane workflow",
    description: "Frontend, Backend, and Data lanes with cross-lane requests",
    nodeCount: 8,
  },
];

interface NodeBuildOptions {
  id: string;
  universeId: string;
  kind: NodeKind;
  title: string;
  position: { x: number; y: number };
  diagram: DiagramNodeMeta;
  now: string;
}

function makeDiagramNode(opts: NodeBuildOptions): TaskNode {
  return {
    id: opts.id,
    universeId: opts.universeId,
    kind: opts.kind,
    taskType: "task",
    title: opts.title,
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
    position: { x: Math.round(opts.position.x), y: Math.round(opts.position.y) },
    collapsed: false,
    diagram: opts.diagram,
    gcalEventId: null,
    source: null,
    createdAt: opts.now,
    updatedAt: opts.now,
  };
}

interface EdgeBuildOptions {
  id: string;
  universeId: string;
  source: string;
  target: string;
  sourceHandle: HandleSide;
  targetHandle: HandleSide;
  label?: string;
  pathType?: EdgePathType;
  strokeStyle?: StrokeStyle;
  color?: string;
  markerStart?: EdgeMarkerType;
  markerEnd?: EdgeMarkerType;
  flowAnimation?: EdgeFlowAnimation | null;
  now: string;
}

function makeDiagramEdge(opts: EdgeBuildOptions): TaskEdge {
  const edge: TaskEdge = {
    id: opts.id,
    universeId: opts.universeId,
    source: opts.source,
    target: opts.target,
    kind: "diagram",
    sourceHandle: opts.sourceHandle,
    targetHandle: opts.targetHandle,
    pathType: opts.pathType ?? "smoothstep",
    markerEnd: opts.markerEnd ?? "arrowclosed",
    createdAt: opts.now,
  };
  if (opts.label) edge.label = opts.label;
  if (opts.strokeStyle) edge.strokeStyle = opts.strokeStyle;
  if (opts.color) edge.color = opts.color;
  if (opts.markerStart) edge.markerStart = opts.markerStart;
  if (opts.flowAnimation) edge.flowAnimation = opts.flowAnimation;
  return edge;
}

function shapeMeta(
  shapeType: DiagramShapeType,
  overrides: Partial<DiagramNodeMeta> = {},
): DiagramNodeMeta {
  const spec = getShapeSpec(shapeType);
  return {
    shapeType,
    width: spec.defaultWidth,
    height: spec.defaultHeight,
    textAlign: "center",
    fontSize: "md",
    ...overrides,
  };
}

export function buildDiagramTemplate(
  templateId: DiagramTemplateId,
  universeId: string,
  origin: { x: number; y: number },
  makeId: () => string = nanoid,
): { nodes: TaskNode[]; edges: TaskEdge[] } {
  const now = new Date().toISOString();
  const ox = Number.isFinite(origin.x) ? origin.x : 0;
  const oy = Number.isFinite(origin.y) ? origin.y : 0;

  switch (templateId) {
    case "flowchart": {
      const startId = makeId();
      const processId = makeId();
      const decisionId = makeId();
      const completeId = makeId();
      const retryId = makeId();

      const nodes: TaskNode[] = [
        makeDiagramNode({
          id: startId,
          universeId,
          kind: "shape",
          title: "Start",
          position: { x: ox - 80, y: oy },
          diagram: shapeMeta("stadium", { width: 160, height: 60, fill: "slate" }),
          now,
        }),
        makeDiagramNode({
          id: processId,
          universeId,
          kind: "shape",
          title: "Process request",
          position: { x: ox - 92, y: oy + 132 },
          diagram: shapeMeta("rounded", {
            width: 184,
            height: 76,
            fill: "sky",
            subtitle: "Validate and run",
          }),
          now,
        }),
        makeDiagramNode({
          id: decisionId,
          universeId,
          kind: "shape",
          title: "Approved?",
          position: { x: ox - 82, y: oy + 280 },
          diagram: shapeMeta("diamond", { width: 164, height: 120, fill: "amber" }),
          now,
        }),
        makeDiagramNode({
          id: completeId,
          universeId,
          kind: "shape",
          title: "Complete",
          position: { x: ox - 80, y: oy + 476 },
          diagram: shapeMeta("stadium", { width: 160, height: 60, fill: "emerald" }),
          now,
        }),
        makeDiagramNode({
          id: retryId,
          universeId,
          kind: "shape",
          title: "Retry step",
          position: { x: ox + 184, y: oy + 302 },
          diagram: shapeMeta("rect", {
            width: 172,
            height: 76,
            fill: "rose",
            subtitle: "Adjust parameters",
          }),
          now,
        }),
      ];

      const edges: TaskEdge[] = [
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: startId,
          target: processId,
          sourceHandle: "bottom",
          targetHandle: "top",
          pathType: "smoothstep",
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: processId,
          target: decisionId,
          sourceHandle: "bottom",
          targetHandle: "top",
          pathType: "smoothstep",
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: decisionId,
          target: completeId,
          sourceHandle: "bottom",
          targetHandle: "top",
          label: "Yes",
          pathType: "smoothstep",
          color: "emerald",
          flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: decisionId,
          target: retryId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "No",
          pathType: "smoothstep",
          color: "amber",
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: retryId,
          target: processId,
          sourceHandle: "top",
          targetHandle: "right",
          label: "Retry",
          pathType: "smoothstep",
          strokeStyle: "dashed",
          color: "crimson",
          flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
          now,
        }),
      ];

      return { nodes, edges };
    }

    case "system-flow": {
      const clientId = makeId();
      const gatewayId = makeId();
      const authId = makeId();
      const coreId = makeId();
      const dbId = makeId();
      const cloudId = makeId();

      const nodes: TaskNode[] = [
        makeDiagramNode({
          id: clientId,
          universeId,
          kind: "shape",
          title: "Client app",
          position: { x: ox, y: oy + 84 },
          diagram: shapeMeta("rounded", {
            width: 172,
            height: 80,
            fill: "sky",
            subtitle: "Web and mobile",
          }),
          now,
        }),
        makeDiagramNode({
          id: gatewayId,
          universeId,
          kind: "shape",
          title: "API gateway",
          position: { x: ox + 272, y: oy + 80 },
          diagram: shapeMeta("hexagon", {
            width: 184,
            height: 88,
            fill: "violet",
            subtitle: "Route and rate limit",
          }),
          now,
        }),
        makeDiagramNode({
          id: authId,
          universeId,
          kind: "shape",
          title: "Auth service",
          position: { x: ox + 560, y: oy },
          diagram: shapeMeta("rect", {
            width: 176,
            height: 76,
            fill: "",
            subtitle: "Session and tokens",
          }),
          now,
        }),
        makeDiagramNode({
          id: coreId,
          universeId,
          kind: "shape",
          title: "Core service",
          position: { x: ox + 560, y: oy + 172 },
          diagram: shapeMeta("rect", {
            width: 176,
            height: 76,
            fill: "",
            subtitle: "Business logic",
          }),
          now,
        }),
        makeDiagramNode({
          id: dbId,
          universeId,
          kind: "shape",
          title: "Database",
          position: { x: ox + 844, y: oy + 158 },
          diagram: shapeMeta("cylinder", {
            width: 156,
            height: 104,
            fill: "emerald",
            subtitle: "PostgreSQL",
          }),
          now,
        }),
        makeDiagramNode({
          id: cloudId,
          universeId,
          kind: "shape",
          title: "External cloud",
          position: { x: ox + 830, y: oy - 14 },
          diagram: shapeMeta("cloud", {
            width: 184,
            height: 104,
            fill: "slate",
            subtitle: "Partner API",
          }),
          now,
        }),
      ];

      const edges: TaskEdge[] = [
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: clientId,
          target: gatewayId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "HTTPS",
          pathType: "smoothstep",
          color: "focus",
          flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: gatewayId,
          target: authId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "JWT",
          pathType: "bezier",
          color: "violet",
          flowAnimation: { enabled: true, style: "pulse", direction: "forward", speed: "normal" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: gatewayId,
          target: coreId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "REST",
          pathType: "bezier",
          color: "focus",
          flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: coreId,
          target: dbId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "SQL",
          pathType: "smoothstep",
          color: "emerald",
          flowAnimation: { enabled: true, style: "dots", direction: "both", speed: "slow" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: authId,
          target: cloudId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "Webhook",
          pathType: "smoothstep",
          strokeStyle: "dashed",
          color: "ink",
          flowAnimation: { enabled: true, style: "pulse", direction: "forward", speed: "slow" },
          now,
        }),
      ];

      return { nodes, edges };
    }

    case "mindmap": {
      const centerId = makeId();
      const researchId = makeId();
      const questionsId = makeId();
      const ideasId = makeId();
      const actionsId = makeId();

      const nodes: TaskNode[] = [
        makeDiagramNode({
          id: centerId,
          universeId,
          kind: "shape",
          title: "Central concept",
          position: { x: ox - 92, y: oy - 34 },
          diagram: shapeMeta("stadium", { width: 184, height: 68, fill: "amber" }),
          now,
        }),
        makeDiagramNode({
          id: researchId,
          universeId,
          kind: "shape",
          title: "Research",
          position: { x: ox - 384, y: oy - 120 },
          diagram: shapeMeta("rounded", {
            width: 168,
            height: 72,
            fill: "sky",
            subtitle: "Sources and notes",
          }),
          now,
        }),
        makeDiagramNode({
          id: questionsId,
          universeId,
          kind: "shape",
          title: "Key questions",
          position: { x: ox - 384, y: oy + 48 },
          diagram: shapeMeta("rounded", {
            width: 168,
            height: 72,
            fill: "violet",
            subtitle: "Open problems",
          }),
          now,
        }),
        makeDiagramNode({
          id: ideasId,
          universeId,
          kind: "shape",
          title: "Core ideas",
          position: { x: ox + 216, y: oy - 120 },
          diagram: shapeMeta("rounded", {
            width: 168,
            height: 72,
            fill: "emerald",
            subtitle: "Main arguments",
          }),
          now,
        }),
        makeDiagramNode({
          id: actionsId,
          universeId,
          kind: "shape",
          title: "Next actions",
          position: { x: ox + 216, y: oy + 48 },
          diagram: shapeMeta("rounded", {
            width: 168,
            height: 72,
            fill: "rose",
            subtitle: "Deliverables",
          }),
          now,
        }),
      ];

      const edges: TaskEdge[] = [
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: centerId,
          target: researchId,
          sourceHandle: "left",
          targetHandle: "right",
          label: "Explore",
          pathType: "bezier",
          color: "focus",
          markerEnd: "arrow",
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: centerId,
          target: questionsId,
          sourceHandle: "left",
          targetHandle: "right",
          label: "Clarify",
          pathType: "bezier",
          color: "violet",
          markerEnd: "arrow",
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: centerId,
          target: ideasId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "Synthesize",
          pathType: "bezier",
          color: "emerald",
          markerEnd: "arrow",
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: centerId,
          target: actionsId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "Execute",
          pathType: "bezier",
          color: "crimson",
          markerEnd: "arrow",
          now,
        }),
      ];

      return { nodes, edges };
    }

    case "swimlane": {
      const laneFrontendId = makeId();
      const laneBackendId = makeId();
      const laneDataId = makeId();
      const uiSubmitId = makeId();
      const uiResultId = makeId();
      const apiHandlerId = makeId();
      const apiFormatId = makeId();
      const dbStoreId = makeId();

      const nodes: TaskNode[] = [
        makeDiagramNode({
          id: laneFrontendId,
          universeId,
          kind: "group",
          title: "Frontend",
          position: { x: ox, y: oy },
          diagram: { width: 248, height: 320, fill: "sky", strokeStyle: "dashed", textAlign: "left" },
          now,
        }),
        makeDiagramNode({
          id: laneBackendId,
          universeId,
          kind: "group",
          title: "Backend",
          position: { x: ox + 280, y: oy },
          diagram: { width: 248, height: 320, fill: "violet", strokeStyle: "dashed", textAlign: "left" },
          now,
        }),
        makeDiagramNode({
          id: laneDataId,
          universeId,
          kind: "group",
          title: "Data",
          position: { x: ox + 560, y: oy },
          diagram: { width: 248, height: 320, fill: "emerald", strokeStyle: "dashed", textAlign: "left" },
          now,
        }),
        makeDiagramNode({
          id: uiSubmitId,
          universeId,
          kind: "shape",
          title: "User action",
          position: { x: ox + 32, y: oy + 68 },
          diagram: shapeMeta("rounded", {
            width: 184,
            height: 72,
            fill: "sky",
            subtitle: "Submit form",
          }),
          now,
        }),
        makeDiagramNode({
          id: uiResultId,
          universeId,
          kind: "shape",
          title: "Show result",
          position: { x: ox + 32, y: oy + 212 },
          diagram: shapeMeta("stadium", { width: 184, height: 60, fill: "emerald" }),
          now,
        }),
        makeDiagramNode({
          id: apiHandlerId,
          universeId,
          kind: "shape",
          title: "API handler",
          position: { x: ox + 312, y: oy + 64 },
          diagram: shapeMeta("hexagon", {
            width: 184,
            height: 80,
            fill: "violet",
            subtitle: "Validate input",
          }),
          now,
        }),
        makeDiagramNode({
          id: apiFormatId,
          universeId,
          kind: "shape",
          title: "Format payload",
          position: { x: ox + 312, y: oy + 206 },
          diagram: shapeMeta("rect", {
            width: 184,
            height: 72,
            fill: "",
            subtitle: "JSON response",
          }),
          now,
        }),
        makeDiagramNode({
          id: dbStoreId,
          universeId,
          kind: "shape",
          title: "Primary store",
          position: { x: ox + 602, y: oy + 114 },
          diagram: shapeMeta("cylinder", {
            width: 164,
            height: 100,
            fill: "emerald",
            subtitle: "Read and write",
          }),
          now,
        }),
      ];

      const edges: TaskEdge[] = [
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: uiSubmitId,
          target: apiHandlerId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "Request",
          pathType: "smoothstep",
          color: "focus",
          flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: apiHandlerId,
          target: dbStoreId,
          sourceHandle: "right",
          targetHandle: "left",
          label: "Query",
          pathType: "smoothstep",
          color: "violet",
          flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: dbStoreId,
          target: apiFormatId,
          sourceHandle: "bottom",
          targetHandle: "right",
          label: "Rows",
          pathType: "smoothstep",
          color: "emerald",
          flowAnimation: { enabled: true, style: "pulse", direction: "forward", speed: "normal" },
          now,
        }),
        makeDiagramEdge({
          id: makeId(),
          universeId,
          source: apiFormatId,
          target: uiResultId,
          sourceHandle: "left",
          targetHandle: "right",
          label: "Response",
          pathType: "smoothstep",
          color: "emerald",
          flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
          now,
        }),
      ];

      return { nodes, edges };
    }
  }
}

function estimateNodeSize(node: TaskNode): { w: number; h: number } {
  const dw = node.diagram?.width;
  const dh = node.diagram?.height;
  if (typeof dw === "number" && Number.isFinite(dw) && dw > 0 && typeof dh === "number" && Number.isFinite(dh) && dh > 0) {
    return { w: dw, h: dh };
  }
  if (node.kind === "shape") {
    const spec = getShapeSpec(node.diagram?.shapeType);
    return { w: spec.defaultWidth, h: spec.defaultHeight };
  }
  if (node.kind === "text") {
    const spec = getShapeSpec("text");
    return { w: spec.defaultWidth, h: spec.defaultHeight };
  }
  return { w: 240, h: 96 };
}

/**
 * Cycle-safe layered auto-layout for diagram & task graphs.
 *
 * Skips `group` frames so container sections keep their user-defined bounds,
 * assigns layers via topological peeling with deterministic cycle-breaking,
 * orders nodes within each layer using a barycenter pass, and lays them out
 * with generous spacing for edge labels in either top-to-bottom ("TB") or
 * left-to-right ("LR") orientation.
 */
export function autoLayoutNodes(
  nodes: TaskNode[],
  edges: TaskEdge[],
  direction: "TB" | "LR",
): { id: string; position: { x: number; y: number } }[] {
  const layoutNodes = nodes.filter((n) => n.kind !== "group");
  if (layoutNodes.length === 0) return [];

  const indexOf = new Map<string, number>();
  const nodeMap = new Map<string, TaskNode>();
  layoutNodes.forEach((n, idx) => {
    indexOf.set(n.id, idx);
    nodeMap.set(n.id, n);
  });

  // Preserve the current graph anchor so auto-layout stays in view.
  let anchorX = Infinity;
  let anchorY = Infinity;
  for (const n of layoutNodes) {
    if (Number.isFinite(n.position.x)) anchorX = Math.min(anchorX, n.position.x);
    if (Number.isFinite(n.position.y)) anchorY = Math.min(anchorY, n.position.y);
  }
  if (!Number.isFinite(anchorX)) anchorX = 0;
  if (!Number.isFinite(anchorY)) anchorY = 0;

  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  const remIn = new Map<string, number>();
  for (const n of layoutNodes) {
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
    remIn.set(n.id, 0);
  }

  const seenPair = new Set<string>();
  for (const e of edges) {
    if (e.source === e.target) continue;
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) continue;
    const key = `${e.source}\0${e.target}`;
    if (seenPair.has(key)) continue;
    seenPair.add(key);
    outgoing.get(e.source)!.push(e.target);
    incoming.get(e.target)!.push(e.source);
    remIn.set(e.target, (remIn.get(e.target) ?? 0) + 1);
  }

  const compareTieBreak = (aId: string, bId: string): number => {
    const a = nodeMap.get(aId)!;
    const b = nodeMap.get(bId)!;
    if (a.kind === "main" && b.kind !== "main") return -1;
    if (b.kind === "main" && a.kind !== "main") return 1;
    const primaryA = direction === "TB" ? a.position.y : a.position.x;
    const primaryB = direction === "TB" ? b.position.y : b.position.x;
    if (Number.isFinite(primaryA) && Number.isFinite(primaryB) && primaryA !== primaryB) {
      return primaryA - primaryB;
    }
    return (indexOf.get(aId) ?? 0) - (indexOf.get(bId) ?? 0);
  };

  const placed = new Set<string>();
  const layerOf = new Map<string, number>();

  while (placed.size < layoutNodes.length) {
    // Prefer ready roots (remIn === 0).
    let batch = layoutNodes
      .filter((n) => !placed.has(n.id) && (remIn.get(n.id) ?? 0) === 0)
      .map((n) => n.id)
      .sort(compareTieBreak);

    if (batch.length === 0) {
      // Cycle detected: pick the best unplaced node to break the cycle cleanly.
      // Prefer nodes already reached from an earlier layer (smallest assigned layer first).
      const unplaced = layoutNodes.filter((n) => !placed.has(n.id)).map((n) => n.id);
      unplaced.sort((aId, bId) => {
        const aHasLayer = layerOf.has(aId);
        const bHasLayer = layerOf.has(bId);
        if (aHasLayer !== bHasLayer) return aHasLayer ? -1 : 1;
        if (aHasLayer && bHasLayer) {
          const diff = layerOf.get(aId)! - layerOf.get(bId)!;
          if (diff !== 0) return diff;
        }
        const inDiff = (remIn.get(aId) ?? 0) - (remIn.get(bId) ?? 0);
        if (inDiff !== 0) return inDiff;
        return compareTieBreak(aId, bId);
      });
      batch = [unplaced[0]];
    }

    const queue = [...batch];
    const inQueue = new Set<string>(queue);

    while (queue.length > 0) {
      const u = queue.shift()!;
      if (placed.has(u)) continue;
      placed.add(u);
      const uLayer = layerOf.get(u) ?? 0;
      layerOf.set(u, uLayer);

      for (const v of outgoing.get(u) ?? []) {
        if (placed.has(v)) continue;
        const nextLayer = uLayer + 1;
        layerOf.set(v, Math.max(layerOf.get(v) ?? 0, nextLayer));
        const nextIn = Math.max(0, (remIn.get(v) ?? 1) - 1);
        remIn.set(v, nextIn);
        if (nextIn === 0 && !inQueue.has(v)) {
          inQueue.add(v);
          queue.push(v);
        }
      }
    }
  }

  // Group nodes by assigned layer.
  const maxLayer = Math.max(0, ...layerOf.values());
  const layers: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (const n of layoutNodes) {
    layers[layerOf.get(n.id) ?? 0].push(n.id);
  }

  // Order each layer using predecessor barycenter (reduces edge crossings).
  const orderInLayer = new Map<string, number>();
  layers.forEach((layerIds, layerIdx) => {
    layerIds.sort((aId, bId) => {
      const bary = (id: string): number | null => {
        if (layerIdx === 0) return null;
        const preds = (incoming.get(id) ?? []).filter((p) => (layerOf.get(p) ?? 0) < layerIdx && orderInLayer.has(p));
        if (preds.length === 0) return null;
        const sum = preds.reduce((acc, p) => acc + (orderInLayer.get(p) ?? 0), 0);
        return sum / preds.length;
      };
      const ba = bary(aId);
      const bb = bary(bId);
      if (ba !== null && bb !== null && ba !== bb) return ba - bb;
      if (ba !== null && bb === null) return -1;
      if (ba === null && bb !== null) return 1;
      const na = nodeMap.get(aId)!;
      const nb = nodeMap.get(bId)!;
      const crossA = direction === "TB" ? na.position.x : na.position.y;
      const crossB = direction === "TB" ? nb.position.x : nb.position.y;
      if (Number.isFinite(crossA) && Number.isFinite(crossB) && crossA !== crossB) {
        return crossA - crossB;
      }
      return (indexOf.get(aId) ?? 0) - (indexOf.get(bId) ?? 0);
    });
    layerIds.forEach((id, idx) => orderInLayer.set(id, idx));
  });

  const sizes = new Map<string, { w: number; h: number }>();
  for (const n of layoutNodes) {
    sizes.set(n.id, estimateNodeSize(n));
  }

  const MAIN_GAP = 72;
  const CROSS_GAP = 64;
  const positions = new Map<string, { x: number; y: number }>();

  if (direction === "TB") {
    const rowWidths = layers.map((ids) => {
      if (ids.length === 0) return 0;
      return ids.reduce((acc, id) => acc + sizes.get(id)!.w, 0) + CROSS_GAP * (ids.length - 1);
    });
    const maxWidth = Math.max(0, ...rowWidths);
    let cursorY = anchorY;

    layers.forEach((ids, idx) => {
      if (ids.length === 0) return;
      const rowHeight = Math.max(...ids.map((id) => sizes.get(id)!.h));
      let cursorX = anchorX + (maxWidth - rowWidths[idx]) / 2;

      for (const id of ids) {
        const { w, h } = sizes.get(id)!;
        positions.set(id, {
          x: Math.round(cursorX),
          y: Math.round(cursorY + (rowHeight - h) / 2),
        });
        cursorX += w + CROSS_GAP;
      }
      cursorY += rowHeight + MAIN_GAP;
    });
  } else {
    const colHeights = layers.map((ids) => {
      if (ids.length === 0) return 0;
      return ids.reduce((acc, id) => acc + sizes.get(id)!.h, 0) + CROSS_GAP * (ids.length - 1);
    });
    const maxHeight = Math.max(0, ...colHeights);
    let cursorX = anchorX;

    layers.forEach((ids, idx) => {
      if (ids.length === 0) return;
      const colWidth = Math.max(...ids.map((id) => sizes.get(id)!.w));
      let cursorY = anchorY + (maxHeight - colHeights[idx]) / 2;

      for (const id of ids) {
        const { w, h } = sizes.get(id)!;
        positions.set(id, {
          x: Math.round(cursorX + (colWidth - w) / 2),
          y: Math.round(cursorY),
        });
        cursorY += h + CROSS_GAP;
      }
      cursorX += colWidth + MAIN_GAP;
    });
  }

  return layoutNodes.map((n) => ({
    id: n.id,
    position: positions.get(n.id)!,
  }));
}
