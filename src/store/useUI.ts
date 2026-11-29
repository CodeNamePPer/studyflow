"use client";

import { create } from "zustand";

export type SettingsTab = "look" | "tasks" | "connections" | "data";

interface UIState {
  quickAddOpen: boolean;
  setQuickAdd: (open: boolean) => void;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
}

export const useUI = create<UIState>((set) => ({
  quickAddOpen: false,
  setQuickAdd: (quickAddOpen) => set({ quickAddOpen }),
  settingsOpen: false,
  settingsTab: "look",
  openSettings: (tab = "look") => set({ settingsOpen: true, settingsTab: tab }),
  closeSettings: () => set({ settingsOpen: false }),
}));
