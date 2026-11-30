import type { PageItem } from "./items.ts";
import type { InkStroke } from "./model.ts";

/*
  Undo / redo. Every edit is stored as what it removed and what it added, so the same
  record can be applied forward (redo) or backward (undo).
*/

export interface StrokeChange {
  kind: "strokes";
  pageId: string;
  /** with the index each one had, so undo puts it back at the same depth */
  removed: { index: number; stroke: InkStroke }[];
  /** appended on top, in this order */
  added: InkStroke[];
}

export interface ItemChange {
  kind: "items";
  pageId: string;
  /** with the index each one had, so undo puts it back at the same depth */
  removed: { index: number; item: PageItem }[];
  /** appended on top, in this order */
  added: PageItem[];
}

/** Atomic edit of both strokes and items on one page (e.g. lasso move, delete, recolor, paste). */
export interface ContentChange {
  kind: "content";
  pageId: string;
  strokes?: StrokeChange;
  items?: ItemChange;
}

export interface PageChange<P extends { id: string }> {
  kind: "pages";
  /** pages (as they were) taken away or replaced */
  removed: P[];
  /** pages (as they are now) added or replacing */
  added: P[];
}

export type InkChange<P extends { id: string }> = StrokeChange | ItemChange | ContentChange | PageChange<P>;
export type Direction = "forward" | "back";

export function applyStrokeChange(strokes: InkStroke[], c: StrokeChange, dir: Direction): InkStroke[] {
  if (dir === "forward") {
    const gone = new Set(c.removed.map((r) => r.stroke.id));
    for (const s of c.added) gone.add(s.id);
    return [...strokes.filter((s) => !gone.has(s.id)), ...c.added];
  }
  const gone = new Set(c.added.map((s) => s.id));
  const out = strokes.filter((s) => !gone.has(s.id));
  for (const r of [...c.removed].sort((a, b) => a.index - b.index)) out.splice(Math.min(r.index, out.length), 0, r.stroke);
  return out;
}

export function applyItemChange(items: PageItem[], c: ItemChange, dir: Direction): PageItem[] {
  if (dir === "forward") {
    const gone = new Set(c.removed.map((r) => r.item.id));
    for (const it of c.added) gone.add(it.id);
    return [...items.filter((it) => !gone.has(it.id)), ...c.added];
  }
  const gone = new Set(c.added.map((it) => it.id));
  const out = items.filter((it) => !gone.has(it.id));
  for (const r of [...c.removed].sort((a, b) => a.index - b.index)) out.splice(Math.min(r.index, out.length), 0, r.item);
  return out;
}

/** The pages to save and the page ids to delete for a page change. */
export function pageChangeOps<P extends { id: string }>(c: PageChange<P>, dir: Direction): { put: P[]; del: string[] } {
  const [from, to] = dir === "forward" ? [c.removed, c.added] : [c.added, c.removed];
  const keep = new Set(to.map((p) => p.id));
  return { put: to, del: from.map((p) => p.id).filter((id) => !keep.has(id)) };
}

/** A stroke change that removes `ids` from `strokes` and adds `added`. */
export function strokeChange(pageId: string, strokes: InkStroke[], ids: Iterable<string>, added: InkStroke[] = []): StrokeChange {
  const want = new Set(ids);
  const removed: StrokeChange["removed"] = [];
  strokes.forEach((stroke, index) => want.has(stroke.id) && removed.push({ index, stroke }));
  return { kind: "strokes", pageId, removed, added };
}

/** An item change that removes `ids` from `items` and adds `added`. */
export function itemChange(pageId: string, items: PageItem[], ids: Iterable<string>, added: PageItem[] = []): ItemChange {
  const want = new Set(ids);
  const removed: ItemChange["removed"] = [];
  items.forEach((item, index) => want.has(item.id) && removed.push({ index, item }));
  return { kind: "items", pageId, removed, added };
}

export class History<C> {
  private done: C[] = [];
  private undone: C[] = [];
  private limit: number;
  constructor(limit = 100) {
    this.limit = limit;
  }

  push(c: C) {
    this.done.push(c);
    if (this.done.length > this.limit) this.done.shift();
    this.undone = [];
  }
  /** The change to apply backward, if any. */
  undo(): C | undefined {
    const c = this.done.pop();
    if (c) this.undone.push(c);
    return c;
  }
  /** The change to apply forward again, if any. */
  redo(): C | undefined {
    const c = this.undone.pop();
    if (c) this.done.push(c);
    return c;
  }
  get canUndo() {
    return this.done.length > 0;
  }
  get canRedo() {
    return this.undone.length > 0;
  }
  clear() {
    this.done = [];
    this.undone = [];
  }
}
