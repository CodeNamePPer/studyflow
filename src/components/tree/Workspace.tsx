"use client";

import { useReactFlow } from "@xyflow/react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useMemo, useState } from "react";
import { UniverseDialog } from "@/components/gallery/UniverseDialog";
import { NodePanel } from "@/components/panel/NodePanel";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { getShapeSpec } from "@/lib/diagram/palette";
import { blockedSet, computeHidden, isDiagramNode, progressOf } from "@/lib/task-logic";
import type { TaskNode, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { CalendarView } from "@/components/views/CalendarView";
import { ListView } from "@/components/views/ListView";
import { StatusBurst } from "./StatusBurst";
import { BottomBar, TopBar, type StatusFilter } from "./TopBar";
import { TASK_W } from "./nodes";
import { TreeView } from "./TreeView";
import { useT } from "@/lib/i18n/useT";

export interface WorkspaceApi {
  universe: Universe;
  nodes: TaskNode[];
  edges: ReturnType<typeof useUniverseStore.getState>["edges"][string][];
  blocked: Set<string>;
  matches: (n: TaskNode) => boolean;
  selectedId: string | null;
  open: (id: string) => void;
  clearSelection: () => void;
  addTask: (opts?: { parentId?: string; position?: { x: number; y: number }; patch?: Partial<TaskNode> }) => Promise<string>;
  requestDelete: (ids: string[]) => void;
}

export function Workspace({ universe }: { universe: Universe }) {
  const t = useT();
  const rf = useReactFlow();
  const view = useSettings((s) => s.view);
  const setSettings = useSettings((s) => s.set);
  const lockFlow = useSettings((s) => s.lockFlow);
  const openSettings = useUI((s) => s.openSettings);

  const allNodes = useUniverseStore((s) => s.nodes);
  const allEdges = useUniverseStore((s) => s.edges);
  const { createNode, deleteNodes, updateUniverse } = useUniverseStore.getState();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newNodeId, setNewNodeId] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [editingUniverse, setEditingUniverse] = useState(false);

  const nodes = useMemo(() => Object.values(allNodes).filter((n) => n.universeId === universe.id), [allNodes, universe.id]);
  const edges = useMemo(() => Object.values(allEdges).filter((e) => e.universeId === universe.id), [allEdges, universe.id]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const blocked = useMemo(() => (lockFlow ? blockedSet(nodes, edges) : new Set<string>()), [nodes, edges, lockFlow]);
  const progress = useMemo(() => progressOf(nodes), [nodes]);

  const q = search.trim().toLowerCase();
  const matches = useCallback(
    (n: TaskNode) => {
      if (n.kind === "main") return true;
      if (isDiagramNode(n)) {
        if (filter !== "all") return false;
        if (!q) return true;
        return n.title.toLowerCase().includes(q) || (n.diagram?.subtitle ?? "").toLowerCase().includes(q);
      }
      return (filter === "all" || n.status === filter) && (!q || n.title.toLowerCase().includes(q));
    },
    [filter, q],
  );

  const open = useCallback((id: string) => setSelectedId(id), []);
  const clearSelection = useCallback(() => setSelectedId(null), []);

  const addTask: WorkspaceApi["addTask"] = useCallback(
    async (opts = {}) => {
      const id = await createNode(universe.id, opts);
      setNewNodeId(id);
      setSelectedId(id);
      return id;
    },
    [createNode, universe.id],
  );

  const requestDelete = useCallback(
    (ids: string[]) => {
      const deletable = ids.filter((id) => byId.get(id)?.kind !== "main");
      if (!deletable.length) return toast(t("The Main node can’t be deleted. Delete the project from the Projects page instead."));
      setConfirmDelete(deletable);
    },
    [byId, t],
  );

  const onAdd = useCallback(() => {
    const selected = selectedId ? byId.get(selectedId) : undefined;
    if (view === "tree" && selected && !isDiagramNode(selected)) return addTask({ parentId: selected.id });
    if (view === "tree") {
      const p = rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
      return addTask({ position: { x: p.x - TASK_W / 2, y: p.y - 40 } });
    }
    return addTask();
  }, [view, selectedId, byId, addTask, rf]);

  const onSearchSubmit = useCallback(() => {
    const { hidden } = computeHidden(nodes, edges);
    const hit =
      nodes.find((n) => n.kind === "task" && !hidden.has(n.id) && matches(n)) ??
      (view === "tree" ? nodes.find((n) => isDiagramNode(n) && !hidden.has(n.id) && matches(n)) : undefined);
    if (!hit) return toast(t("No task matches that search."));
    if (view === "tree") {
      const w = isDiagramNode(hit)
        ? (hit.diagram?.width ?? getShapeSpec(hit.kind === "shape" ? hit.diagram?.shapeType : hit.kind).defaultWidth)
        : TASK_W;
      const h = isDiagramNode(hit)
        ? (hit.diagram?.height ?? getShapeSpec(hit.kind === "shape" ? hit.diagram?.shapeType : hit.kind).defaultHeight)
        : 100;
      rf.setCenter(hit.position.x + w / 2, hit.position.y + h / 2, { zoom: Math.max(rf.getZoom(), 0.85), duration: 550 });
    }
    setSelectedId(hit.id);
  }, [nodes, edges, matches, rf, view, t]);

  const selectedNode = selectedId ? byId.get(selectedId) : undefined;
  const panelNode = selectedNode && (selectedNode.kind === "main" || selectedNode.kind === "task") ? selectedNode : undefined;

  const api: WorkspaceApi = { universe, nodes, edges, blocked, matches, selectedId, open, clearSelection, addTask, requestDelete };

  const toolbar = {
    universe,
    progress,
    view,
    onView: (v: typeof view) => setSettings({ view: v }),
    search,
    onSearch: setSearch,
    onSearchSubmit,
    filter,
    onFilter: setFilter,
    onAdd,
    onFit: () => rf.fitView({ padding: 0.2, duration: 550 }),
    onEditUniverse: () => setEditingUniverse(true),
    onSettings: () => openSettings(),
  };

  return (
    <>
      <div className="flex h-dvh flex-col overflow-hidden bg-paper">
        <TopBar {...toolbar} />
        <div className="relative flex min-h-0 flex-1">
          <div className="relative min-w-0 flex-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                className="absolute inset-0 h-full w-full"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {view === "tree" && <TreeView api={api} />}
                {view === "list" && <ListView api={api} />}
                {view === "calendar" && <CalendarView api={api} />}
              </motion.div>
            </AnimatePresence>
            <BottomBar {...toolbar} />
          </div>

          <div className="pointer-events-none absolute inset-y-0 right-0 z-30 flex">
            <AnimatePresence>
              {panelNode && (
                <NodePanel
                  node={panelNode}
                  universe={universe}
                  blocked={blocked.has(panelNode.id)}
                  autoFocusTitle={panelNode.id === newNodeId}
                  onClose={() => setSelectedId(null)}
                  onOpen={open}
                  onDelete={() => requestDelete([panelNode.id])}
                  onAddChild={() => addTask({ parentId: panelNode.id })}
                />
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title={confirmDelete && confirmDelete.length > 1 ? t("Delete {n} tasks?", { n: confirmDelete.length }) : t("Delete task?")}
        message={
          confirmDelete?.length === 1
            ? t("“{title}” and its notes will be deleted, along with its links.", { title: byId.get(confirmDelete[0])?.title ?? "" })
            : t("These tasks and their notes will be deleted, along with their links.")
        }
        confirmLabel={t("Delete")}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          if (selectedId && confirmDelete.includes(selectedId)) setSelectedId(null);
          await deleteNodes(confirmDelete);
          toast(confirmDelete.length > 1 ? t("Tasks deleted") : t("Task deleted"));
        }}
      />

      <UniverseDialog
        open={editingUniverse}
        initial={universe}
        onClose={() => setEditingUniverse(false)}
        onSave={(draft) => {
          updateUniverse(universe.id, draft);
          toast(t("Universe saved"), "success");
        }}
      />

      <StatusBurst />
    </>
  );
}
