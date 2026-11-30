"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CardShape } from "@/lib/types";
import { detectLang, normalizeLang, type Lang } from "@/lib/i18n";
import type { TextSize } from "@/lib/ink/items";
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
  /** Notion integration secret: kept for this browser session only (sessionStorage), never in localStorage */
  notionToken: string;
  /** shows Subjects, semesters, classes and exams; off = projects only */
  studentMode: boolean;
  /** UI language */
  language: Lang;
  /** notebooks: the last tool and its options */
  ink: InkSettings;
  /** notebooks: a finger draws too (off = fingers only scroll and zoom; the pen always draws) */
  inkFingerDraws: boolean;
}

export type InkToolId = "pen" | "highlighter" | "text" | "eraser" | "lasso";
export interface InkSettings {
  tool: InkToolId;
  penColor: string;
  /** points */
  penSize: number;
  highlighterColor: string;
  highlighterSize: number;
  /** stroke = wipes whole lines; partial = rubs out only what it touches */
  eraser: "stroke" | "partial";
  eraserSize: number;
  /** draw and hold at the end of a stroke → it snaps to a line, rectangle, ellipse… */
  shapes: boolean;
  textColor: string;
  textSize: TextSize;
}

export const PEN_COLORS = ["#0f172a", "#ffffff", "#2563eb", "#dc2626", "#16a34a", "#9333ea", "#ea580c"];
export const HIGHLIGHTER_COLORS = ["#facc15", "#4ade80", "#f472b6", "#60a5fa"];
export const PEN_SIZES = [1.8, 2.8, 4.5];
export const HIGHLIGHTER_SIZES = [10, 16, 24];
export const ERASER_SIZES = [6, 14, 28];

export const DEFAULT_INK: InkSettings = {
  tool: "pen",
  penColor: PEN_COLORS[0],
  penSize: PEN_SIZES[1],
  highlighterColor: HIGHLIGHTER_COLORS[0],
  highlighterSize: HIGHLIGHTER_SIZES[1],
  eraser: "stroke",
  eraserSize: ERASER_SIZES[1],
  shapes: true,
  textColor: PEN_COLORS[0],
  textSize: "m",
};

const HEX = /^#[0-9a-f]{6}$/i;
function normalizeInk(raw: unknown): InkSettings {
  const p = (raw ?? {}) as Partial<InkSettings>;
  const pick = (v: unknown, list: number[], fallback: number) => (typeof v === "number" && list.includes(v) ? v : fallback);
  const rawPenColor = typeof p.penColor === "string" && HEX.test(p.penColor) ? p.penColor : DEFAULT_INK.penColor;
  const rawTextColor = typeof p.textColor === "string" && HEX.test(p.textColor) ? p.textColor : DEFAULT_INK.textColor;
  return {
    tool: (["pen", "highlighter", "text", "eraser", "lasso"] as const).find((t) => t === p.tool) ?? "pen",
    penColor: rawPenColor.toLowerCase() === "#1f2937" ? PEN_COLORS[0] : rawPenColor,
    penSize: pick(p.penSize, PEN_SIZES, DEFAULT_INK.penSize),
    highlighterColor: typeof p.highlighterColor === "string" && HEX.test(p.highlighterColor) ? p.highlighterColor : DEFAULT_INK.highlighterColor,
    highlighterSize: pick(p.highlighterSize, HIGHLIGHTER_SIZES, DEFAULT_INK.highlighterSize),
    eraser: p.eraser === "partial" ? "partial" : "stroke",
    eraserSize: pick(p.eraserSize, ERASER_SIZES, DEFAULT_INK.eraserSize),
    shapes: p.shapes !== false,
    textColor: rawTextColor,
    textSize: p.textSize === "s" || p.textSize === "l" ? p.textSize : "m",
  };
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
  ink: DEFAULT_INK,
  inkFingerDraws: false,
};

export const SETTINGS_KEY = "todo-universe:settings";
const NOTION_TOKEN_KEY = "todo-universe:notion-token";

function sessionToken(): string {
  try {
    return sessionStorage.getItem(NOTION_TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveSessionToken(token: string) {
  try {
    if (token) sessionStorage.setItem(NOTION_TOKEN_KEY, token);
    else sessionStorage.removeItem(NOTION_TOKEN_KEY);
  } catch {
    /* storage blocked: the token lives in memory until the tab closes */
  }
}

/** Older versions saved the Notion secret with the other settings in localStorage: take it out of there. */
function dropLegacyToken() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { state?: Record<string, unknown> };
    if (saved.state && "notionToken" in saved.state) {
      delete saved.state.notionToken;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved));
    }
  } catch {
    /* unreadable settings are replaced on the next save */
  }
}

interface SettingsState extends Settings {
  set: (patch: Partial<Settings>) => void;
  setGoogle: (patch: Partial<Settings["google"]>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => {
        if (patch.notionToken !== undefined) saveSessionToken(patch.notionToken);
        set(patch);
      },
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
        delete out.notionToken;
        return out as Settings;
      },
      merge: (persisted, current) => {
        const { notionToken: legacyToken, ...p } = (persisted ?? {}) as Partial<Settings>;
        if (typeof legacyToken === "string") {
          if (legacyToken && !sessionToken()) saveSessionToken(legacyToken);
          dropLegacyToken();
        }
        return {
          ...current,
          ...p,
          notionToken: sessionToken(),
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
          ink: normalizeInk(p.ink),
          inkFingerDraws: p.inkFingerDraws === true,
        };
      },
    },
  ),
);

export const getSettings = () => useSettings.getState();
