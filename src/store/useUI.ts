"use client";

import { create } from "zustand";

export type SettingsTab = "look" | "tasks" | "connections" | "data";

interface UIState {
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
}

export const useUI = create<UIState>((set) => ({
  settingsOpen: false,
  settingsTab: "look",
  openSettings: (tab = "look") => set({ settingsOpen: true, settingsTab: tab }),
  closeSettings: () => set({ settingsOpen: false }),
}));
