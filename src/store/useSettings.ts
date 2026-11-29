"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CardShape } from "@/lib/types";
import { detectLang, normalizeLang, type Lang } from "@/lib/i18n";
import { normalizeHighlighter, normalizeTheme, type ThemeId } from "@/lib/themes";

export type CanvasBg = "stars" | "dots" | "grid" | "plain";
export type MotionLevel = "full" | "subtle" | "off";
export type ViewId = "tree" | "list" | "calendar";
/** the shared calendar's view; "auto" = Agenda on phones, Week elsewhere */
export type CalendarViewId = "auto" | "day" | "week" | "agenda";
export interface CalendarFilterSettings {
  /** space ids, or "inbox" for tasks not in a subject/project */
  hiddenSpaces: string[];
  hiddenKinds: ("task" | "class" | "exam" | "google")[];
}

export interface Settings {
  theme: ThemeId;
  /** highlighter color id (see HIGHLIGHTERS) */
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
  calendarView: CalendarViewId;
  calendarFilters: CalendarFilterSettings;
  google: { clientId: string; calendarId: string; autoSync: boolean };
  notionToken: string;
  /** shows Subjects, semesters, classes and exams; off = projects only */
  studentMode: boolean;
  /** UI language */
  language: Lang;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  accent: "yellow",
  canvasBg: "dots",
  defaultShape: "rounded",
  motion: "subtle",
  lockFlow: true,
  use24h: true,
  weekStartsOn: 1,
  dayStart: "08:00",
  dayEnd: "18:00",
  defaultDuration: 60,
  view: "list",
  calendarView: "auto",
  calendarFilters: { hiddenSpaces: [], hiddenKinds: [] },
  google: { clientId: "", calendarId: "primary", autoSync: true },
  notionToken: "",
  studentMode: true,
  language: "en",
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
      reset: () => set({ ...DEFAULT_SETTINGS, google: get().google, notionToken: get().notionToken, language: get().language }),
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
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Settings>;
        return {
          ...current,
          ...p,
          // settings saved by the manga-era app use other theme/accent values
          theme: normalizeTheme(p.theme),
          accent: normalizeHighlighter(p.accent),
          motion: p.motion === "off" ? "off" : "subtle",
          canvasBg: p.canvasBg === "grid" || p.canvasBg === "plain" ? p.canvasBg : "dots",
          calendarView: (["day", "week", "agenda"] as const).find((v) => v === p.calendarView) ?? "auto",
          calendarFilters: {
            hiddenSpaces: Array.isArray(p.calendarFilters?.hiddenSpaces) ? p.calendarFilters.hiddenSpaces : [],
            hiddenKinds: Array.isArray(p.calendarFilters?.hiddenKinds) ? p.calendarFilters.hiddenKinds : [],
          },
          // first visit (or settings from before the language switch): follow the browser
          language: normalizeLang(p.language) ?? detectLang(),
        };
      },
    },
  ),
);

export const getSettings = () => useSettings.getState();
