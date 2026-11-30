"use client";

import { getRepository } from "@/lib/data";
import { onNotebookRemote, type NotebookRemoteChange } from "@/lib/data/notebook-events";
import { decodeStrokes, encodeStrokes } from "@/lib/ink/encode";
import {
  applyItemChange,
  applyStrokeChange,
  History,
  pageChangeOps,
  type ContentChange,
  type InkChange,
  type ItemChange,
  type PageChange,
  type StrokeChange,
} from "@/lib/ink/history";
import { normalizeItems, type PageItem } from "@/lib/ink/items";
import { inkId, type InkStroke } from "@/lib/ink/model";
import { byOrder, needsRebalance, orderBetween, orderForMove, rebalance } from "@/lib/ink/order";
import { A4, type NotebookPage, type PaperColor, type PaperTemplate, type PdfAsset } from "@/lib/types";
import { useUniverseStore } from "@/store/useUniverseStore";

/*
  One open notebook: its pages, their strokes (decoded on first use), undo/redo and saving.
  Not React state: the ink engine reads and changes it many times a second. React listens
  through subscribe() (page list, undo/redo availability) and pages through onPage().
*/

const SAVE_DELAY = 4000;
const TOUCH_EVERY = 60_000;

export type SaveState = "saved" | "saving" | null;

export class NotebookDoc {
  readonly noteId: string;
  pages: NotebookPage[] = [];
  pdfs = new Map<string, PdfAsset>();
  saveState: SaveState = null;

  private strokes = new Map<string, InkStroke[]>();
  private items = new Map<string, PageItem[]>();
  private history = new History<InkChange<NotebookPage>>(100);
  private dirty = new Set<string>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private busy = false;
  private saving: Promise<void> = Promise.resolve();
  private lastTouch = 0;
  private listeners = new Set<() => void>();
  private pageListeners = new Map<string, Set<() => void>>();
  private itemListeners = new Map<string, Set<() => void>>();
  private version = 0;
  private offRemote: () => void;
  private disposed = false;

  private constructor(noteId: string) {
    this.noteId = noteId;
    this.offRemote = onNotebookRemote((c) => this.applyRemote(c));
  }

  static async load(noteId: string): Promise<NotebookDoc> {
    const doc = new NotebookDoc(noteId);
    const repo = getRepository();
    const [pages, pdfs] = await Promise.all([repo.listPages(noteId), repo.listPdfAssets(noteId)]);
    doc.pages = pages.sort(byOrder);
    for (const a of pdfs) doc.pdfs.set(a.id, a);
    if (!doc.pages.length) {
      // a notebook always has a page to write on
      const first = newPage(noteId, orderBetween(undefined, undefined), "lined");
      doc.pages = [first];
      await repo.putPages([first]);
    }
    return doc;
  }

  /* ---------- React side ---------- */

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  private changed() {
    this.version++;
    for (const l of this.listeners) l();
  }

  /** Called when this page's strokes change (redraw). */
  onPage(pageId: string, fn: () => void) {
    let set = this.pageListeners.get(pageId);
    if (!set) this.pageListeners.set(pageId, (set = new Set()));
    set.add(fn);
    return () => void set.delete(fn);
  }
  private pageChanged(pageId: string) {
    for (const l of this.pageListeners.get(pageId) ?? []) l();
  }

  /** Called when this page's non-stroke items (text boxes, images) change. */
  onPageItems(pageId: string, fn: () => void) {
    let set = this.itemListeners.get(pageId);
    if (!set) this.itemListeners.set(pageId, (set = new Set()));
    set.add(fn);
    return () => void set.delete(fn);
  }
  private itemsChanged(pageId: string) {
    for (const l of this.itemListeners.get(pageId) ?? []) l();
  }

  get canUndo() {
    return this.history.canUndo;
  }
  get canRedo() {
    return this.history.canRedo;
  }

  page(id: string) {
    return this.pages.find((p) => p.id === id);
  }

