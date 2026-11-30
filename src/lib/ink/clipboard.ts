import { translateStroke } from "./hit.ts";
import { itemBounds, translateItem, type PageItem } from "./items.ts";
import { inkId, strokeBounds, unionBounds, type Bounds, type InkStroke } from "./model.ts";

/*
  Pure helpers for copy / cut / paste / duplicate of lasso selections (strokes + items).
  No "@/" imports so `node --test` can load this file directly.
*/

export interface NotebookClip {
  strokes: InkStroke[];
  items: PageItem[];
  bounds: Bounds;
  sourceNoteId: string | null;
  sourcePageId: string | null;
  /** incremented on each paste to cascade offsets cleanly */
  pasteCount: number;
}

export const PASTE_OFFSET = 18;

/** Deep-clones strokes and items into a snapshot ready for the clipboard. */
export function buildClip(
  strokes: InkStroke[],
  items: PageItem[],
  sourceNoteId: string | null,
  sourcePageId: string | null,
): NotebookClip | null {
  if (!strokes.length && !items.length) return null;
  const bounds = unionBounds([...strokes.map(strokeBounds), ...items.map(itemBounds)]);
  if (!bounds) return null;
  return {
    strokes: strokes.map((s) => ({ ...s, points: s.points.map((p) => ({ ...p })) })),
    items: items.map((it) => ({ ...it })),
    bounds,
    sourceNoteId,
    sourcePageId,
    pasteCount: 0,
  };
}

/**
 * Clones a clipboard payload with fresh ids and computes a slight offset (or fits inside
 * `targetW × targetH` when pasting onto a different/smaller page).
 */
export function instantiateClip(
  clip: NotebookClip,
  targetPageId: string,
  targetW: number,
  targetH: number,
  step: number,
): { strokes: InkStroke[]; items: PageItem[]; bounds: Bounds } {
  const b = clip.bounds;
  const bw = b.maxX - b.minX;
  const bh = b.maxY - b.minY;
  const pad = 12;

  let dx = clip.sourcePageId === targetPageId ? PASTE_OFFSET * step : PASTE_OFFSET * Math.max(0, step - 1);
  let dy = dx;

  // If the pasted box would extend past the target page, shift it back inside
  const minX = b.minX + dx;
  const minY = b.minY + dy;
  if (minX + bw > targetW - pad) dx = Math.max(pad - b.minX, targetW - pad - bw - b.minX);
  if (minY + bh > targetH - pad) dy = Math.max(pad - b.minY, targetH - pad - bh - b.minY);
  if (b.minX + dx < pad) dx = pad - b.minX;
  if (b.minY + dy < pad) dy = pad - b.minY;

  const strokes = clip.strokes.map((s) => ({
    ...translateStroke(s, dx, dy),
    id: inkId(),
  }));
  const items = clip.items.map((it) => ({
    ...translateItem(it, dx, dy),
    id: inkId(),
  }));
  const bounds: Bounds = {
    minX: b.minX + dx,
    minY: b.minY + dy,
    maxX: b.maxX + dx,
    maxY: b.maxY + dy,
  };
  return { strokes, items, bounds };
}

/* ---------- in-app clipboard store (survives switching pages and notebooks) ---------- */

let currentClip: NotebookClip | null = null;
const clipListeners = new Set<() => void>();

export function getNotebookClipboard(): NotebookClip | null {
  return currentClip;
}

export function setNotebookClipboard(clip: NotebookClip | null) {
  currentClip = clip;
  for (const fn of clipListeners) fn();
}

export function subscribeNotebookClipboard(fn: () => void) {
  clipListeners.add(fn);
  return () => {
    clipListeners.delete(fn);
  };
}
