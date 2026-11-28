export type ThemeId = "manga" | "night" | "sakura" | "matcha";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  hint: string;
  vars: {
    ink: string;
    paper: string;
    tone: string;
    toneDark: string;
    done: string;
    canvas: string;
    canvasDot: string;
  };
  accent: string;
}

/** Each theme is a full palette; the accent color can be overridden on top. */
export const THEMES: ThemeDef[] = [
  {
    id: "manga",
    name: "Manga",
    hint: "Black ink, white paper, a starry night canvas",
    vars: { ink: "#000000", paper: "#ffffff", tone: "#c9cad3", toneDark: "#8b8d99", done: "#ffd23f", canvas: "#16173d", canvasDot: "rgb(255 255 255 / 0.55)" },
    accent: "#ff2e4d",
  },
  {
    id: "night",
    name: "Night",
    hint: "Dark panels with chalk-white lines",
    vars: { ink: "#ecebff", paper: "#1e1c36", tone: "#35335c", toneDark: "#7a77a8", done: "#7ee0b5", canvas: "#0c0b1a", canvasDot: "rgb(236 235 255 / 0.35)" },
    accent: "#ff7ab6",
  },
  {
    id: "sakura",
    name: "Sakura",
    hint: "Soft pink paper, plum ink",
    vars: { ink: "#3b1f3a", paper: "#fff8fb", tone: "#f1d9e4", toneDark: "#c49bb0", done: "#ffd66b", canvas: "#ffe1ec", canvasDot: "rgb(59 31 58 / 0.18)" },
    accent: "#ff4f87",
  },
  {
    id: "matcha",
    name: "Matcha",
    hint: "Calm green tea and cream",
    vars: { ink: "#1f2a1f", paper: "#fbfbf3", tone: "#dfe6d5", toneDark: "#98a68d", done: "#f6cf5a", canvas: "#e4ecd9", canvasDot: "rgb(31 42 31 / 0.16)" },
    accent: "#3f8f5b",
  },
];

export const ACCENTS = ["#ff2e4d", "#ff7a1a", "#f5b800", "#22b573", "#1e9bff", "#6c5cff", "#ff4fb3", "#111111"];

export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** CSS custom properties for a theme + accent, applied on <html>. */
export function themeCss(id: string, accent: string) {
  const t = themeById(id);
  return {
    "--ink": t.vars.ink,
    "--paper": t.vars.paper,
    "--tone": t.vars.tone,
    "--tone-dark": t.vars.toneDark,
    "--done": t.vars.done,
    "--canvas": t.vars.canvas,
    "--canvas-dot": t.vars.canvasDot,
    "--accent": accent || t.accent,
  } as Record<string, string>;
}
