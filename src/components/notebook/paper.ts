import type { CSSProperties } from "react";
import type { PaperTemplate } from "@/lib/types";

/**
 * Paper patterns as CSS backgrounds, in page points (1 CSS px = 1 pt inside the page stack).
 * The browser paints them at screen resolution for free: no canvas, no memory per page.
 */
export function paperStyle(template: PaperTemplate): CSSProperties {
  const line = "#c7d2e0";
  const faint = "#e3e8ef";
  switch (template) {
    case "lined":
      return {
        backgroundColor: "#fff",
        backgroundImage: `linear-gradient(to bottom, transparent 27px, ${line} 27px, ${line} 28px)`,
        backgroundSize: "100% 28px",
        backgroundPosition: "0 44px",
        backgroundRepeat: "repeat-y",
      };
    case "grid":
      return {
        backgroundColor: "#fff",
        backgroundImage: `linear-gradient(to right, ${faint} 1px, transparent 1px), linear-gradient(to bottom, ${faint} 1px, transparent 1px)`,
        backgroundSize: "20px 20px",
        backgroundPosition: "-0.5px -0.5px",
      };
    case "dotted":
      return {
        backgroundColor: "#fff",
        backgroundImage: `radial-gradient(circle, ${line} 1.1px, transparent 1.4px)`,
        backgroundSize: "20px 20px",
        backgroundPosition: "10px 10px",
      };
    default:
      return { backgroundColor: "#fff" };
  }
}