  /* ---------- strokes ---------- */

  getStrokes(pageId: string): InkStroke[] {
    let s = this.strokes.get(pageId);
    if (!s) {
      s = decodeStrokes(this.page(pageId)?.strokes);
      this.strokes.set(pageId, s);
    }
    return s;
  }

  /** Replace a page's strokes without recording (live erasing); call record() when the gesture ends. */
  setStrokesLive(pageId: string, strokes: InkStroke[]) {
    this.strokes.set(pageId, strokes);
    this.markDirty(pageId);
    this.pageChanged(pageId);
  }

  /** Apply and record a stroke edit. */
  applyStrokes(change: StrokeChange) {
    if (!change.removed.length && !change.added.length) return;
    this.strokes.set(change.pageId, applyStrokeChange(this.getStrokes(change.pageId), change, "forward"));
    this.markDirty(change.pageId);
    this.pageChanged(change.pageId);
    this.record(change);
  }

  /* ---------- items (text boxes, images) ---------- */

  getItems(pageId: string): PageItem[] {
    let list = this.items.get(pageId);
    if (!list) {
      list = normalizeItems(this.page(pageId)?.items);
      this.items.set(pageId, list);
    }
    return list;
  }

  /** Replace a page's items without recording (live typing / drag); call record() when finished. */
  setItemsLive(pageId: string, items: PageItem[]) {
    this.items.set(pageId, items);
    this.markDirty(pageId);
    this.itemsChanged(pageId);
  }

  /** Apply and record an item edit. */
  applyItems(change: ItemChange) {
    if (!change.removed.length && !change.added.length) return;
    this.items.set(change.pageId, applyItemChange(this.getItems(change.pageId), change, "forward"));
    this.markDirty(change.pageId);
    this.itemsChanged(change.pageId);
    this.record(change);
  }

  /** Apply and record an atomic edit of strokes and/or items on one page. */
  applyContent(change: ContentChange) {
    const hasStrokes = !!(change.strokes && (change.strokes.removed.length || change.strokes.added.length));
    const hasItems = !!(change.items && (change.items.removed.length || change.items.added.length));
    if (!hasStrokes && !hasItems) return;
    if (hasStrokes && change.strokes) {
      this.strokes.set(change.pageId, applyStrokeChange(this.getStrokes(change.pageId), change.strokes, "forward"));
      this.pageChanged(change.pageId);
    }
    if (hasItems && change.items) {
      this.items.set(change.pageId, applyItemChange(this.getItems(change.pageId), change.items, "forward"));
      this.itemsChanged(change.pageId);
    }
    this.markDirty(change.pageId);
    this.record(change);
  }

  /** Record an edit that's already applied (after setStrokesLive / setItemsLive). */
  record(change: InkChange<NotebookPage>) {
    if (change.kind === "strokes" && !change.removed.length && !change.added.length) return;
    if (change.kind === "items" && !change.removed.length && !change.added.length) return;
    const prevUndo = this.canUndo;
    const prevRedo = this.canRedo;
    this.history.push(change);
    if (change.kind === "pages" || this.canUndo !== prevUndo || this.canRedo !== prevRedo) {
      this.changed();
    }
  }

  undo() {
    const c = this.history.undo();
    if (c) this.applyChange(c, "back");
  }
  redo() {
    const c = this.history.redo();
    if (c) this.applyChange(c, "forward");
  }

