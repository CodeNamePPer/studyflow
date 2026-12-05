"use client";

import {
  ConnectionLineType,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type OnConnectStartParams,
  type OnEdgesChange,
  type OnNodesChange,
} from "@xyflow/react";
import "@xyflow/react/style.css";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  FileText,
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
  type Rect,
  type RectCandidate,
} from "@/lib/diagram/geometry";
import { getShapeSpec, type ShapeCatalogItem } from "@/lib/diagram/palette";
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
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { CanvasInteractionOverlay } from "./diagram/CanvasInteractionOverlay";
import { CanvasToolbar } from "./diagram/CanvasToolbar";
import { EdgeInspector } from "./diagram/EdgeInspector";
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
const FIT_VIEW_OPTIONS = { padding: 0.25, maxZoom: 1 } as const;
const PRO_OPTIONS = { hideAttribution: true } as const;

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

type Menu = { x: number; y: number; kind: "node" | "edge"; id: string } | null;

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
  const connectOriginRef = useRef<{ nodeId: string; handleId: HandleSide | null } | null>(null);
  const connectHandledRef = useRef(false);

  const [menu, setMenu] = useState<Menu>(null);
  const [defaultPathType, setDefaultPathType] = useState<EdgePathType>("bezier");
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [flowPaused, setFlowPaused] = useState(false);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [placingShape, setPlacingShape] = useState<ShapeCatalogItem | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);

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

  const activeEdgeId = !selectedId ? selectedEdgeId : null;
  const selectedEdge = useMemo(
    () => (activeEdgeId ? edgesById.get(activeEdgeId) ?? null : null),
    [activeEdgeId, edgesById],
  );
  const selectedDiagramNode = useMemo(() => {
    if (!selectedId || selectedEdge) return null;
    const n = byId.get(selectedId);
    return n && isDiagramNode(n) ? n : null;
  }, [selectedId, selectedEdge, byId]);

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
            selected: n.id === selectedId,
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
    [uNodes, hidden, hiddenCount, matches, blocked, defaultShape, progress, selectedId],
  );

  const desiredEdges = useMemo<InkFlowEdge[]>(
    () =>
      uEdges
        .filter((e) => !hidden.has(e.source) && !hidden.has(e.target))
        .map((e) => {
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
            selected: e.id === activeEdgeId,
            data: {
              edge: e,
              state,
              dimmed: !!(s && tgt) && (!matches(s) || !matches(tgt)),
              flowPaused,
              isEditing: e.id === editingEdgeId,
            },
          };
        }),
    [uEdges, hidden, byId, matches, blocked, activeEdgeId, flowPaused, editingEdgeId],
  );

  // React Flow keeps its own copy (measured size, drag/resize position); merge store data into it
  // while preserving object references for unchanged nodes/edges so React.memo skips them.
  const [nodes, setNodes] = useState<TaskFlowNode[]>(desiredNodes);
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

    setNodes((prev) => {
      const old = new Map(prev.map((p) => [p.id, p]));
      return desiredNodes.map((d) => {
        const p = old.get(d.id);
        if (!p) return { ...d, data: { ...d.data, fresh: newlyCreated.has(d.id) } };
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
        if (sameData && sameStyle && samePos && p.selected === d.selected && p.type === d.type && p.zIndex === d.zIndex) {
          return p;
        }
        return {
          ...p,
          ...d,
          position: samePos ? p.position : nextPos,
          style: p.resizing || sameStyle ? p.style : d.style,
          data: sameData ? p.data : { ...d.data, fresh: p.data.fresh },
        };
      });
    });
  }, [desiredNodes, uNodes]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing an external store into React Flow state
    setEdges((prev) => {
      const old = new Map(prev.map((p) => [p.id, p]));
      return desiredEdges.map((d) => {
        const p = old.get(d.id);
        if (!p) return d;
        const sameData =
          p.data?.edge === d.data?.edge &&
          p.data?.state === d.data?.state &&
          p.data?.dimmed === d.data?.dimmed &&
          p.data?.flowPaused === d.data?.flowPaused &&
          p.data?.isEditing === d.data?.isEditing;
        if (
          sameData &&
          p.selected === d.selected &&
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
          data: sameData ? p.data : d.data,
        };
      });
    });
  }, [desiredEdges]);

  const onNodesChange: OnNodesChange<TaskFlowNode> = useCallback(
    (c) => setNodes((n) => c.applyTo(n)),
    [],
  );
  const onEdgesChange: OnEdgesChange<InkFlowEdge> = useCallback(
    (c) => setEdges((e) => c.applyTo(e)),
    [],
  );

  /* ---------- selection & helpers ---------- */

  const handleOpenNode = useCallback(
    (id: string) => {
      setMenu(null);
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
      open(id);
    },
    [open],
  );

  const handleSelectEdge = useCallback(
    (id: string | null) => {
      setMenu(null);
      setSelectedEdgeId(id);
      if (id) {
        clearSelection();
      } else {
        setEditingEdgeId(null);
      }
    },
    [clearSelection],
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

  /* ---------- actions ---------- */

  const addChild = useCallback(
    async (parentId: string) => {
      const parent = useUniverseStore.getState().nodes[parentId];
      if (parent?.collapsed) await updateNode(parent.id, { collapsed: false });
      setSelectedEdgeId(null);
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

  const handleSelectShape = useCallback(
    (item: ShapeCatalogItem) => {
      setConnectMode(false);
      setMenu(null);
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
      setPlacingShape((prev) => (prev?.id === item.id ? null : item));
    },
    [],
  );

  const handleFinishDrawShape = useCallback(
    async (item: ShapeCatalogItem, rect: Rect) => {
      setPlacingShape(null);
      const id = await createNode(universe.id, {
        position: { x: rect.x, y: rect.y },
        patch: {
          kind: item.kind,
          title: t(item.defaultTitle),
          diagram: {
            ...(item.shapeType ? { shapeType: item.shapeType } : {}),
            width: rect.width,
            height: rect.height,
            ...(item.defaultFill ? { fill: item.defaultFill } : {}),
          },
        },
      });
      handleOpenNode(id);
    },
    [createNode, universe.id, t, handleOpenNode],
  );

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

  const handleToggleConnectMode = useCallback((active: boolean) => {
    setConnectMode(active);
    if (active) {
      setPlacingShape(null);
      setMenu(null);
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
    }
  }, []);

  const handleCancelOverlayMode = useCallback(() => {
    setPlacingShape(null);
    setConnectMode(false);
  }, []);

  const handleInsertTask = useCallback(() => {
    const center = viewportCenter();
    const step = insertStaggerRef.current % 5;
    insertStaggerRef.current += 1;
    const offset = step * 24;
    setSelectedEdgeId(null);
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
      handleOpenNode(id);
    },
    [rf, snapCoord, createNode, universe.id, t, handleOpenNode],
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

  // Keyboard shortcuts: Delete/Backspace, Ctrl/Cmd+D duplicate, Escape close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;

      if (e.key === "Escape") {
        if (placingShape || connectMode) {
          setPlacingShape(null);
          setConnectMode(false);
          return;
        }
        setMenu(null);
        setSelectedEdgeId(null);
        setEditingEdgeId(null);
        if (selectedId) {
          const n = byId.get(selectedId);
          if (n && isDiagramNode(n)) clearSelection();
        }
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === "v") {
          setPlacingShape(null);
          setConnectMode(false);
          return;
        }
        if (lower === "c") {
          setPlacingShape(null);
          setConnectMode((v) => !v);
          return;
        }
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        const selIds = nodesRef.current
          .filter((n) => n.selected)
          .map((n) => n.id)
          .filter((id) => byId.get(id)?.kind !== "main");
        if (!selIds.length) return;
        e.preventDefault();
        void duplicateNodes(selIds).then((ids) => {
          if (ids[0]) handleOpenNode(ids[0]);
          toast(t("Duplicated"));
        });
        return;
      }

      if (e.key !== "Delete" && e.key !== "Backspace") return;

      const selNodes = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
      if (selNodes.length) {
        const allDiagram = selNodes.every((id) => {
          const n = byId.get(id);
          return n && isDiagramNode(n);
        });
        if (allDiagram) {
          void deleteNodes(selNodes);
          clearSelection();
          toast(selNodes.length > 1 ? t("Shapes deleted") : t("Shape deleted"));
        } else {
          requestDelete(selNodes);
        }
        return;
      }

      const selEdges = Array.from(
        new Set([
          ...(activeEdgeId ? [activeEdgeId] : []),
          ...edgesRef.current.filter((x) => x.selected).map((x) => x.id),
        ]),
      );
      if (selEdges.length) {
        void deleteEdges(selEdges);
        setSelectedEdgeId(null);
        setEditingEdgeId(null);
        toast(selEdges.length > 1 ? t("Links removed") : t("Link removed"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    byId,
    selectedId,
    activeEdgeId,
    placingShape,
    connectMode,
    clearSelection,
    requestDelete,
    deleteNodes,
    duplicateNodes,
    deleteEdges,
    handleOpenNode,
    t,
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

  const menuItems: MenuItem[] = useMemo(() => {
    if (!menu) return [];
    if (menu.kind === "edge") {
      const edge = edgesById.get(menu.id);
      const flowOn = edge?.flowAnimation?.enabled === true;
      return [
        {
          label: t("Edit label"),
          icon: <Pencil size={16} />,
          onSelect: () => {
            handleSelectEdge(menu.id);
            setEditingEdgeId(menu.id);
          },
        },
        {
          label: flowOn ? t("Turn off flow animation") : t("Turn on flow animation"),
          icon: flowOn ? <Square size={15} /> : <Play size={15} />,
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
        {
          label: t("Remove link"),
          icon: <Unlink size={16} />,
          danger: true,
          onSelect: () => {
            void deleteEdges([menu.id]);
            if (selectedEdgeId === menu.id) {
              setSelectedEdgeId(null);
              setEditingEdgeId(null);
            }
            toast(t("Link removed"));
          },
        },
      ];
    }
    const n = byId.get(menu.id);
    if (!n) return [];
    if (isDiagramNode(n)) {
      return [
        {
          label: t("Duplicate"),
          icon: <Copy size={16} />,
          onSelect: () => {
            void duplicateNodes([n.id]).then((ids) => {
              if (ids[0]) handleOpenNode(ids[0]);
              toast(t("Duplicated"));
            });
          },
        },
        {
          label: t("Delete"),
          icon: <Trash2 size={16} />,
          danger: true,
          onSelect: () => {
            void deleteNodes([n.id]);
            if (selectedId === n.id) clearSelection();
            toast(t("Shape deleted"));
          },
        },
      ];
    }
    const hasKids = childIds(n.id, uEdges).length > 0;
    const items: MenuItem[] = [
      { label: t("Open page"), icon: <FileText size={16} />, onSelect: () => handleOpenNode(n.id) },
      { label: t("Add next task"), icon: <Plus size={16} />, onSelect: () => void addChild(n.id) },
    ];
    if (hasKids)
      items.push({
        label: n.collapsed ? t("Expand branch") : t("Collapse branch"),
        icon: n.collapsed ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />,
        onSelect: () => void updateNode(n.id, { collapsed: !n.collapsed }),
      });
    if (n.kind !== "main")
      items.push({
        label: t("Delete task"),
        icon: <Trash2 size={16} />,
        danger: true,
        onSelect: () => requestDelete([n.id]),
      });
    return items;
  }, [
    menu,
    edgesById,
    byId,
    uEdges,
    selectedEdgeId,
    selectedId,
    clearSelection,
    handleSelectEdge,
    handleOpenNode,
    addChild,
    updateNode,
    updateEdge,
    duplicateNodes,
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
  const handleNodeClick = useCallback((_: unknown, n: TaskFlowNode) => handleOpenNode(n.id), [handleOpenNode]);
  const handleEdgeClick = useCallback((_: unknown, edge: InkFlowEdge) => handleSelectEdge(edge.id), [handleSelectEdge]);
  const handlePaneClick = useCallback(() => {
    setMenu(null);
    setSelectedEdgeId(null);
    setEditingEdgeId(null);
    clearSelection();
  }, [clearSelection]);
  const handleNodeDragStop = useCallback(
    (_: unknown, __: unknown, dragged: TaskFlowNode[]) => {
      void moveNodes(
        dragged.map((d) => ({
          id: d.id,
          position: { x: Math.round(d.position.x), y: Math.round(d.position.y) },
        })),
      );
    },
    [moveNodes],
  );
  const handleNodeContextMenu = useCallback((e: React.MouseEvent, n: TaskFlowNode) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, kind: "node", id: n.id });
  }, []);
  const handleEdgeContextMenu = useCallback((e: React.MouseEvent, edge: InkFlowEdge) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, kind: "edge", id: edge.id });
  }, []);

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
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).classList.contains("react-flow__pane")) return;
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          setSelectedEdgeId(null);
          setEditingEdgeId(null);
          void addTask({ position: { x: p.x - TASK_W / 2, y: p.y - 40 } });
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
            data-connecting={isConnecting ? "true" : undefined}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onReconnect={handleReconnect}
            onConnectStart={handleConnectStart}
            onConnectEnd={handleConnectEnd}
            onNodeClick={handleNodeClick}
            onNodeDragStop={handleNodeDragStop}
            onNodeContextMenu={handleNodeContextMenu}
            onEdgeContextMenu={handleEdgeContextMenu}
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
          placingShape={placingShape}
          connectMode={connectMode}
          snapToGrid={snapToGrid}
          defaultPathType={defaultPathType}
          getNodeCandidates={getNodeCandidates}
          onFinishDrawShape={handleFinishDrawShape}
          onFreeConnect={handleFreeConnect}
          onCancelMode={handleCancelOverlayMode}
        />

        <ShapeDock
          activeShapeId={placingShape?.id ?? null}
          onSelectShape={handleSelectShape}
          onInsertTask={handleInsertTask}
        />

        <CanvasToolbar
          connectMode={connectMode}
          onConnectMode={handleToggleConnectMode}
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
              setSelectedEdgeId(null);
              setEditingEdgeId(null);
              toast(t("Link removed"));
            }}
            onClose={() => handleSelectEdge(null)}
          />
        )}

        {selectedDiagramNode && (
          <ShapeInspector
            node={selectedDiagramNode}
            onUpdate={handleShapeInspectorUpdate}
            onDuplicate={() => {
              void duplicateNodes([selectedDiagramNode.id]).then((ids) => {
                if (ids[0]) handleOpenNode(ids[0]);
                toast(t("Duplicated"));
              });
            }}
            onDelete={() => {
              void deleteNodes([selectedDiagramNode.id]);
              clearSelection();
              toast(t("Shape deleted"));
            }}
            onClose={clearSelection}
          />
        )}

        {uNodes.length <= 1 && (
          <p className="pointer-events-none absolute inset-x-0 top-16 mx-auto w-fit max-w-[90%] rounded-2xl border border-line bg-paper px-4 py-2 text-center text-sm font-medium text-ink shadow-ink">
            {t("Press + on the Main node to add your first task")}
            <span className="hidden lg:inline">{t(", or double-click anywhere to start a new branch")}</span>.
          </p>
        )}
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />}
    </CanvasActionsContext.Provider>
  );
}
