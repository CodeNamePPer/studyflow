import type { CSSProperties } from "react";
import type { PaperTemplate } from "@/lib/types";

/**
 * Paper patterns as CSS backgrounds, scaled to native screen CSS pixels when `scale` is given
 * so 1px grid/rule lines stay crisp instead of blurred by a CSS scale transform.
 */
export function paperStyle(template: PaperTemplate, scale = 1): CSSProperties {
  const rule = "#8fa6c4";
  const margin = "rgba(225, 112, 112, 0.42)";
  const grid = "#9fb3cc";
  const dot = "#6e84a3";
  switch (template) {
    case "lined": {
      const step = 28 * scale;
      const top = 44 * scale;
      const mx = 56 * scale;
      return {
        backgroundColor: "#fff",
        backgroundImage: `linear-gradient(to right, transparent ${mx - 1}px, ${margin} ${mx - 1}px, ${margin} ${mx}px, transparent ${mx}px), linear-gradient(to bottom, transparent ${step - 1}px, ${rule} ${step - 1}px, ${rule} ${step}px)`,
        backgroundSize: `100% 100%, 100% ${step}px`,
        backgroundPosition: `0 0, 0 ${top}px`,
        backgroundRepeat: "no-repeat, repeat-y",
      };
    }
    case "grid": {
      const step = 20 * scale;
      return {
        backgroundColor: "#fff",
        backgroundImage: `linear-gradient(to right, ${grid} 1px, transparent 1px), linear-gradient(to bottom, ${grid} 1px, transparent 1px)`,
        backgroundSize: `${step}px ${step}px`,
        backgroundPosition: "-0.5px -0.5px",
      };
    }
    case "dotted": {
      const step = 20 * scale;
      const r = Math.max(1.1, 1.15 * scale);
      return {
        backgroundColor: "#fff",
        backgroundImage: `radial-gradient(circle, ${dot} ${r}px, transparent ${r + 0.4}px)`,
        backgroundSize: `${step}px ${step}px`,
        backgroundPosition: `${step / 2}px ${step / 2}px`,
      };
    }
    default:
      return { backgroundColor: "#fff" };
  }
}
