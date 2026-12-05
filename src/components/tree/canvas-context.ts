"use client";

import { createContext, useContext } from "react";
import type { TaskEdge } from "@/lib/types";

export type EdgePatch = Partial<Omit<TaskEdge, "id" | "universeId" | "source" | "target" | "createdAt">>;

/** Stable action callbacks only — never holds reactive state so memoized nodes & edges don't re-render. */
export interface CanvasActions {
  addChild: (parentId: string) => void;
  open: (nodeId: string) => void;
  setEditingEdgeId: (id: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
  updateEdge: (id: string, patch: EdgePatch) => void;
}

export const CanvasActionsContext = createContext<CanvasActions>({
  addChild: () => {},
  open: () => {},
  setEditingEdgeId: () => {},
  selectEdge: () => {},
  updateEdge: () => {},
});

export const useCanvasActions = () => useContext(CanvasActionsContext);
