import { getStroke } from "perfect-freehand";
import type { InkPoint, InkTool } from "./model.ts";

/*
  Turns input points into the filled outline of a pressure-sensitive line (perfect-freehand).
  One polygon per stroke: filling it once means a translucent highlighter never darkens
  where it crosses itself.
*/

export interface OutlineOptions {
  tool: InkTool;
  size: number;
  /** real pen pressure? (mouse and finger have none: pressure is simulated from speed) */
  pressure: boolean;
  /** false while the stroke is still being drawn */
  done: boolean;
}

export function strokeOutline(points: InkPoint[], o: OutlineOptions): number[][] {
  const input = points.map((p) => [p.x, p.y, p.p]);
  if (o.tool === "highlighter") {
    return getStroke(input, {
      size: o.size,
      thinning: 0,
      smoothing: 0.5,
      streamline: 0.35,
      simulatePressure: false,
      start: { cap: true },
      end: { cap: true },
      last: o.done,
    });
  }
  return getStroke(input, {
    size: o.size,
    thinning: o.pressure ? 0.32 : 0.15,
    smoothing: 0.55,
    streamline: 0.3,
    simulatePressure: !o.pressure,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
    last: o.done,
  });
}

/** Does this stroke carry real pressure readings? (a mouse reports a flat 0.5) */
export const hasPressure = (points: InkPoint[]) => points.some((p) => Math.abs(p.p - 0.5) > 0.02);
