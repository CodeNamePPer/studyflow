"use client";

import { useEffect } from "react";
import { themeById, themeCss } from "@/lib/themes";
import { SETTINGS_KEY, useSettings } from "@/store/useSettings";

/** Black or white text, whichever reads better on the accent color. */
export function onColor(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? "#000000" : "#ffffff";
}

function apply(theme: string, accent: string, motion: string) {
  const root = document.documentElement;
  const vars = themeCss(theme, accent);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.style.setProperty("--on-accent", onColor(vars["--accent"]));
  root.dataset.theme = themeById(theme).id;
  root.dataset.motion = motion;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--canvas"]);
}

/** Applies the saved theme to <html> and keeps it in sync with Settings. */
export function ThemeApplier() {
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const motion = useSettings((s) => s.motion);

  useEffect(() => {
    useSettings.persist.rehydrate();
  }, []);

  useEffect(() => {
    apply(theme, accent, motion);
  }, [theme, accent, motion]);

  return null;
}

/**
 * Runs before React hydrates so the first paint already uses the saved theme.
 * Kept tiny and dependency-free; mirrors apply() above.
 */
export const themeBootScript = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}").state||{};var T=${JSON.stringify(
  Object.fromEntries(
    ["manga", "night", "sakura", "matcha"].map((id) => [id, themeCss(id, "")]),
  ),
)};var v=T[s.theme]||T.manga;var r=document.documentElement;for(var k in v)r.style.setProperty(k,v[k]);if(s.accent)r.style.setProperty("--accent",s.accent);r.dataset.theme=T[s.theme]?s.theme:"manga";r.dataset.motion=s.motion||"subtle";}catch(e){}})();`;
