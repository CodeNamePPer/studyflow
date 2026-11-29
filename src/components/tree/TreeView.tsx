"use client";

import {
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type OnEdgesChange,
  type OnNodesChange,
} from "@xyflow/react";
import "@xyflow/react/style.css";
import { ChevronsDownUp, ChevronsUpDown, FileText, Plus, Trash2, Unlink } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useIsDesktop } from "@/lib/hooks";
import { childIds, computeHidden, progressOf } from "@/lib/task-logic";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { CanvasActionsContext, type CanvasActions } from "./canvas-context";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { edgeTypes, type EdgeState, type InkFlowEdge } from "./InkEdge";
import { nodeTypes, TASK_W, type TaskFlowNode } from "./nodes";
import type { WorkspaceApi } from "./Workspace";
import { useT } from "@/lib/i18n/useT";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

type Menu = { x: number; y: number; kind: "node" | "edge"; id: string } | null;

export function TreeView({ api }: { api: WorkspaceApi }) {
  const t = useT();
  const { universe, nodes: uNodes, edges: uEdges, blocked, matches, selectedId, open, addTask, requestDelete } = api;
  const rf = useReactFlow<TaskFlowNode, InkFlowEdge>();
  const isDesktop = useIsDesktop();
  const defaultShape = useSettings((s) => s.defaultShape);
  const canvasBg = useSettings((s) => s.canvasBg);
  const { updateNode, moveNodes, connect, deleteEdges } = useUniverseStore.getState();
  const [menu, setMenu] = useState<Menu>(null);

  const byId = useMemo(() => new Map(uNodes.map((n) => [n.id, n])), [uNodes]);
  const { hidden, hiddenCount } = useMemo(() => computeHidden(uNodes, uEdges), [uNodes, uEdges]);
  const progress = useMemo(() => progressOf(uNodes), [uNodes]);

  /* ---------- store -> React Flow ---------- */

  const desiredNodes = useMemo<TaskFlowNode[]>(
    () =>
      uNodes
        .filter((n) => !hidden.has(n.id))
        .map((n) => ({
          id: n.id,
          type: n.kind,
          position: n.position,
          deletable: false,
          selected: n.id === selectedId,
          data: {
            node: n,
            hiddenCount: hiddenCount.get(n.id) ?? 0,
            dimmed: !matches(n),
            blocked: blocked.has(n.id),
            shape: n.shape ?? defaultShape,
            ...(n.kind === "main" ? { progress } : {}),
          },
        })),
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
            e.kind === "group"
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
            type: "ink",
            deletable: false,
            data: { state, dimmed: !!(s && tgt) && (!matches(s) || !matches(tgt)) },
          };
        }),
    [uEdges, hidden, byId, matches, blocked],
  );

  // React Flow keeps its own copy (measured size, drag position); merge store data into it.
  const [nodes, setNodes] = useState<TaskFlowNode[]>(desiredNodes);
  const [edges, setEdges] = useState<InkFlowEdge[]>(desiredEdges);
  const hydratedRef = useRef(uNodes.length > 0);
  const knownIdsRef = useRef(new Set(uNodes.map((n) => n.id)));
  useEffect(() => {
    const wasHydrated = hydratedRef.current;
    const prevKnown = knownIdsRef.current;
    const newlyCreated = wasHydrated ? new Set(uNodes.filter((n) => !prevKnown.has(n.id)).map((n) => n.id)) : new Set<string>();
    knownIdsRef.current = new Set(uNodes.map((n) => n.id));
    if (uNodes.length > 0) hydratedRef.current = true;

    setNodes((prev) => {
      const old = new Map(prev.map((p) => [p.id, p]));
      return desiredNodes.map((d) => {
        const p = old.get(d.id);
        return p
          ? { ...p, ...d, position: p.dragging ? p.position : d.position, data: { ...d.data, fresh: p.data.fresh } }
          : { ...d, data: { ...d.data, fresh: newlyCreated.has(d.id) } };
      });
    });
  }, [desiredNodes, uNodes]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing an external store into React Flow state
    setEdges((prev) => {
      const old = new Map(prev.map((p) => [p.id, p]));
      return desiredEdges.map((d) => ({ ...old.get(d.id), ...d }));
    });
  }, [desiredEdges]);

  const onNodesChange: OnNodesChange<TaskFlowNode> = useCallback((c) => setNodes((n) => c.applyTo(n)), []);
  const onEdgesChange: OnEdgesChange<InkFlowEdge> = useCallback((c) => setEdges((e) => c.applyTo(e)), []);

  /* ---------- actions ---------- */

  const addChild = useCallback(
    async (parentId: string) => {
      const parent = byId.get(parentId);
      if (parent?.collapsed) await updateNode(parent.id, { collapsed: false });
      const id = await addTask({ parentId });
      const n = useUniverseStore.getState().nodes[id];
      if (n) setTimeout(() => rf.setCenter(n.position.x + TASK_W / 2, n.position.y + 60, { zoom: rf.getZoom(), duration: 550 }), 60);
    },
    [byId, updateNode, addTask, rf],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (c.source && c.target) connect(universe.id, c.source, c.target);
    },
    [connect, universe.id],
  );

  // keyboard delete (React Flow's own delete is off so we can confirm first)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;
      const selNodes = nodes.filter((n) => n.selected).map((n) => n.id);
      const selEdges = edges.filter((x) => x.selected).map((x) => x.id);
      if (selNodes.length) requestDelete(selNodes);
      else if (selEdges.length) {
        deleteEdges(selEdges);
        toast(selEdges.length > 1 ? t("Links removed") : t("Link removed"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nodes, edges, requestDelete, deleteEdges, t]);

  const actions = useMemo<CanvasActions>(() => ({ addChild, open }), [addChild, open]);

  const menuItems: MenuItem[] = useMemo(() => {
    if (!menu) return [];
    if (menu.kind === "edge")
      return [
        {
          label: t("Remove link"),
          icon: <Unlink size={16} />,
          danger: true,
          onSelect: () => {
            deleteEdges([menu.id]);
            toast(t("Link removed"));
          },
        },
      ];
    const n = byId.get(menu.id);
    if (!n) return [];
    const hasKids = childIds(n.id, uEdges).length > 0;
    const items: MenuItem[] = [
      { label: t("Open page"), icon: <FileText size={16} />, onSelect: () => open(n.id) },
      { label: t("Add next task"), icon: <Plus size={16} />, onSelect: () => addChild(n.id) },
    ];
    if (hasKids)
      items.push({
        label: n.collapsed ? t("Expand branch") : t("Collapse branch"),
        icon: n.collapsed ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />,
        onSelect: () => updateNode(n.id, { collapsed: !n.collapsed }),
      });
    if (n.kind !== "main")
      items.push({ label: t("Delete task"), icon: <Trash2 size={16} />, danger: true, onSelect: () => requestDelete([n.id]) });
    return items;
  }, [menu, byId, uEdges, deleteEdges, open, addChild, updateNode, requestDelete, t]);

  return (
    <CanvasActionsContext.Provider value={actions}>
      <div
        className="canvas-bg absolute inset-0"
        data-bg={canvasBg}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).classList.contains("react-flow__pane")) return;
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          addTask({ position: { x: p.x - TASK_W / 2, y: p.y - 40 } });
        }}
      >
        <ReactFlow<TaskFlowNode, InkFlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, n) => {
            setMenu(null);
            open(n.id);
          }}
          onNodeDragStop={(_, __, dragged) =>
            moveNodes(dragged.map((d) => ({ id: d.id, position: { x: Math.round(d.position.x), y: Math.round(d.position.y) } })))
          }
          onNodeContextMenu={(e, n) => {
            e.preventDefault();
            setMenu({ x: e.clientX, y: e.clientY, kind: "node", id: n.id });
          }}
          onEdgeContextMenu={(e, edge) => {
            e.preventDefault();
            setMenu({ x: e.clientX, y: e.clientY, kind: "edge", id: edge.id });
          }}
          onEdgeClick={(e, edge) => setMenu({ x: e.clientX, y: e.clientY, kind: "edge", id: edge.id })}
          onPaneClick={() => setMenu(null)}
          deleteKeyCode={null}
          zoomOnDoubleClick={false}
          minZoom={0.15}
          maxZoom={2}
          fitView
          fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
          proOptions={{ hideAttribution: true }}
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
              nodeColor={(n) => {
                const d = (n as TaskFlowNode).data;
                return n.type === "main"
                  ? "var(--accent)"
                  : d.node.status === "done"
                    ? "var(--done)"
                    : d.blocked
                      ? "var(--tone-dark)"
                      : "var(--paper)";
              }}
              nodeStrokeColor="var(--ink)"
              nodeStrokeWidth={6}
            />
          )}
        </ReactFlow>

        {uNodes.length <= 1 && (
          <p className="pointer-events-none absolute inset-x-0 top-6 mx-auto w-fit max-w-[90%] rounded-2xl border border-line bg-paper px-4 py-2 text-center text-sm font-medium text-ink shadow-ink">
            {t("Press + on the Main node to add your first task")}
            <span className="hidden lg:inline">{t(", or double-click anywhere to start a new branch")}</span>.
          </p>
        )}
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />}
    </CanvasActionsContext.Provider>
  );
}
