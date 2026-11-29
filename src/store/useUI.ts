"use client";

import { create } from "zustand";

export type SettingsTab = "look" | "tasks" | "connections" | "data";
export type SidebarMode = "open" | "rail" | "closed";

interface UIState {
  quickAddOpen: boolean;
  setQuickAdd: (open: boolean) => void;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  sidebarMode: SidebarMode;
  setSidebarMode: (mode: SidebarMode) => void;
  cycleSidebar: () => void;
  mobileSidebarOpen: boolean;
  setMobileSidebar: (open: boolean) => void;
}

export const useUI = create<UIState>((set, get) => ({
  quickAddOpen: false,
  setQuickAdd: (quickAddOpen) => set({ quickAddOpen }),
  settingsOpen: false,
  settingsTab: "look",
  openSettings: (tab = "look") => set({ settingsOpen: true, settingsTab: tab }),
  closeSettings: () => set({ settingsOpen: false }),
  sidebarMode: "open",
  setSidebarMode: (sidebarMode) => set({ sidebarMode }),
  cycleSidebar: () => {
    const cur = get().sidebarMode;
    set({ sidebarMode: cur === "open" ? "rail" : cur === "rail" ? "closed" : "open" });
  },
  mobileSidebarOpen: false,
  setMobileSidebar: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
}));
