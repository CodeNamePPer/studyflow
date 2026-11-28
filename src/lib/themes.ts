export type ThemeId = "light" | "dark" | "system";

export const THEMES: { id: ThemeId; name: string }[] = [
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
  { id: "system", name: "Match device" },
];

/** Highlighter colors. Each has a light-mode and a dark-mode tint. */
export const HIGHLIGHTERS: { id: string; name: string; light: string; dark: string }[] = [
  { id: "yellow", name: "Yellow", light: "#f5cc2e", dark: "#e2bc2a" },
  { id: "green", name: "Green", light: "#8fdc6a", dark: "#79c257" },
  { id: "pink", name: "Pink", light: "#ff9ec7", dark: "#e486ae" },
  { id: "blue", name: "Blue", light: "#8cc8ff", dark: "#73afe8" },
  { id: "orange", name: "Orange", light: "#ffb26b", dark: "#e89a52" },
];

/** Subject / project colors: used as dots and thin bars, never as full backgrounds. */
export const SPACE_COLORS = [
  "#e5484d", "#f76b15", "#e2a336", "#46a758", "#12a594",
  "#0090ff", "#3e63dd", "#8e4ec6", "#d6409f", "#6e6e73",
];

/** Older settings stored manga theme names; map them onto the new modes. */
export function normalizeTheme(id: string | undefined): ThemeId {
  if (id === "light" || id === "dark" || id === "system") return id;
  return id === "night" ? "dark" : "light";
}

export function normalizeHighlighter(id: string | undefined) {
  return HIGHLIGHTERS.find((h) => h.id === id)?.id ?? "yellow";
}

export function resolveMode(theme: ThemeId): "light" | "dark" {
  if (theme !== "system") return theme;
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function highlighterValue(id: string, mode: "light" | "dark") {
  const h = HIGHLIGHTERS.find((x) => x.id === id) ?? HIGHLIGHTERS[0];
  return mode === "dark" ? h.dark : h.light;
}