  private applyChange(c: InkChange<NotebookPage>, dir: "forward" | "back") {
    if (c.kind === "strokes") {
      if (!this.page(c.pageId)) return; // page deleted since
      this.strokes.set(c.pageId, applyStrokeChange(this.getStrokes(c.pageId), c, dir));
      this.markDirty(c.pageId);
      this.pageChanged(c.pageId);
    } else if (c.kind === "items") {
      if (!this.page(c.pageId)) return;
      this.items.set(c.pageId, applyItemChange(this.getItems(c.pageId), c, dir));
      this.markDirty(c.pageId);
      this.itemsChanged(c.pageId);
    } else if (c.kind === "content") {
      if (!this.page(c.pageId)) return;
      if (c.strokes && (c.strokes.removed.length || c.strokes.added.length)) {
        this.strokes.set(c.pageId, applyStrokeChange(this.getStrokes(c.pageId), c.strokes, dir));
        this.pageChanged(c.pageId);
      }
      if (c.items && (c.items.removed.length || c.items.added.length)) {
        this.items.set(c.pageId, applyItemChange(this.getItems(c.pageId), c.items, dir));
        this.itemsChanged(c.pageId);
      }
      this.markDirty(c.pageId);
    } else {
      const { put, del } = pageChangeOps(c, dir);
      this.writePages(put, del);
    }
    this.changed();
  }

  /* ---------- pages ---------- */

  /** Current version of a page, with its strokes & items encoded (for history and saving). */
  private snapshot(p: NotebookPage): NotebookPage {
    const s = this.strokes.get(p.id);
    const it = this.items.get(p.id);
    if (!s && !it) return p;
    return {
      ...p,
      ...(s ? { strokes: encodeStrokes(s) } : {}),
      ...(it ? { items: it.map((x) => ({ ...x })) } : {}),
    };
  }

  private writePages(put: NotebookPage[], del: string[]) {
    const t = new Date().toISOString();
    const stamped = put.map((p) => ({ ...p, updatedAt: t }));
    const delSet = new Set(del);
    const byId = new Map(this.pages.filter((p) => !delSet.has(p.id)).map((p) => [p.id, p]));
    for (const p of stamped) {
      byId.set(p.id, p);
      this.strokes.delete(p.id); // decode the stored version next time
      this.items.delete(p.id);
      this.dirty.delete(p.id);
    }
    for (const id of del) {
      this.strokes.delete(id);
      this.items.delete(id);
      this.dirty.delete(id);
    }
    this.pages = [...byId.values()].sort(byOrder);
    for (const p of stamped) {
      this.pageChanged(p.id);
      this.itemsChanged(p.id);
    }
    const repo = getRepository();
    this.saving = this.saving
      .then(async () => {
        if (del.length) await repo.deletePages(del);
        if (stamped.length) await repo.putPages(stamped);
      })
      .catch((e) => console.error("Saving pages failed", e));
    this.touch(true);
  }

  private pageChange(removed: NotebookPage[], added: NotebookPage[]) {
    const change: PageChange<NotebookPage> = { kind: "pages", removed: removed.map((p) => this.snapshot(p)), added };
    const { put, del } = pageChangeOps(change, "forward");
    this.writePages(put, del);
    this.record(change);
    this.changed();
  }

  /** New blank page after `afterId` (or at the end). Returns its id. */
  addPage(afterId: string | null, template: PaperTemplate, size?: { width: number; height: number }, paperColor?: PaperColor) {
    this.maybeRebalance();
    const i = afterId ? this.pages.findIndex((p) => p.id === afterId) : this.pages.length - 1;
    const like = this.pages[i];
    const order = orderBetween(this.pages[i]?.order, this.pages[i + 1]?.order);
    // a blank page next to a PDF page takes its size, so it lines up
    const page = newPage(
      this.noteId,
      order,
      template,
      size ?? (like ? { width: like.width, height: like.height } : A4),
      paperColor ?? like?.paperColor ?? "white",
    );
    this.pageChange([], [page]);
    return page.id;
  }

  deletePage(id: string) {
    const p = this.page(id);
    if (!p) return;
    this.pageChange([p], []);
    if (!this.pages.length) {
      // never leave a notebook without a page (not undoable on its own: undo of the delete brings the old one back)
      this.writePages([newPage(this.noteId, orderBetween(undefined, undefined), "lined")], []);
      this.changed();
    }
  }

