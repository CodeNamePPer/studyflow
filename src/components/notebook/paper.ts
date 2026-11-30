import type { CSSProperties } from "react";
import type { PaperColor, PaperTemplate } from "@/lib/types";

interface PaperPalette {
  bg: string;
  rule: string;
  margin: string;
  grid: string;
  dot: string;
}

const PALETTES: Record<PaperColor, PaperPalette> = {
  white: { bg: "#ffffff", rule: "#8fa6c4", margin: "rgba(225, 112, 112, 0.42)", grid: "#9fb3cc", dot: "#6e84a3" },
  cream: { bg: "#fbf6e8", rule: "#b5a585", margin: "rgba(214, 105, 105, 0.40)", grid: "#c2b497", dot: "#8a7b5e" },
  yellow: { bg: "#fef6c7", rule: "#bfa664", margin: "rgba(214, 95, 95, 0.42)", grid: "#c9b274", dot: "#8c763e" },
  sky: { bg: "#eef5ff", rule: "#88a6d4", margin: "rgba(215, 105, 105, 0.40)", grid: "#98b4de", dot: "#5c7ba6" },
  dark: { bg: "#1c222d", rule: "#3d4a61", margin: "rgba(239, 107, 107, 0.40)", grid: "#364257", dot: "#6b7c96" },
};

/** The paper's colours (export draws the same paper as the screen). */
export const paperPalette = (paperColor: PaperColor = "white"): PaperPalette => PALETTES[paperColor] ?? PALETTES.white;

/**
 * Paper patterns as CSS backgrounds, scaled to native screen CSS pixels when `scale` is given
 * so 1px grid/rule lines stay crisp instead of blurred by a CSS scale transform.
 */
export function paperStyle(template: PaperTemplate, scale = 1, paperColor: PaperColor = "white"): CSSProperties {
  const p = PALETTES[paperColor] ?? PALETTES.white;
  switch (template) {
    case "lined": {
      const step = 28 * scale;
      const top = 44 * scale;
      const mx = 56 * scale;
      return {
        backgroundColor: p.bg,
        backgroundImage: `linear-gradient(to right, transparent ${mx - 1}px, ${p.margin} ${mx - 1}px, ${p.margin} ${mx}px, transparent ${mx}px), linear-gradient(to bottom, transparent ${step - 1}px, ${p.rule} ${step - 1}px, ${p.rule} ${step}px)`,
        backgroundSize: `100% 100%, 100% ${step}px`,
        backgroundPosition: `0 0, 0 ${top}px`,
        backgroundRepeat: "no-repeat, repeat-y",
      };
    }
    case "grid": {
      const step = 20 * scale;
      return {
        backgroundColor: p.bg,
        backgroundImage: `linear-gradient(to right, ${p.grid} 1px, transparent 1px), linear-gradient(to bottom, ${p.grid} 1px, transparent 1px)`,
        backgroundSize: `${step}px ${step}px`,
        backgroundPosition: "-0.5px -0.5px",
      };
    }
    case "dotted": {
      const step = 20 * scale;
      const r = Math.max(1.1, 1.15 * scale);
      return {
        backgroundColor: p.bg,
        backgroundImage: `radial-gradient(circle, ${p.dot} ${r}px, transparent ${r + 0.4}px)`,
        backgroundSize: `${step}px ${step}px`,
        backgroundPosition: `${step / 2}px ${step / 2}px`,
      };
    }
    default:
      return { backgroundColor: p.bg };
  }
}

/** High-clarity miniature preview style for template picker cards and icons (even on small screens). */
export function paperPreviewStyle(template: PaperTemplate, paperColor: PaperColor = "white"): CSSProperties {
  const p = PALETTES[paperColor] ?? PALETTES.white;
  switch (template) {
    case "lined":
      return {
        backgroundColor: p.bg,
        backgroundImage: `linear-gradient(to right, transparent 16px, ${p.margin} 16px, ${p.margin} 17px, transparent 17px), linear-gradient(to bottom, transparent 11px, ${p.rule} 11px, ${p.rule} 12px)`,
        backgroundSize: "100% 100%, 100% 12px",
        backgroundPosition: "0 0, 0 6px",
        backgroundRepeat: "no-repeat, repeat-y",
      };
    case "grid":
      return {
        backgroundColor: p.bg,
        backgroundImage: `linear-gradient(to right, ${p.grid} 1px, transparent 1px), linear-gradient(to bottom, ${p.grid} 1px, transparent 1px)`,
        backgroundSize: "11px 11px",
        backgroundPosition: "0 0",
      };
    case "dotted":
      return {
        backgroundColor: p.bg,
        backgroundImage: `radial-gradient(circle, ${p.dot} 1.35px, transparent 1.7px)`,
        backgroundSize: "11px 11px",
        backgroundPosition: "5px 5px",
      };
    default:
      return { backgroundColor: p.bg };
  }
}
