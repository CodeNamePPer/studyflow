"use client";

import {
  ConnectionLineType,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type Connection,
  type OnConnectStartParams,
  type OnEdgesChange,
  type OnNodesChange,
  type OnSelectionChangeParams,
} from "@xyflow/react";
import "@xyflow/react/style.css";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  BoxSelect,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardPaste,
  Copy,
  CopyPlus,
  FileText,
  Frame,
  Pencil,
  Play,
  Plus,
  Square,
  Trash2,
  Unlink,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  findNodeAtPoint,
  getNodeRect,
  pickBestHandlePair,
  type Point,
  type Rect,
  type RectCandidate,
} from "@/lib/diagram/geometry";
import { getShapeSpec, type ShapeCatalogItem } from "@/lib/diagram/palette";
import {
  buildPastePayload,
  computeAlignMoves,
  computeDistributeMoves,
  computeGroupBounds,
  createSelectionClipboard,
  findConnectedSelectionEdges,
  findEdgesInRect,
  type AlignAxis,
  type DistributeAxis,
  type SelectionClipboard,
} from "@/lib/diagram/selection";
import {
  createDefaultShapeDraft,
  draftToDiagramMeta,
  type ShapeCreateDraft,
} from "@/lib/diagram/shape-style";
import {
  autoLayoutNodes,
  buildDiagramTemplate,
  type DiagramTemplateId,
} from "@/lib/diagram/templates";
import { useIsDesktop } from "@/lib/hooks";
import { useT } from "@/lib/i18n/useT";
import {
  childIds,
  computeHidden,
  isDiagramNode,
  progressOf,
  wouldCreateCycle,
} from "@/lib/task-logic";
import type { EdgePathType, HandleSide } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { CanvasActionsContext, type CanvasActions } from "./canvas-context";
import { ContextMenu, type MenuEntry } from "./ContextMenu";
import { CanvasInteractionOverlay } from "./diagram/CanvasInteractionOverlay";
import { CanvasToolbar, type CanvasMode } from "./diagram/CanvasToolbar";
import { EdgeInspector } from "./diagram/EdgeInspector";
import { ShapeCreateBar } from "./diagram/ShapeCreateBar";
import { SHAPE_DRAG_MIME, ShapeDock } from "./diagram/ShapeDock";
import { ShapeInspector } from "./diagram/ShapeInspector";
import { edgeTypes, type EdgeState, type InkFlowEdge } from "./InkEdge";
import { nodeTypes, TASK_W, type TaskFlowNode } from "./nodes";
import type { WorkspaceApi } from "./Workspace";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

const HANDLE_SIDES = new Set<HandleSide>(["top", "right", "bottom", "left"]);
const toHandleSide = (h?: string | null): HandleSide | undefined =>
  h && HANDLE_SIDES.has(h as HandleSide) ? (h as HandleSide) : undefined;

const SNAP_GRID: [number, number] = [16, 16];
const PAN_MIDDLE_BUTTON: number[] = [1];
const FIT_VIEW_OPTIONS = { padding: 0.3, maxZoom: 1 } as const;
const PRO_OPTIONS = { hideAttribution: true } as const;

function sameIdList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function miniMapNodeColor(n: TaskFlowNode): string {
  const d = n.data;
  if (n.type === "main") return "var(--accent)";
  if (n.type === "group") return "var(--sunken)";
  if (n.type === "shape" || n.type === "text") return "var(--paper)";
  return d.node.status === "done"
    ? "var(--done)"
    : d.blocked
      ? "var(--tone-dark)"
      : "var(--paper)";
}

type Menu =
  | { x: number; y: number; kind: "node"; id: string }
  | { x: number; y: number; kind: "edge"; id: string }
  | { x: number; y: number; kind: "selection" }
  | { x: number; y: number; kind: "pane"; flowPos: Point }
  | null;