  /** Duplicates a page (with its strokes, items, paper/PDF reference) immediately after it. Undoable. */
  duplicatePage(id: string): string | null {
    const p = this.page(id);
    if (!p) return null;
    this.maybeRebalance();
    const fresh = this.page(id);
    if (!fresh) return null;
    const i = this.pages.findIndex((x) => x.id === id);
    const order = orderBetween(this.pages[i]?.order, this.pages[i + 1]?.order);
    const snap = this.snapshot(fresh);
    const now = new Date().toISOString();
    const clonedStrokes = this.getStrokes(id).map((s) => ({
      ...s,
      id: inkId(),
      points: s.points.map((pt) => ({ ...pt })),
    }));
    const clonedItems = this.getItems(id).map((it) => ({ ...it, id: inkId() }));
    const copy: NotebookPage = {
      ...snap,
      id: inkId(),
      order,
      strokes: encodeStrokes(clonedStrokes),
      items: clonedItems,
      createdAt: now,
      updatedAt: now,
    };
    this.pageChange([], [copy]);
    return copy.id;
  }

  movePage(id: string, toIndex: number) {
    const p = this.page(id);
    if (!p) return;
    const from = this.pages.indexOf(p);
    if (from === toIndex) return;
    this.maybeRebalance();
    const fresh = this.page(id) as NotebookPage;
    this.pageChange([fresh], [{ ...this.snapshot(fresh), order: orderForMove(this.pages, id, toIndex) }]);
  }

  setTemplate(id: string, template: PaperTemplate) {
    this.setPaper(id, { template });
  }

  setPaper(id: string, patch: { template?: PaperTemplate; paperColor?: PaperColor }) {
    const p = this.page(id);
    if (!p) return;
    const nextTemplate = patch.template ?? p.template;
    const nextColor = patch.paperColor ?? p.paperColor ?? "white";
    if (nextTemplate === p.template && nextColor === (p.paperColor ?? "white")) return;
    this.pageChange([p], [{ ...this.snapshot(p), template: nextTemplate, paperColor: nextColor }]);
  }

  setAllPagesPaper(patch: { template?: PaperTemplate; paperColor?: PaperColor }) {
    const removed: NotebookPage[] = [];
    const added: NotebookPage[] = [];
    for (const p of this.pages) {
      if (p.pdfId) continue;
      const nextTemplate = patch.template ?? p.template;
      const nextColor = patch.paperColor ?? p.paperColor ?? "white";
      if (nextTemplate === p.template && nextColor === (p.paperColor ?? "white")) continue;
      removed.push(p);
      added.push({ ...this.snapshot(p), template: nextTemplate, paperColor: nextColor });
    }
    if (added.length) this.pageChange(removed, added);
  }

  /** Pages for a freshly imported PDF, after `afterId` (or at the end). */
  addPdfPages(asset: PdfAsset, sizes: { width: number; height: number }[], afterId: string | null) {
    this.pdfs.set(asset.id, asset);
    this.maybeRebalance();
    const i = afterId ? this.pages.findIndex((p) => p.id === afterId) : this.pages.length - 1;
    const lo = this.pages[i]?.order;
    const hi = this.pages[i + 1]?.order;
    // spread the new keys evenly in the gap (or every 1024 after the last page)
    const base = lo ?? (hi !== undefined ? hi - 1024 * (sizes.length + 1) : 0);
    const step = hi === undefined ? 1024 : (hi - base) / (sizes.length + 1);
    const pages = sizes.map((s, k) => ({ ...newPage(this.noteId, base + step * (k + 1), "blank", s), pdfId: asset.id, pdfPage: k + 1 }));
    this.pageChange([], pages);
    return pages[0]?.id ?? null;
  }

  private maybeRebalance() {
    if (!needsRebalance(this.pages)) return;
    this.writePages(rebalance(this.pages).map((p) => this.snapshot(p)), []);
  }

  /* ---------- saving ---------- */

