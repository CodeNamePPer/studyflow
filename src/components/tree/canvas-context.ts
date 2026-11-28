"use client";

import { createContext, useContext } from "react";

export interface CanvasActions {
  addChild: (parentId: string) => void;
  open: (nodeId: string) => void;
}

export const CanvasActionsContext = createContext<CanvasActions>({
  addChild: () => {},
  open: () => {},
});

export const useCanvasActions = () => useContext(CanvasActionsContext);