export function TreeView({ api }: { api: WorkspaceApi }) {
  const t = useT();
  const {
    universe,
    nodes: uNodes,
    edges: uEdges,
    blocked,
    matches,
    selectedId,
    open,
    clearSelection,
    addTask,
    requestDelete,
  } = api;
  const rf = useReactFlow<TaskFlowNode, InkFlowEdge>();
  const isDesktop = useIsDesktop();
  const defaultShape = useSettings((s) => s.defaultShape);
  const canvasBg = useSettings((s) => s.canvasBg);
  const {
    createNode,
    updateNode,
    moveNodes,
    deleteNodes,
    duplicateNodes,
    createDiagramBatch,
    connect,
    updateEdge,
    reconnectEdge,
    deleteEdges,
  } = useUniverseStore.getState();

  const containerRef = useRef<HTMLDivElement>(null);
  const insertStaggerRef = useRef(0);
  const pasteStepRef = useRef(0);
  const connectOriginRef = useRef<{ nodeId: string; handleId: HandleSide | null } | null>(null);
  const connectHandledRef = useRef(false);
  const marqueeStartFlowRef = useRef<Point | null>(null);
  const lastSyncedSelectedIdRef = useRef<string | null>(selectedId);
  const pendingNodeSelectionRef = useRef<Set<string> | null>(null);
  const pendingEdgeSelectionRef = useRef<Set<string> | null>(null);

  const [menu, setMenu] = useState<Menu>(null);
  const [canvasMode, setCanvasMode] = useState<CanvasMode>("select");
  const [spacePanning, setSpacePanning] = useState(false);
  const [defaultPathType, setDefaultPathType] = useState<EdgePathType>("bezier");
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [flowPaused, setFlowPaused] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(() =>
    selectedId ? [selectedId] : [],
  );
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<string[]>([]);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [placingShape, setPlacingShape] = useState<ShapeCatalogItem | null>(null);
  const [shapeCreateDraft, setShapeCreateDraft] = useState<ShapeCreateDraft | null>(null);
  const [clipboard, setClipboard] = useState<SelectionClipboard | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);

  const effectiveMode: CanvasMode = spacePanning ? "pan" : canvasMode;
  const isPanningMode = effectiveMode === "pan";
  const isConnectOverlayActive = effectiveMode === "connect" && !placingShape;
  const isSelectDragMode = effectiveMode === "select" && !placingShape;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const check = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setCanvasReady(true);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const byId = useMemo(() => new Map(uNodes.map((n) => [n.id, n])), [uNodes]);
  const edgesById = useMemo(() => new Map(uEdges.map((e) => [e.id, e])), [uEdges]);
  const { hidden, hiddenCount } = useMemo(() => computeHidden(uNodes, uEdges), [uNodes, uEdges]);
  const progress = useMemo(() => progressOf(uNodes), [uNodes]);

  const visibleEdges = useMemo(
    () => uEdges.filter((e) => !hidden.has(e.source) && !hidden.has(e.target)),
    [uEdges, hidden],
  );

  // Single-edge inspector opens only when exactly 1 edge and 0 nodes are selected
  const activeEdgeId =
    selectedNodeIds.length === 0 && selectedEdgeIds.length === 1 ? selectedEdgeIds[0] : null;
  const selectedEdge = useMemo(
    () => (activeEdgeId ? edgesById.get(activeEdgeId) ?? null : null),
    [activeEdgeId, edgesById],
  );

  // Shape inspector opens only when exactly 1 diagram node is selected (never during multi-select)
  const selectedDiagramNode = useMemo(() => {
    if (selectedNodeIds.length !== 1 || !selectedId || selectedNodeIds[0] !== selectedId || selectedEdge) {
      return null;
    }
    const n = byId.get(selectedId);
    return n && isDiagramNode(n) ? n : null;
  }, [selectedNodeIds, selectedId, selectedEdge, byId]);

  const hasAnimatedEdges = useMemo(
    () => uEdges.some((e) => e.flowAnimation?.enabled === true),
    [uEdges],
  );

  const connectionLineType = useMemo(() => {
    switch (defaultPathType) {
      case "straight":
        return ConnectionLineType.Straight;
      case "smoothstep":
        return ConnectionLineType.SmoothStep;
      case "step":
        return ConnectionLineType.Step;
      case "bezier":
      default:
        return ConnectionLineType.Bezier;
    }
  }, [defaultPathType]);

  /* ---------- store -> React Flow ---------- */

  const desiredNodes = useMemo<TaskFlowNode[]>(
    () =>
      uNodes
        .filter((n) => !hidden.has(n.id))
        .map((n) => {
          const diagram = isDiagramNode(n);
          const spec = diagram
            ? getShapeSpec(n.kind === "shape" ? n.diagram?.shapeType : n.kind)
            : null;
          return {
            id: n.id,
            type: n.kind,
            position: n.position,
            deletable: false,
            ...(diagram && spec
              ? {
                  style: {
                    width: n.diagram?.width ?? spec.defaultWidth,
                    height: n.diagram?.height ?? spec.defaultHeight,
                  },
                }
              : {}),
            ...(n.kind === "group" ? { zIndex: -1 } : {}),
            data: {
              node: n,
              hiddenCount: hiddenCount.get(n.id) ?? 0,
              dimmed: !matches(n),
              blocked: blocked.has(n.id),
              shape: n.shape ?? defaultShape,
              ...(n.kind === "main" ? { progress } : {}),
            },
          };
        }),
    [uNodes, hidden, hiddenCount, matches, blocked, defaultShape, progress],
  );

  const desiredEdges = useMemo<InkFlowEdge[]>(
    () =>
      visibleEdges.map((e) => {
        const s = byId.get(e.source);
        const tgt = byId.get(e.target);
        const state: EdgeState =
          e.kind === "diagram"
            ? "diagram"
            : e.kind === "group"
              ? "group"
              : tgt && blocked.has(tgt.id)
                ? "blocked"
                : tgt?.status === "done"
                  ? "done"
                  : tgt?.status === "doing"
                    ? "doing"
                    : "open";
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? undefined,
          targetHandle: e.targetHandle ?? undefined,
          type: "ink",
          deletable: false,
          data: {
            edge: e,
            state,
            dimmed: !!(s && tgt) && (!matches(s) || !matches(tgt)),
            flowPaused,
            isEditing: e.id === editingEdgeId,
          },
        };
      }),
    [visibleEdges, byId, matches, blocked, flowPaused, editingEdgeId],
  );

  // React Flow keeps its own copy (measured size, drag/resize position, multi-selection);
  // merge store data into it while preserving selection and object references for unchanged items.
  const [nodes, setNodes] = useState<TaskFlowNode[]>(() =>
    desiredNodes.map((n) => (n.id === selectedId ? { ...n, selected: true } : n)),
  );
  const [edges, setEdges] = useState<InkFlowEdge[]>(desiredEdges);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);
  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  const hydratedRef = useRef(uNodes.length > 0);
  const knownIdsRef = useRef(new Set(uNodes.map((n) => n.id)));

  useEffect(() => {
    const wasHydrated = hydratedRef.current;
    const prevKnown = knownIdsRef.current;
    const newlyCreated = wasHydrated
      ? new Set(uNodes.filter((n) => !prevKnown.has(n.id)).map((n) => n.id))
      : new Set<string>();
    knownIdsRef.current = new Set(uNodes.map((n) => n.id));
    if (uNodes.length > 0) hydratedRef.current = true;

    const pendingNodes = pendingNodeSelectionRef.current;
    const applyPendingNodes =
      pendingNodes !== null &&
      (pendingNodes.size === 0 || desiredNodes.some((d) => pendingNodes.has(d.id)));

    setNodes((prev) => {
      const old = new Map(prev.map((p) => [p.id, p]));
      return desiredNodes.map((d) => {
        const p = old.get(d.id);
        if (!p) {
          const isSelected = applyPendingNodes
            ? pendingNodes.has(d.id)
            : d.id === selectedId;
          return {
            ...d,
            selected: isSelected,
            data: { ...d.data, fresh: newlyCreated.has(d.id) },
          };
        }
        const nextSelected = applyPendingNodes ? pendingNodes.has(d.id) : Boolean(p.selected);
        const sameData =
          p.data.node === d.data.node &&
          p.data.hiddenCount === d.data.hiddenCount &&
          p.data.dimmed === d.data.dimmed &&
          p.data.blocked === d.data.blocked &&
          p.data.shape === d.data.shape &&
          p.data.progress === d.data.progress;
        const sameStyle =
          p.style === d.style ||
          (p.style?.width === d.style?.width && p.style?.height === d.style?.height);
        const nextPos = p.dragging || p.resizing ? p.position : d.position;
        const samePos = p.position.x === nextPos.x && p.position.y === nextPos.y;
        if (
          sameData &&
          sameStyle &&
          samePos &&
          Boolean(p.selected) === nextSelected &&
          p.type === d.type &&
          p.zIndex === d.zIndex
        ) {
          return p;
        }
        return {
          ...p,
          ...d,
          selected: nextSelected,
          position: samePos ? p.position : nextPos,
          style: p.resizing || sameStyle ? p.style : d.style,
          data: sameData ? p.data : { ...d.data, fresh: p.data.fresh },
        };
      });
    });

    if (applyPendingNodes && pendingNodes) {
      const matchedNodes = desiredNodes
        .filter((d) => pendingNodes.has(d.id))
        .map((d) => d.id);
      setSelectedNodeIds((prev) => (sameIdList(prev, matchedNodes) ? prev : matchedNodes));
      pendingNodeSelectionRef.current = null;
    }
  }, [desiredNodes, uNodes, selectedId]);

  useEffect(() => {
    const pendingEdges = pendingEdgeSelectionRef.current;
    const applyPendingEdges =
      pendingEdges !== null &&
      (pendingEdges.size === 0 || desiredEdges.some((d) => pendingEdges.has(d.id)));

    setEdges((prev) => {
      const old = new Map(prev.map((p) => [p.id, p]));
      return desiredEdges.map((d) => {
        const p = old.get(d.id);
        if (!p) {
          return {
            ...d,
            selected: applyPendingEdges ? pendingEdges.has(d.id) : false,
          };
        }
        const nextSelected = applyPendingEdges ? pendingEdges.has(d.id) : Boolean(p.selected);
        const sameData =
          p.data?.edge === d.data?.edge &&
          p.data?.state === d.data?.state &&
          p.data?.dimmed === d.data?.dimmed &&
          p.data?.flowPaused === d.data?.flowPaused &&
          p.data?.isEditing === d.data?.isEditing;
        if (
          sameData &&
          Boolean(p.selected) === nextSelected &&
          p.source === d.source &&
          p.target === d.target &&
          p.sourceHandle === d.sourceHandle &&
          p.targetHandle === d.targetHandle
        ) {
          return p;
        }
        return {
          ...p,
          ...d,
          selected: nextSelected,
          data: sameData ? p.data : d.data,
        };
      });
    });

    if (applyPendingEdges && pendingEdges) {
      const matchedEdges = desiredEdges
        .filter((d) => pendingEdges.has(d.id))
        .map((d) => d.id);
      setSelectedEdgeIds((prev) => (sameIdList(prev, matchedEdges) ? prev : matchedEdges));
      pendingEdgeSelectionRef.current = null;
    }
  }, [desiredEdges]);

  // Sync EXTERNAL Workspace `selectedId` changes (e.g. TopBar search, TopBar +, NodePanel close)
  // without clobbering multi-selection initiated on the canvas.
  useEffect(() => {
    if (selectedId === lastSyncedSelectedIdRef.current) return;
    const prevSynced = lastSyncedSelectedIdRef.current;
    lastSyncedSelectedIdRef.current = selectedId;

    if (selectedId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing external Workspace selectedId into React Flow state
      setNodes((prev) =>
        prev.map((n) => {
          const want = n.id === selectedId;
          return Boolean(n.selected) === want ? n : { ...n, selected: want };
        }),
      );
      setEdges((prev) => prev.map((e) => (e.selected ? { ...e, selected: false } : e)));
      setSelectedNodeIds([selectedId]);
      setSelectedEdgeIds([]);
      setEditingEdgeId(null);
    } else if (prevSynced !== null) {
      setNodes((prev) =>
        prev.map((n) => (n.id === prevSynced && n.selected ? { ...n, selected: false } : n)),
      );
      setSelectedNodeIds((prev) => prev.filter((id) => id !== prevSynced));
    }
  }, [selectedId]);

  const onNodesChange: OnNodesChange<TaskFlowNode> = useCallback(
    (c) => setNodes((n) => c.applyTo(n)),
    [],
  );
  const onEdgesChange: OnEdgesChange<InkFlowEdge> = useCallback(
    (c) => setEdges((e) => c.applyTo(e)),
    [],
  );

  /* ---------- selection helpers ---------- */

  const applySelection = useCallback(
    (nodeIdSet: ReadonlySet<string>, edgeIdSet: ReadonlySet<string>) => {
      pendingNodeSelectionRef.current = null;
      pendingEdgeSelectionRef.current = null;
      setNodes((prev) =>
        prev.map((n) => {
          const want = nodeIdSet.has(n.id);
          return Boolean(n.selected) === want ? n : { ...n, selected: want };
        }),
      );
      setEdges((prev) =>
        prev.map((e) => {
          const want = edgeIdSet.has(e.id);
          return Boolean(e.selected) === want ? e : { ...e, selected: want };
        }),
      );
      const nextNodes = Array.from(nodeIdSet);
      const nextEdges = Array.from(edgeIdSet);
      setSelectedNodeIds(nextNodes);
      setSelectedEdgeIds(nextEdges);
      if (nextNodes.length === 1) {
        lastSyncedSelectedIdRef.current = nextNodes[0];
        open(nextNodes[0]);
      } else {
        lastSyncedSelectedIdRef.current = null;
        clearSelection();
      }
      if (nextNodes.length > 0 || nextEdges.length !== 1) {
        setEditingEdgeId(null);
      }
    },
    [open, clearSelection],
  );

  const selectSoon = useCallback(
    (nodeIds: readonly string[], edgeIds: readonly string[] = []) => {
      const nodeSet = new Set(nodeIds);
      const edgeSet = new Set(edgeIds);
      const existingNodes = new Set(nodesRef.current.map((n) => n.id));
      const existingEdges = new Set(edgesRef.current.map((e) => e.id));
      const nodesReady = nodeIds.every((id) => existingNodes.has(id));
      const edgesReady = edgeIds.every((id) => existingEdges.has(id));

      if (nodesReady && edgesReady) {
        applySelection(nodeSet, edgeSet);
        return;
      }

      if (nodesReady) {
        pendingNodeSelectionRef.current = null;
        setNodes((prev) =>
          prev.map((n) => {
            const want = nodeSet.has(n.id);
            return Boolean(n.selected) === want ? n : { ...n, selected: want };
          }),
        );
        setSelectedNodeIds(Array.from(nodeSet));
      } else {
        pendingNodeSelectionRef.current = nodeSet;
      }

      if (edgesReady) {
        pendingEdgeSelectionRef.current = null;
        setEdges((prev) =>
          prev.map((e) => {
            const want = edgeSet.has(e.id);
            return Boolean(e.selected) === want ? e : { ...e, selected: want };
          }),
        );
        setSelectedEdgeIds(Array.from(edgeSet));
      } else {
        pendingEdgeSelectionRef.current = edgeSet;
      }

      if (nodeIds.length === 1) {
        lastSyncedSelectedIdRef.current = nodeIds[0];
        open(nodeIds[0]);
      } else {
        lastSyncedSelectedIdRef.current = null;
        clearSelection();
      }
      if (nodeIds.length > 0 || edgeIds.length !== 1) {
        setEditingEdgeId(null);
      }
    },
    [applySelection, open, clearSelection],
  );

  const clearAllSelection = useCallback(() => {
    setMenu(null);
    setEditingEdgeId(null);
    applySelection(new Set(), new Set());
  }, [applySelection]);

  const handleSelectionChange = useCallback(
    ({ nodes: selNodes, edges: selEdges }: OnSelectionChangeParams<TaskFlowNode, InkFlowEdge>) => {
      const nextNodeIds = selNodes.map((n) => n.id);
      const nextEdgeIds = selEdges.map((e) => e.id);
      setSelectedNodeIds((prev) => (sameIdList(prev, nextNodeIds) ? prev : nextNodeIds));
      setSelectedEdgeIds((prev) => (sameIdList(prev, nextEdgeIds) ? prev : nextEdgeIds));

      if (nextNodeIds.length === 1) {
        const sole = nextNodeIds[0];
        if (lastSyncedSelectedIdRef.current !== sole) {
          lastSyncedSelectedIdRef.current = sole;
          open(sole);
        }
      } else if (lastSyncedSelectedIdRef.current !== null) {
        lastSyncedSelectedIdRef.current = null;
        clearSelection();
      }

      if (nextNodeIds.length > 0 || nextEdgeIds.length !== 1) {
        setEditingEdgeId((prev) => (prev && !nextEdgeIds.includes(prev) ? null : prev));
      }
    },
    [open, clearSelection],
  );

  const handleOpenNode = useCallback(
    (id: string) => {
      setMenu(null);
      setEditingEdgeId(null);
      applySelection(new Set([id]), new Set());
    },
    [applySelection],
  );

  const handleSelectEdge = useCallback(
    (id: string | null) => {
      setMenu(null);
      if (id) {
        applySelection(new Set(), new Set([id]));
      } else {
        setEditingEdgeId(null);
        applySelection(new Set(), new Set());
      }
    },
    [applySelection],
  );

  const snapCoord = useCallback(
    (v: number) => (snapToGrid ? Math.round(v / 16) * 16 : Math.round(v)),
    [snapToGrid],
  );

  const viewportCenter = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    return rf.screenToFlowPosition({ x: cx, y: cy });
  }, [rf]);

  /* ---------- geometry & canvas actions ---------- */

  const getNodeCandidates = useCallback((): RectCandidate[] => {
    return nodesRef.current.map((n) => ({
      id: n.id,
      kind: n.data.node.kind,
      rect: getNodeRect(
        {
          kind: n.data.node.kind,
          position: n.position,
          diagram: n.data.node.diagram,
        },
        n.measured,
      ),
    }));
  }, []);

  const addChild = useCallback(
    async (parentId: string) => {
      const parent = useUniverseStore.getState().nodes[parentId];
      if (parent?.collapsed) await updateNode(parent.id, { collapsed: false });
      setEditingEdgeId(null);
      const id = await addTask({ parentId });
      const n = useUniverseStore.getState().nodes[id];
      if (n)
        setTimeout(
          () =>
            rf.setCenter(n.position.x + TASK_W / 2, n.position.y + 60, {
              zoom: rf.getZoom(),
              duration: 550,
            }),
          60,
        );
    },
    [updateNode, addTask, rf],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target) return;
      connectHandledRef.current = true;
      void connect(universe.id, c.source, c.target, {
        sourceHandle: toHandleSide(c.sourceHandle),
        targetHandle: toHandleSide(c.targetHandle),
        pathType: defaultPathType,
      });
    },
    [connect, universe.id, defaultPathType],
  );

  const handleCanvasModeChange = useCallback((mode: CanvasMode) => {
    setCanvasMode(mode);
    setPlacingShape(null);
    setShapeCreateDraft(null);
    setMenu(null);
    if (mode === "connect") {
      setEditingEdgeId(null);
    }
  }, []);

  const handleSelectShape = useCallback(
    (item: ShapeCatalogItem) => {
      setCanvasMode("select");
      setMenu(null);
      setEditingEdgeId(null);
      if (placingShape?.id === item.id) {
        setPlacingShape(null);
        setShapeCreateDraft(null);
      } else {
        setPlacingShape(item);
        setShapeCreateDraft(createDefaultShapeDraft(item));
      }
    },
    [placingShape],
  );

  const handleFinishDrawShape = useCallback(
    async (item: ShapeCatalogItem, rect: Rect) => {
      const draft = shapeCreateDraft ?? createDefaultShapeDraft(item);
      setPlacingShape(null);
      setShapeCreateDraft(null);
      const diagram = draftToDiagramMeta(item, draft, {
        width: rect.width,
        height: rect.height,
      });
      const id = await createNode(universe.id, {
        position: { x: rect.x, y: rect.y },
        patch: {
          kind: item.kind,
          title: t(item.defaultTitle),
          diagram,
        },
      });
      selectSoon([id], []);
    },
    [shapeCreateDraft, createNode, universe.id, t, selectSoon],
  );

  const handlePlaceShapeAtCenter = useCallback(async () => {
    if (!placingShape) return;
    const item = placingShape;
    const draft = shapeCreateDraft ?? createDefaultShapeDraft(item);
    const center = viewportCenter();
    const step = insertStaggerRef.current % 5;
    insertStaggerRef.current += 1;
    const offset = step * 24;
    const diagram = draftToDiagramMeta(item, draft);
    const w = diagram.width ?? item.defaultWidth;
    const h = diagram.height ?? item.defaultHeight;
    setPlacingShape(null);
    setShapeCreateDraft(null);
    const id = await createNode(universe.id, {
      position: {
        x: snapCoord(center.x - w / 2 + offset),
        y: snapCoord(center.y - h / 2 + offset),
      },
      patch: {
        kind: item.kind,
        title: t(item.defaultTitle),
        diagram,
      },
    });
    selectSoon([id], []);
  }, [placingShape, shapeCreateDraft, viewportCenter, snapCoord, createNode, universe.id, t, selectSoon]);

  const handleFreeConnect = useCallback(
    (sourceId: string, targetId: string, sourceHandle: HandleSide, targetHandle: HandleSide) => {
      void connect(universe.id, sourceId, targetId, {
        sourceHandle,
        targetHandle,
        pathType: defaultPathType,
      });
    },
    [connect, universe.id, defaultPathType],
  );

  const handleCancelOverlayMode = useCallback(() => {
    setPlacingShape(null);
    setShapeCreateDraft(null);
    setCanvasMode("select");
  }, []);

  const handleInsertTask = useCallback(() => {
    const center = viewportCenter();
    const step = insertStaggerRef.current % 5;
    insertStaggerRef.current += 1;
    const offset = step * 24;
    setEditingEdgeId(null);
    void addTask({
      position: {
        x: snapCoord(center.x - TASK_W / 2 + offset),
        y: snapCoord(center.y - 40 + offset),
      },
    });
  }, [viewportCenter, snapCoord, addTask]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes(SHAPE_DRAG_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      const raw = e.dataTransfer.getData(SHAPE_DRAG_MIME);
      if (!raw) return;
      e.preventDefault();
      let item: ShapeCatalogItem;
      try {
        item = JSON.parse(raw) as ShapeCatalogItem;
      } catch {
        return;
      }
      if (!item || !item.kind || typeof item.defaultWidth !== "number") return;
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const position = {
        x: snapCoord(p.x - item.defaultWidth / 2),
        y: snapCoord(p.y - item.defaultHeight / 2),
      };
      const id = await createNode(universe.id, {
        position,
        patch: {
          kind: item.kind,
          title: t(item.defaultTitle),
          diagram: {
            ...(item.shapeType ? { shapeType: item.shapeType } : {}),
            width: item.defaultWidth,
            height: item.defaultHeight,
            ...(item.defaultFill ? { fill: item.defaultFill } : {}),
          },
        },
      });
      selectSoon([id], []);
    },
    [rf, snapCoord, createNode, universe.id, t, selectSoon],
  );

  const handleAutoLayout = useCallback(
    async (direction: "TB" | "LR") => {
      const moves = autoLayoutNodes(uNodes, uEdges, direction);
      if (!moves.length) return;
      await moveNodes(moves);
      setTimeout(() => rf.fitView({ padding: 0.2, duration: 400 }), 50);
      toast(t("Diagram arranged"));
    },
    [uNodes, uEdges, moveNodes, rf, t],
  );

  const handleInsertTemplate = useCallback(
    async (tplId: DiagramTemplateId) => {
      const center = viewportCenter();
      const batch = buildDiagramTemplate(tplId, universe.id, { x: 0, y: 0 });
      if (!batch.nodes.length) return;

      let bMinX = Infinity;
      let bMinY = Infinity;
      let bMaxX = -Infinity;
      let bMaxY = -Infinity;
      for (const n of batch.nodes) {
        const spec = getShapeSpec(n.kind === "shape" ? n.diagram?.shapeType : n.kind);
        const w = n.diagram?.width ?? spec.defaultWidth;
        const h = n.diagram?.height ?? spec.defaultHeight;
        bMinX = Math.min(bMinX, n.position.x);
        bMinY = Math.min(bMinY, n.position.y);
        bMaxX = Math.max(bMaxX, n.position.x + w);
        bMaxY = Math.max(bMaxY, n.position.y + h);
      }
      const bW = bMaxX - bMinX;
      const bH = bMaxY - bMinY;

      let dx = center.x - (bMinX + bW / 2);
      let dy = center.y - (bMinY + bH / 2);

      if (uNodes.length > 0) {
        let eMinX = Infinity;
        let eMinY = Infinity;
        let eMaxX = -Infinity;
        let eMaxY = -Infinity;
        for (const n of uNodes) {
          const diagram = isDiagramNode(n);
          const spec = diagram
            ? getShapeSpec(n.kind === "shape" ? n.diagram?.shapeType : n.kind)
            : null;
          const w = diagram && spec ? (n.diagram?.width ?? spec.defaultWidth) : TASK_W;
          const h = diagram && spec ? (n.diagram?.height ?? spec.defaultHeight) : 100;
          eMinX = Math.min(eMinX, n.position.x);
          eMinY = Math.min(eMinY, n.position.y);
          eMaxX = Math.max(eMaxX, n.position.x + w);
          eMaxY = Math.max(eMaxY, n.position.y + h);
        }
        const pad = 80;
        const overlaps =
          bMinX + dx < eMaxX + pad &&
          bMaxX + dx > eMinX - pad &&
          bMinY + dy < eMaxY + pad &&
          bMaxY + dy > eMinY - pad;
        if (overlaps) {
          dx = eMaxX + 120 - bMinX;
          dy = eMinY - bMinY;
        }
      }

      const shiftedNodes = batch.nodes.map((n) => ({
        ...n,
        position: {
          x: Math.round(n.position.x + dx),
          y: Math.round(n.position.y + dy),
        },
      }));

      await createDiagramBatch(universe.id, shiftedNodes, batch.edges);
      setTimeout(() => rf.fitView({ padding: 0.2, duration: 450 }), 80);
      toast(t("Template inserted"));
    },
    [viewportCenter, universe.id, uNodes, createDiagramBatch, rf, t],
  );

  /* ---------- multi-select & clipboard operations ---------- */

  const handleCopyNodes = useCallback(
    (nodeIds: readonly string[]) => {
      if (!nodeIds.length) return false;
      const snap = createSelectionClipboard(nodeIds, uNodes, uEdges);
      if (!snap) {
        if (nodeIds.some((id) => byId.get(id)?.kind === "main")) {
          toast(t("The Main node can’t be copied."));
        }
        return false;
      }
      setClipboard(snap);
      pasteStepRef.current = 0;
      toast(
        snap.nodes.length > 1
          ? t("Copied {n} items", { n: snap.nodes.length })
          : t("Copied"),
      );
      return true;
    },
    [uNodes, uEdges, byId, t],
  );

  const handlePasteClipboard = useCallback(
    async (anchor?: Point) => {
      if (!clipboard) return;
      const snap = snapToGrid ? 16 : 0;
      const payload = anchor
        ? buildPastePayload(clipboard, universe.id, { anchor, anchorMode: "center", snap })
        : (() => {
            pasteStepRef.current += 1;
            const delta = pasteStepRef.current * 32;
            return buildPastePayload(clipboard, universe.id, {
              offset: { x: delta, y: delta },
              snap,
            });
          })();
      if (!payload.nodes.length) return;

      pendingNodeSelectionRef.current = new Set(payload.newIds);
      pendingEdgeSelectionRef.current = new Set(payload.newEdgeIds);
      await createDiagramBatch(universe.id, payload.nodes, payload.edges);
      selectSoon(payload.newIds, payload.newEdgeIds);
      toast(
        payload.newIds.length > 1
          ? t("Pasted {n} items", { n: payload.newIds.length })
          : t("Pasted"),
      );
    },
    [clipboard, snapToGrid, universe.id, createDiagramBatch, selectSoon, t],
  );

  const handleDuplicateNodes = useCallback(
    async (nodeIds: readonly string[]) => {
      const targets = nodeIds.filter((id) => byId.get(id)?.kind !== "main");
      if (!targets.length) {
        if (nodeIds.some((id) => byId.get(id)?.kind === "main")) {
          toast(t("The Main node can’t be duplicated."));
        }
        return;
      }
      const newIds = await duplicateNodes(targets);
      if (!newIds.length) return;
      const allStoreEdges = Object.values(useUniverseStore.getState().edges).filter(
        (e) => e.universeId === universe.id,
      );
      const newEdgeIds = findConnectedSelectionEdges(newIds, allStoreEdges);
      selectSoon(newIds, newEdgeIds);
      toast(
        newIds.length > 1 ? t("Duplicated {n} items", { n: newIds.length }) : t("Duplicated"),
      );
    },
    [byId, duplicateNodes, universe.id, selectSoon, t],
  );

  const handleDeleteSelection = useCallback(
    (nodeIds: readonly string[], edgeIds: readonly string[]) => {
      if (nodeIds.length > 0) {
        const deletableNodes = nodeIds.filter((id) => byId.get(id)?.kind !== "main");
        if (!deletableNodes.length) {
          if (edgeIds.length > 0) {
            void deleteEdges([...edgeIds]);
            clearAllSelection();
            toast(edgeIds.length > 1 ? t("Links removed") : t("Link removed"));
            return;
          }
          requestDelete([...nodeIds]);
          return;
        }
        const hasTasks = deletableNodes.some((id) => {
          const n = byId.get(id);
          return n && !isDiagramNode(n);
        });
        if (!hasTasks) {
          const deletedSet = new Set(deletableNodes);
          const extraEdges = edgeIds.filter((eid) => {
            const e = edgesById.get(eid);
            return e && !deletedSet.has(e.source) && !deletedSet.has(e.target);
          });
          void deleteNodes(deletableNodes);
          if (extraEdges.length) void deleteEdges(extraEdges);
          clearAllSelection();
          toast(deletableNodes.length > 1 ? t("Shapes deleted") : t("Shape deleted"));
        } else {
          requestDelete(deletableNodes);
        }
        return;
      }

      if (edgeIds.length > 0) {
        void deleteEdges([...edgeIds]);
        clearAllSelection();
        toast(edgeIds.length > 1 ? t("Links removed") : t("Link removed"));
      }
    },
    [byId, edgesById, requestDelete, deleteNodes, deleteEdges, clearAllSelection, t],
  );

  const handleSelectAll = useCallback(() => {
    const allNodeIds = new Set(nodesRef.current.map((n) => n.id));
    const allEdgeIds = new Set(edgesRef.current.map((e) => e.id));
    if (allNodeIds.size === 0 && allEdgeIds.size === 0) return;
    setMenu(null);
    applySelection(allNodeIds, allEdgeIds);
  }, [applySelection]);

  const handleGroupSelection = useCallback(async () => {
    const selSet = new Set(nodesRef.current.filter((n) => n.selected).map((n) => n.id));
    if (selSet.size < 2) return;
    const candidates = getNodeCandidates().filter((c) => selSet.has(c.id));
    const bounds = computeGroupBounds(candidates);
    if (!bounds) return;

    const groupId = await createNode(universe.id, {
      position: { x: bounds.x, y: bounds.y },
      patch: {
        kind: "group",
        title: t("Section"),
        diagram: {
          width: bounds.width,
          height: bounds.height,
        },
      },
    });
    selectSoon([groupId], []);
    toast(t("Grouped in frame"));
  }, [getNodeCandidates, createNode, universe.id, t, selectSoon]);

  const handleAlignSelection = useCallback(
    async (axis: AlignAxis) => {
      const selSet = new Set(nodesRef.current.filter((n) => n.selected).map((n) => n.id));
      if (selSet.size < 2) return;
      const candidates = getNodeCandidates().filter((c) => selSet.has(c.id));
      const moves = computeAlignMoves(candidates, axis, snapToGrid ? 16 : 0);
      if (moves.length > 0) {
        await moveNodes(moves);
      }
    },
    [getNodeCandidates, snapToGrid, moveNodes],
  );

  const handleDistributeSelection = useCallback(
    async (axis: DistributeAxis) => {
      const selSet = new Set(nodesRef.current.filter((n) => n.selected).map((n) => n.id));
      if (selSet.size < 3) return;
      const candidates = getNodeCandidates().filter((c) => selSet.has(c.id));
      const moves = computeDistributeMoves(candidates, axis, snapToGrid ? 16 : 0);
      if (moves.length > 0) {
        await moveNodes(moves);
      }
    },
    [getNodeCandidates, snapToGrid, moveNodes],
  );

  /* ---------- keyboard shortcuts & Space-bar temporary pan ---------- */

  useEffect(() => {
    const releaseSpace = () => setSpacePanning(false);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;

      const menuOpen = Boolean(document.querySelector("[role=menu]"));

      // Temporary Space-to-pan (never steals Space from open menus/dialogs/inputs)
      if ((e.code === "Space" || e.key === " ") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (menuOpen) return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) setSpacePanning(true);
        return;
      }

      if (e.key === "Escape") {
        if (menu) {
          e.preventDefault();
          e.stopPropagation();
          setMenu(null);
          return;
        }
        if (menuOpen) return;
        if (placingShape || canvasMode !== "select") {
          e.preventDefault();
          e.stopPropagation();
          setPlacingShape(null);
          setShapeCreateDraft(null);
          setCanvasMode("select");
          return;
        }
        clearAllSelection();
        return;
      }

      if (menuOpen) return;

      // Single-letter tool shortcuts (capture-phase + e.code so `H` wins over AppShell HistoryDrawer and Thai layouts work)
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === "v" || e.code === "KeyV") {
          e.preventDefault();
          e.stopPropagation();
          setPlacingShape(null);
          setShapeCreateDraft(null);
          setCanvasMode("select");
          return;
        }
        if (lower === "h" || e.code === "KeyH") {
          e.preventDefault();
          e.stopPropagation();
          setPlacingShape(null);
          setShapeCreateDraft(null);
          setCanvasMode("pan");
          return;
        }
        if (lower === "c" || e.code === "KeyC") {
          e.preventDefault();
          e.stopPropagation();
          setPlacingShape(null);
          setShapeCreateDraft(null);
          setCanvasMode((m) => (m === "connect" ? "select" : "connect"));
          return;
        }
      }

      // Modifier shortcuts: Ctrl/Cmd + A / C / V / D
      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === "a" || e.code === "KeyA") {
          e.preventDefault();
          e.stopPropagation();
          handleSelectAll();
          return;
        }
        if (lower === "c" || e.code === "KeyC") {
          if (window.getSelection()?.toString()) return;
          const selIds = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
          if (!selIds.length) return;
          e.preventDefault();
          e.stopPropagation();
          handleCopyNodes(selIds);
          return;
        }
        if (lower === "v" || e.code === "KeyV") {
          if (!clipboard) return;
          e.preventDefault();
          e.stopPropagation();
          void handlePasteClipboard();
          return;
        }
        if (lower === "d" || e.code === "KeyD") {
          const selIds = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
          if (!selIds.length) return;
          e.preventDefault();
          e.stopPropagation();
          void handleDuplicateNodes(selIds);
          return;
        }
      }

      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const selNodes = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
      const selEdges = edgesRef.current.filter((x) => x.selected).map((x) => x.id);
      if (selNodes.length || selEdges.length) {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteSelection(selNodes, selEdges);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === " ") {
        setSpacePanning(false);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) setSpacePanning(false);
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseSpace);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseSpace);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    menu,
    placingShape,
    canvasMode,
    clipboard,
    clearAllSelection,
    handleSelectAll,
    handleCopyNodes,
    handlePasteClipboard,
    handleDuplicateNodes,
    handleDeleteSelection,
  ]);

  const actions = useMemo<CanvasActions>(
    () => ({
      addChild,
      open: handleOpenNode,
      setEditingEdgeId,
      selectEdge: handleSelectEdge,
      updateEdge,
    }),
    [addChild, handleOpenNode, handleSelectEdge, updateEdge],
  );

  /* ---------- context menus ---------- */

  const menuAriaLabel = useMemo(() => {
    if (!menu) return undefined;
    switch (menu.kind) {
      case "selection":
        return t("Selection menu");
      case "node":
        return t("Node menu");
      case "edge":
        return t("Edge menu");
      case "pane":
        return t("Canvas menu");
    }
  }, [menu, t]);

  const menuItems: MenuEntry[] = useMemo(() => {
    if (!menu) return [];

    // 1. Multi-selection menu
    if (menu.kind === "selection") {
      const selNodes = selectedNodeIds;
      const selEdges = selectedEdgeIds;
      const copyableCount = selNodes.filter((id) => byId.get(id)?.kind !== "main").length;
      const deletableCount = copyableCount + selEdges.length;
      const canDistribute = selNodes.length >= 3;

      return [
        {
          kind: "header",
          id: "sel-header",
          label: t("{n} items selected", { n: selNodes.length }),
        },
        { kind: "separator", id: "sep-header" },
        {
          id: "copy",
          label: t("Copy"),
          icon: <Copy size={15} />,
          shortcut: "Ctrl+C",
          disabled: copyableCount === 0,
          onSelect: () => handleCopyNodes(selNodes),
        },
        ...(clipboard
          ? [
              {
                id: "paste",
                label: t("Paste"),
                icon: <ClipboardPaste size={15} />,
                shortcut: "Ctrl+V",
                onSelect: () => void handlePasteClipboard(),
              } satisfies MenuEntry,
            ]
          : []),
        {
          id: "duplicate",
          label: t("Duplicate"),
          icon: <CopyPlus size={15} />,
          shortcut: "Ctrl+D",
          disabled: copyableCount === 0,
          onSelect: () => void handleDuplicateNodes(selNodes),
        },
        { kind: "separator", id: "sep-layout" },
        {
          id: "group",
          label: t("Group in frame"),
          icon: <Frame size={15} />,
          disabled: selNodes.length < 2,
          onSelect: () => void handleGroupSelection(),
        },
        {
          kind: "icon-row",
          id: "align-row",
          label: t("Align"),
          buttons: [
            {
              id: "align-left",
              label: t("Align left"),
              icon: <AlignStartVertical size={15} />,
              disabled: selNodes.length < 2,
              onSelect: () => void handleAlignSelection("left"),
            },
            {
              id: "align-center",
              label: t("Align center"),
              icon: <AlignCenterVertical size={15} />,
              disabled: selNodes.length < 2,
              onSelect: () => void handleAlignSelection("center"),
            },
            {
              id: "align-right",
              label: t("Align right"),
              icon: <AlignEndVertical size={15} />,
              disabled: selNodes.length < 2,
              onSelect: () => void handleAlignSelection("right"),
            },
            {
              id: "align-top",
              label: t("Align top"),
              icon: <AlignStartHorizontal size={15} />,
              disabled: selNodes.length < 2,
              onSelect: () => void handleAlignSelection("top"),
            },
            {
              id: "align-middle",
              label: t("Align middle"),
              icon: <AlignCenterHorizontal size={15} />,
              disabled: selNodes.length < 2,
              onSelect: () => void handleAlignSelection("middle"),
            },
            {
              id: "align-bottom",
              label: t("Align bottom"),
              icon: <AlignEndHorizontal size={15} />,
              disabled: selNodes.length < 2,
              onSelect: () => void handleAlignSelection("bottom"),
            },
          ],
        },
        {
          kind: "icon-row",
          id: "distribute-row",
          label: t("Distribute"),
          buttons: [
            {
              id: "dist-h",
              label: t("Distribute horizontally"),
              icon: <AlignHorizontalSpaceAround size={15} />,
              disabled: !canDistribute,
              onSelect: () => void handleDistributeSelection("horizontal"),
            },
            {
              id: "dist-v",
              label: t("Distribute vertically"),
              icon: <AlignVerticalSpaceAround size={15} />,
              disabled: !canDistribute,
              onSelect: () => void handleDistributeSelection("vertical"),
            },
          ],
        },
        { kind: "separator", id: "sep-danger" },
        {
          id: "delete",
          label: t("Delete"),
          icon: <Trash2 size={15} />,
          shortcut: "Del",
          danger: true,
          disabled: deletableCount === 0,
          onSelect: () => handleDeleteSelection(selNodes, selEdges),
        },
      ];
    }

    // 2. Empty canvas menu
    if (menu.kind === "pane") {
      const flowPos = menu.flowPos;
      return [
        {
          id: "paste-here",
          label: t("Paste here"),
          icon: <ClipboardPaste size={15} />,
          shortcut: "Ctrl+V",
          disabled: !clipboard,
          onSelect: () => void handlePasteClipboard(flowPos),
        },
        {
          id: "select-all",
          label: t("Select all"),
          icon: <BoxSelect size={15} />,
          shortcut: "Ctrl+A",
          disabled: uNodes.length === 0 && visibleEdges.length === 0,
          onSelect: handleSelectAll,
        },
        { kind: "separator", id: "sep-pane" },
        {
          id: "add-task-here",
          label: t("Add task here"),
          icon: <Plus size={15} />,
          onSelect: () => {
            setEditingEdgeId(null);
            void addTask({
              position: {
                x: snapCoord(flowPos.x - TASK_W / 2),
                y: snapCoord(flowPos.y - 40),
              },
            });
          },
        },
      ];
    }

    // 3. Single edge menu
    if (menu.kind === "edge") {
      const edge = edgesById.get(menu.id);
      const flowOn = edge?.flowAnimation?.enabled === true;
      return [
        {
          id: "edit-edge-label",
          label: t("Edit label"),
          icon: <Pencil size={15} />,
          onSelect: () => {
            handleSelectEdge(menu.id);
            setEditingEdgeId(menu.id);
          },
        },
        {
          id: "toggle-flow",
          label: flowOn ? t("Turn off flow animation") : t("Turn on flow animation"),
          icon: flowOn ? <Square size={14} /> : <Play size={14} />,
          onSelect: () => {
            void updateEdge(menu.id, {
              flowAnimation: {
                style: edge?.flowAnimation?.style ?? "dots",
                direction: edge?.flowAnimation?.direction ?? "forward",
                speed: edge?.flowAnimation?.speed ?? "normal",
                enabled: !flowOn,
              },
            });
          },
        },
        { kind: "separator", id: "sep-edge-danger" },
        {
          id: "remove-link",
          label: t("Remove link"),
          icon: <Unlink size={15} />,
          shortcut: "Del",
          danger: true,
          onSelect: () => {
            void deleteEdges([menu.id]);
            if (selectedEdgeIds.includes(menu.id)) {
              clearAllSelection();
            }
            toast(t("Link removed"));
          },
        },
      ];
    }

    // 4. Single node menu
    const n = byId.get(menu.id);
    if (!n) return [];

    if (isDiagramNode(n)) {
      return [
        {
          id: "edit-shape",
          label: t("Edit"),
          icon: <Pencil size={15} />,
          onSelect: () => {
            handleOpenNode(n.id);
            setTimeout(() => {
              const titleInput = containerRef.current?.querySelector<HTMLInputElement>(
                'aside input[type="text"]',
              );
              titleInput?.focus();
              titleInput?.select();
            }, 40);
          },
        },
        { kind: "separator", id: "sep-shape-clip" },
        {
          id: "copy-shape",
          label: t("Copy"),
          icon: <Copy size={15} />,
          shortcut: "Ctrl+C",
          onSelect: () => handleCopyNodes([n.id]),
        },
        ...(clipboard
          ? [
              {
                id: "paste-shape",
                label: t("Paste"),
                icon: <ClipboardPaste size={15} />,
                shortcut: "Ctrl+V",
                onSelect: () => void handlePasteClipboard(),
              } satisfies MenuEntry,
            ]
          : []),
        {
          id: "dup-shape",
          label: t("Duplicate"),
          icon: <CopyPlus size={15} />,
          shortcut: "Ctrl+D",
          onSelect: () => void handleDuplicateNodes([n.id]),
        },
        { kind: "separator", id: "sep-shape-danger" },
        {
          id: "del-shape",
          label: t("Delete"),
          icon: <Trash2 size={15} />,
          shortcut: "Del",
          danger: true,
          onSelect: () => {
            void deleteNodes([n.id]);
            if (selectedNodeIds.includes(n.id)) clearAllSelection();
            toast(t("Shape deleted"));
          },
        },
      ];
    }

    const hasKids = childIds(n.id, uEdges).length > 0;
    const isMain = n.kind === "main";
    return [
      {
        id: "open-task",
        label: t("Open page"),
        icon: <FileText size={15} />,
        onSelect: () => handleOpenNode(n.id),
      },
      {
        id: "add-child",
        label: t("Add next task"),
        icon: <Plus size={15} />,
        onSelect: () => void addChild(n.id),
      },
      ...(hasKids
        ? [
            {
              id: "toggle-branch",
              label: n.collapsed ? t("Expand branch") : t("Collapse branch"),
              icon: n.collapsed ? <ChevronsUpDown size={15} /> : <ChevronsDownUp size={15} />,
              onSelect: () => void updateNode(n.id, { collapsed: !n.collapsed }),
            } satisfies MenuEntry,
          ]
        : []),
      ...(!isMain || clipboard ? [{ kind: "separator", id: "sep-task-clip" } satisfies MenuEntry] : []),
      ...(!isMain
        ? [
            {
              id: "copy-task",
              label: t("Copy"),
              icon: <Copy size={15} />,
              shortcut: "Ctrl+C",
              onSelect: () => handleCopyNodes([n.id]),
            } satisfies MenuEntry,
          ]
        : []),
      ...(clipboard
        ? [
            {
              id: "paste-task",
              label: t("Paste"),
              icon: <ClipboardPaste size={15} />,
              shortcut: "Ctrl+V",
              onSelect: () => void handlePasteClipboard(),
            } satisfies MenuEntry,
          ]
        : []),
      ...(!isMain
        ? [
            {
              id: "dup-task",
              label: t("Duplicate"),
              icon: <CopyPlus size={15} />,
              shortcut: "Ctrl+D",
              onSelect: () => void handleDuplicateNodes([n.id]),
            } satisfies MenuEntry,
            { kind: "separator", id: "sep-task-danger" } satisfies MenuEntry,
            {
              id: "del-task",
              label: t("Delete task"),
              icon: <Trash2 size={15} />,
              shortcut: "Del",
              danger: true,
              onSelect: () => requestDelete([n.id]),
            } satisfies MenuEntry,
          ]
        : []),
    ];
  }, [
    menu,
    selectedNodeIds,
    selectedEdgeIds,
    clipboard,
    edgesById,
    byId,
    uNodes.length,
    uEdges,
    visibleEdges.length,
    clearAllSelection,
    handleSelectEdge,
    handleOpenNode,
    handleCopyNodes,
    handlePasteClipboard,
    handleDuplicateNodes,
    handleDeleteSelection,
    handleSelectAll,
    handleGroupSelection,
    handleAlignSelection,
    handleDistributeSelection,
    addChild,
    addTask,
    snapCoord,
    updateNode,
    updateEdge,
    deleteNodes,
    deleteEdges,
    requestDelete,
    t,
  ]);

  const edgeSourceNode = selectedEdge ? byId.get(selectedEdge.source) : undefined;
  const edgeTargetNode = selectedEdge ? byId.get(selectedEdge.target) : undefined;
  const canToggleEdgeKind = Boolean(
    selectedEdge &&
      edgeSourceNode &&
      edgeTargetNode &&
      !isDiagramNode(edgeSourceNode) &&
      !isDiagramNode(edgeTargetNode) &&
      edgeTargetNode.kind !== "main",
  );

  /* ---------- React Flow event handlers ---------- */

  const handleConnectStart = useCallback(
    (_event: MouseEvent | TouchEvent, params: OnConnectStartParams) => {
      setIsConnecting(true);
      connectHandledRef.current = false;
      connectOriginRef.current = params.nodeId
        ? { nodeId: params.nodeId, handleId: toHandleSide(params.handleId) ?? null }
        : null;
    },
    [],
  );

  const handleConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent) => {
      setIsConnecting(false);
      const origin = connectOriginRef.current;
      connectOriginRef.current = null;
      if (connectHandledRef.current || !origin) return;

      const pt =
        "changedTouches" in event && event.changedTouches.length > 0
          ? event.changedTouches[0]
          : "clientX" in event
            ? event
            : null;
      if (!pt) return;

      const flowPos = rf.screenToFlowPosition({ x: pt.clientX, y: pt.clientY });
      const candidates = getNodeCandidates();
      const target = findNodeAtPoint(candidates, flowPos, {
        excludeId: origin.nodeId,
        padding: 18,
      });
      if (!target) return;

      const sourceCandidate = candidates.find((c) => c.id === origin.nodeId);
      if (!sourceCandidate) return;

      const { sourceHandle, targetHandle } = pickBestHandlePair(sourceCandidate.rect, target.rect, {
        fixedSourceHandle: origin.handleId,
        dropPoint: flowPos,
      });
      void connect(universe.id, origin.nodeId, target.id, {
        sourceHandle,
        targetHandle,
        pathType: defaultPathType,
      });
    },
    [rf, getNodeCandidates, connect, universe.id, defaultPathType],
  );

  const handleReconnect = useCallback(
    (oldEdge: InkFlowEdge, newConnection: Connection) => {
      if (!newConnection.source || !newConnection.target) return;
      void reconnectEdge(oldEdge.id, {
        source: newConnection.source,
        target: newConnection.target,
        sourceHandle: toHandleSide(newConnection.sourceHandle) ?? null,
        targetHandle: toHandleSide(newConnection.targetHandle) ?? null,
      });
    },
    [reconnectEdge],
  );

  const handleNodeClick = useCallback(
    (e: React.MouseEvent, n: TaskFlowNode) => {
      if (isPanningMode) return;
      setMenu(null);
      if (e.shiftKey || e.metaKey || e.ctrlKey) return;
      setEditingEdgeId(null);
      if (lastSyncedSelectedIdRef.current !== n.id) {
        lastSyncedSelectedIdRef.current = n.id;
        open(n.id);
      }
    },
    [isPanningMode, open],
  );

  const handleEdgeClick = useCallback(
    (e: React.MouseEvent, edge: InkFlowEdge) => {
      if (isPanningMode) return;
      setMenu(null);
      if (e.shiftKey || e.metaKey || e.ctrlKey) return;
      handleSelectEdge(edge.id);
    },
    [isPanningMode, handleSelectEdge],
  );

  const handlePaneClick = useCallback(() => {
    clearAllSelection();
  }, [clearAllSelection]);

  const persistDraggedNodes = useCallback(
    (dragged: TaskFlowNode[]) => {
      if (!dragged.length) return;
      void moveNodes(
        dragged.map((d) => ({
          id: d.id,
          position: { x: Math.round(d.position.x), y: Math.round(d.position.y) },
        })),
      );
    },
    [moveNodes],
  );

  const handleNodeDragStop = useCallback(
    (_: unknown, __: unknown, dragged: TaskFlowNode[]) => {
      persistDraggedNodes(dragged);
    },
    [persistDraggedNodes],
  );

  const handleSelectionDragStop = useCallback(
    (_: unknown, dragged: TaskFlowNode[]) => {
      persistDraggedNodes(dragged);
    },
    [persistDraggedNodes],
  );

  const handleSelectionStart = useCallback(
    (e: React.MouseEvent) => {
      setMenu(null);
      marqueeStartFlowRef.current = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    },
    [rf],
  );

  const handleSelectionEnd = useCallback(
    (e: React.MouseEvent) => {
      const start = marqueeStartFlowRef.current;
      marqueeStartFlowRef.current = null;
      if (!start) return;

      const end = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const marqueeRect: Rect = {
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        width: Math.abs(end.x - start.x),
        height: Math.abs(end.y - start.y),
      };

      const selectedNodeSet = new Set(
        nodesRef.current.filter((n) => n.selected).map((n) => n.id),
      );
      const rectEdges = findEdgesInRect(marqueeRect, getNodeCandidates(), visibleEdges, "partial");
      const internalEdges = findConnectedSelectionEdges(selectedNodeSet, visibleEdges);
      const extraEdgeIds = new Set([...rectEdges, ...internalEdges]);
      if (extraEdgeIds.size === 0) return;

      setEdges((prev) => {
        let changed = false;
        const next = prev.map((edge) => {
          if (extraEdgeIds.has(edge.id) && !edge.selected) {
            changed = true;
            return { ...edge, selected: true };
          }
          return edge;
        });
        return changed ? next : prev;
      });
    },
    [rf, getNodeCandidates, visibleEdges],
  );

  const handleNodeContextMenu = useCallback((e: React.MouseEvent, n: TaskFlowNode) => {
    e.preventDefault();
    const currentlySelected = nodesRef.current.filter((x) => x.selected);
    if (currentlySelected.length >= 2 && currentlySelected.some((x) => x.id === n.id)) {
      setMenu({ x: e.clientX, y: e.clientY, kind: "selection" });
      return;
    }
    setMenu({ x: e.clientX, y: e.clientY, kind: "node", id: n.id });
  }, []);

  const handleSelectionContextMenu = useCallback(
    (e: React.MouseEvent, selNodes: TaskFlowNode[]) => {
      e.preventDefault();
      if (selNodes.length >= 2) {
        setMenu({ x: e.clientX, y: e.clientY, kind: "selection" });
      } else if (selNodes.length === 1) {
        setMenu({ x: e.clientX, y: e.clientY, kind: "node", id: selNodes[0].id });
      }
    },
    [],
  );

  const handleEdgeContextMenu = useCallback((e: React.MouseEvent, edge: InkFlowEdge) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, kind: "edge", id: edge.id });
  }, []);

  const handlePaneContextMenu = useCallback(
    (e: React.MouseEvent | MouseEvent) => {
      e.preventDefault();
      const flowPos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      setMenu({ x: e.clientX, y: e.clientY, kind: "pane", flowPos });
    },
    [rf],
  );

  const handleEdgeInspectorUpdate = useCallback(
    (patch: Parameters<typeof updateEdge>[1]) => {
      if (!selectedEdge) return;
      if (patch.kind === "flow") {
        if (edgeTargetNode?.kind === "main") {
          toast(t("The Main node is the starting point, so nothing can link into it."));
          return;
        }
        const flowEdges = uEdges.filter(
          (e) => e.id !== selectedEdge.id && (e.kind ?? "flow") !== "diagram",
        );
        if (wouldCreateCycle(selectedEdge.source, selectedEdge.target, flowEdges)) {
          toast(t("That link would make a loop, so it wasn’t added."), "error");
          return;
        }
      }
      void updateEdge(selectedEdge.id, patch);
    },
    [selectedEdge, edgeTargetNode, uEdges, updateEdge, t],
  );

  const handleShapeInspectorUpdate = useCallback(
    (patch: Parameters<typeof updateNode>[1]) => {
      if (!selectedDiagramNode) return;
      void updateNode(selectedDiagramNode.id, patch);
    },
    [selectedDiagramNode, updateNode],
  );

  return (
    <CanvasActionsContext.Provider value={actions}>
      <div
        ref={containerRef}
        className="canvas-bg absolute inset-0 h-full w-full"
        data-bg={canvasBg}
        data-canvas-mode={placingShape && !spacePanning ? "connect" : effectiveMode}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onDoubleClick={(e) => {
          if (isPanningMode) return;
          if (!(e.target as HTMLElement).classList.contains("react-flow__pane")) return;
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          setEditingEdgeId(null);
          void addTask({
            position: {
              x: snapCoord(p.x - TASK_W / 2),
              y: snapCoord(p.y - 40),
            },
          });
        }}
      >
        {canvasReady && (
          <ReactFlow<TaskFlowNode, InkFlowEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionMode={ConnectionMode.Loose}
            connectionLineType={connectionLineType}
            connectionRadius={56}
            snapToGrid={snapToGrid}
            snapGrid={SNAP_GRID}
            panOnDrag={isPanningMode ? true : PAN_MIDDLE_BUTTON}
            selectionOnDrag={isSelectDragMode}
            selectionMode={SelectionMode.Partial}
            selectionKeyCode={null}
            multiSelectionKeyCode="Shift"
            panActivationKeyCode={null}
            nodesDraggable={!isPanningMode}
            elementsSelectable={!isPanningMode}
            elevateNodesOnSelect={false}
            data-connecting={isConnecting ? "true" : undefined}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onSelectionChange={handleSelectionChange}
            onSelectionStart={handleSelectionStart}
            onSelectionEnd={handleSelectionEnd}
            onConnect={onConnect}
            onReconnect={handleReconnect}
            onConnectStart={handleConnectStart}
            onConnectEnd={handleConnectEnd}
            onNodeClick={handleNodeClick}
            onNodeDragStop={handleNodeDragStop}
            onSelectionDragStop={handleSelectionDragStop}
            onNodeContextMenu={handleNodeContextMenu}
            onSelectionContextMenu={handleSelectionContextMenu}
            onEdgeContextMenu={handleEdgeContextMenu}
            onPaneContextMenu={handlePaneContextMenu}
            onEdgeClick={handleEdgeClick}
            onPaneClick={handlePaneClick}
            deleteKeyCode={null}
            zoomOnDoubleClick={false}
            minZoom={0.15}
            maxZoom={2}
            fitView
            fitViewOptions={FIT_VIEW_OPTIONS}
            proOptions={PRO_OPTIONS}
            forceColorMode="light"
          >
            {isDesktop && <Controls showInteractive={false} position="bottom-left" />}
            {isDesktop && (
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                maskColor="color-mix(in srgb, var(--canvas) 60%, transparent)"
                bgColor="var(--paper)"
                nodeColor={miniMapNodeColor}
                nodeStrokeColor="var(--ink)"
                nodeStrokeWidth={6}
              />
            )}
          </ReactFlow>
        )}

        <CanvasInteractionOverlay
          placingShape={spacePanning ? null : placingShape}
          createDraft={shapeCreateDraft}
          connectMode={isConnectOverlayActive}
          snapToGrid={snapToGrid}
          defaultPathType={defaultPathType}
          getNodeCandidates={getNodeCandidates}
          onFinishDrawShape={handleFinishDrawShape}
          onFreeConnect={handleFreeConnect}
          onCancelMode={handleCancelOverlayMode}
        />

        {placingShape && shapeCreateDraft && (
          <ShapeCreateBar
            item={placingShape}
            draft={shapeCreateDraft}
            onChange={setShapeCreateDraft}
            onPlaceCenter={() => void handlePlaceShapeAtCenter()}
            onCancel={handleCancelOverlayMode}
          />
        )}

        {(isDesktop || !placingShape) && (
          <ShapeDock
            activeShapeId={placingShape?.id ?? null}
            onSelectShape={handleSelectShape}
            onInsertTask={handleInsertTask}
          />
        )}

        <CanvasToolbar
          canvasMode={canvasMode}
          onCanvasMode={handleCanvasModeChange}
          spacePanning={spacePanning}
          defaultPathType={defaultPathType}
          onDefaultPathType={setDefaultPathType}
          snapToGrid={snapToGrid}
          onToggleSnap={() => setSnapToGrid((v) => !v)}
          flowPaused={flowPaused}
          onToggleFlowPaused={() => setFlowPaused((v) => !v)}
          hasAnimatedEdges={hasAnimatedEdges}
          onAutoLayout={handleAutoLayout}
          onInsertTemplate={handleInsertTemplate}
        />

        {selectedEdge && (
          <EdgeInspector
            edge={selectedEdge}
            sourceTitle={edgeSourceNode?.title || t("Untitled")}
            targetTitle={edgeTargetNode?.title || t("Untitled")}
            canToggleKind={canToggleEdgeKind}
            onUpdate={handleEdgeInspectorUpdate}
            onDelete={() => {
              void deleteEdges([selectedEdge.id]);
              clearAllSelection();
              toast(t("Link removed"));
            }}
            onClose={() => handleSelectEdge(null)}
          />
        )}

        {selectedDiagramNode && (
          <ShapeInspector
            node={selectedDiagramNode}
            onUpdate={handleShapeInspectorUpdate}
            onDuplicate={() => void handleDuplicateNodes([selectedDiagramNode.id])}
            onDelete={() => {
              void deleteNodes([selectedDiagramNode.id]);
              clearAllSelection();
              toast(t("Shape deleted"));
            }}
            onClose={clearAllSelection}
          />
        )}

        {uNodes.length <= 1 && (
          <p className="pointer-events-none absolute inset-x-0 top-16 mx-auto w-fit max-w-[90%] rounded-2xl border border-line bg-paper px-4 py-2 text-center text-sm font-medium text-ink shadow-ink">
            {t("Press + on the Main node to add your first task")}
            <span className="hidden lg:inline">
              {t(", or double-click anywhere to start a new branch")}
            </span>
            .
          </p>
        )}
      </div>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems}
          ariaLabel={menuAriaLabel}
          onClose={() => setMenu(null)}
        />
      )}
    </CanvasActionsContext.Provider>
  );
}