  /** Pause auto-saving while a pen or finger gesture is active on the canvas. */
  setBusy(busy: boolean) {
    if (this.busy === busy) return;
    this.busy = busy;
    if (busy) {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
      }
      return;
    }
    if (this.dirty.size > 0) this.scheduleSave();
  }

  private markDirty(pageId: string) {
    this.dirty.add(pageId);
    if (!this.busy) this.scheduleSave();
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    if (this.busy || this.disposed || !this.dirty.size) {
      this.saveTimer = null;
      return;
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (this.busy || this.disposed) return;
      // encode when the browser is idle, never in the middle of a stroke
      const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) {
        ric(
          () => {
            if (!this.busy && !this.disposed) void this.save();
          },
          { timeout: 1500 },
        );
      } else {
        void this.save();
      }
    }, SAVE_DELAY);
  }

  private setSaveState(s: SaveState) {
    if (this.saveState === s) return;
    this.saveState = s;
    this.changed();
  }

  /** Writes changed pages now. */
  save(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const ids = [...this.dirty];
    this.dirty.clear();
    if (!ids.length) return this.saving;
    this.setSaveState("saving");
    const t = new Date().toISOString();
    const pages: NotebookPage[] = [];
    for (const id of ids) {
      const p = this.page(id);
      if (!p) continue;
      // update in place so `this.pages` keeps its identity and doesn't re-run canvas layout mid-session
      p.strokes = encodeStrokes(this.getStrokes(id));
      p.items = this.getItems(id).map((x) => ({ ...x }));
      p.updatedAt = t;
      pages.push({ ...p });
    }
    this.saving = this.saving
      .then(() => (pages.length ? getRepository().putPages(pages) : undefined))
      .then(() => {
        if (!this.dirty.size) this.setSaveState("saved");
      })
      .catch((e) => console.error("Saving ink failed", e));
    this.touch(false);
    return this.saving;
  }

  /** Keep the note's "edited" time current (throttled: it rewrites the note row). */
  private touch(force: boolean) {
    const now = Date.now();
    if (!force && now - this.lastTouch < TOUCH_EVERY) return;
    this.lastTouch = now;
    void useUniverseStore.getState().touchNote(this.noteId);
  }

  /* ---------- other devices ---------- */

  private applyRemote(c: NotebookRemoteChange) {
    if (this.disposed) return;
    let any = false;
    for (const p of c.pages ?? []) {
      if (p.noteId !== this.noteId || this.dirty.has(p.id)) continue; // never drop ink not saved yet
      const cur = this.page(p.id);
      if (cur && cur.updatedAt >= p.updatedAt) continue;
      this.pages = [...this.pages.filter((x) => x.id !== p.id), p].sort(byOrder);
      this.strokes.delete(p.id);
      this.items.delete(p.id);
      this.pageChanged(p.id);
      this.itemsChanged(p.id);
      any = true;
      if (p.pdfId && !this.pdfs.has(p.pdfId)) void this.refreshPdfs();
    }
    for (const id of c.deletedPages ?? []) {
      if (!this.page(id)) continue;
      this.pages = this.pages.filter((p) => p.id !== id);
      this.strokes.delete(id);
      this.items.delete(id);
      any = true;
    }
    if (any) {
      // edits recorded against pages that changed elsewhere can't be undone safely
      this.history.clear();
      this.changed();
    }
  }

  private async refreshPdfs() {
    for (const a of await getRepository().listPdfAssets(this.noteId)) this.pdfs.set(a.id, a);
    this.changed();
  }

  async dispose() {
    this.disposed = true;
    this.offRemote();
    await this.save();
  }
}

export function newPage(noteId: string, order: number, template: PaperTemplate, size = A4, paperColor: PaperColor = "white"): NotebookPage {
  const t = new Date().toISOString();
  return {
    id: inkId(),
    noteId,
    order,
    template,
    paperColor,
    width: size.width,
    height: size.height,
    pdfId: null,
    pdfPage: null,
    strokes: "",
    items: [],
    createdAt: t,
    updatedAt: t,
  };
}
