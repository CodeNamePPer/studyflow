"use client";

import { useEffect } from "react";
import { HIGHLIGHTERS, highlighterValue, normalizeHighlighter, normalizeTheme, resolveMode } from "@/lib/themes";
import { SETTINGS_KEY, useSettings } from "@/store/useSettings";

function apply(theme: string, accent: string, motion: string, language: string) {
  const root = document.documentElement;
  const mode = resolveMode(normalizeTheme(theme));
  root.lang = language === "th" ? "th" : "en";
  root.dataset.theme = mode;
  root.dataset.motion = motion === "off" ? "off" : "subtle";
  root.style.setProperty("--accent", highlighterValue(normalizeHighlighter(accent), mode));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", mode === "dark" ? "#121316" : "#f6f6f4");
}

/** Applies Light/Dark + highlighter color + language to <html> and keeps it in sync with Settings and the OS. */
export function ThemeApplier() {
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const motion = useSettings((s) => s.motion);
  const language = useSettings((s) => s.language);

  useEffect(() => {
    useSettings.persist.rehydrate();
  }, []);

  useEffect(() => {
    apply(theme, accent, motion, language);
    if (normalizeTheme(theme) !== "system") return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply(theme, accent, motion, language);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [theme, accent, motion, language]);

  return null;
}

/** Runs before React hydrates so the first paint already uses the saved mode (no flash). */
export const themeBootScript = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}").state||{};var t=s.theme;var m=t==="dark"||t==="night"?"dark":t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var H=${JSON.stringify(
  Object.fromEntries(HIGHLIGHTERS.map((h) => [h.id, [h.light, h.dark]])),
)};var h=H[s.accent]||H.yellow;var l=s.language==="th"||s.language==="en"?s.language:/^th\\b/i.test(navigator.language)?"th":"en";var r=document.documentElement;r.lang=l;r.dataset.theme=m;r.dataset.motion=s.motion==="off"?"off":"subtle";r.style.setProperty("--accent",m==="dark"?h[1]:h[0]);}catch(e){}})();`;
