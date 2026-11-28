"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CardShape } from "@/lib/types";
import type { ThemeId } from "@/lib/themes";

export type CanvasBg = "stars" | "dots" | "grid" | "plain";
export type MotionLevel = "full" | "subtle" | "off";
export type ViewId = "tree" | "list" | "calendar";

export interface Settings {
  theme: ThemeId;
  /** "" = theme default */
  accent: string;
  canvasBg: CanvasBg;
  defaultShape: CardShape;
  motion: MotionLevel;
  /** tasks wait for the tasks before them */
  lockFlow: boolean;
  use24h: boolean;
  weekStartsOn: 0 | 1;
  /** working hours, highlighted in the calendar */
  dayStart: string;
  dayEnd: string;
  defaultDuration: number;
  view: ViewId;
  google: { clientId: string; calendarId: string; autoSync: boolean };
  notionToken: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "manga",
  accent: "",
  canvasBg: "stars",
  defaultShape: "rounded",
  motion: "subtle",
  lockFlow: true,
  use24h: true,
  weekStartsOn: 1,
  dayStart: "08:00",
  dayEnd: "18:00",
  defaultDuration: 60,
  view: "tree",
  google: { clientId: "", calendarId: "primary", autoSync: true },
  notionToken: "",
};

export const SETTINGS_KEY = "todo-universe:settings";

interface SettingsState extends Settings {
  set: (patch: Partial<Settings>) => void;
  setGoogle: (patch: Partial<Settings["google"]>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(patch),
      setGoogle: (patch) => set({ google: { ...get().google, ...patch } }),
      reset: () => set({ ...DEFAULT_SETTINGS, google: get().google, notionToken: get().notionToken }),
    }),
    {
      name: SETTINGS_KEY,
      version: 1,
      // rehydrated in <ThemeApplier/> after mount, so server and first client render match
      skipHydration: true,
      partialize: (state): Settings => {
        const out = { ...state } as Partial<SettingsState>;
        delete out.set;
        delete out.setGoogle;
        delete out.reset;
        return out as Settings;
      },
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<Settings>) }),
    },
  ),
);

export const getSettings = () => useSettings.getState();
