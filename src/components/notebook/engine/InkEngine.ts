"use client";

import { eraseFromStroke, lassoSelect, strokesHit, translateStroke, type Pt } from "@/lib/ink/hit";
import { strokeChange } from "@/lib/ink/history";
import { HIGHLIGHTER_ALPHA, inkId, strokeBounds, unionBounds, type Bounds, type InkPoint, type InkStroke, type InkTool } from "@/lib/ink/model";
import { adjustShape, recognizeShape, shapePoints, type Shape, type ShapeOptions } from "@/lib/ink/shape";
import { hasPressure, strokeOutline } from "@/lib/ink/stroke";
import type { NotebookDoc } from "./NotebookDoc";

/*
  The drawing engine. Plain DOM + canvas, no React state per point:
  - pages sit in one "stack" element moved by a CSS transform (the camera); pinch and pan only
    change that transform (GPU), and pages re-raster once the gesture settles
  - each visible page has one canvas with its finished strokes, drawn again only when they change
  - the stroke being drawn goes on one viewport-sized "live" canvas, redrawn only in frames
    that have new input: when nothing moves, nothing runs
  - pen input uses every coalesced sample (Apple Pencil: 240 Hz) plus predicted points for
    lower latency; fingers scroll and zoom, the pen draws (palm rejection)
*/

export interface PageRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ToolState {
  tool: "pen" | "highlighter" | "eraser" | "lasso";
  color: string;
  size: number;
  eraser: "stroke" | "partial";
  eraserSize: number;
  fingerDraws: boolean;
  /** draw and hold → snap to a clean shape */
  shapes: boolean;
}

export interface Selection {
  pageId: string;
  ids: Set<string>;
  bounds: Bounds;
}

export interface EngineCallbacks {
  onVisible: (ids: string[]) => void;
  onRenderScale: (scale: number) => void;
  onCurrentPage: (id: string | null) => void;
  onSelection: (sel: { count: number } | null) => void;
  onToolWheel?: (pt: { x: number; y: number; vw: number; vh: number }) => void;
}

export const PAGE_GAP = 24;
const MAX_PAGE_PIXELS = 8_400_000; // per page canvas; Safari caps total canvas memory
const MAX_SCALE = 6;
const SETTLE_MS = 160;
const TAP_MS = 280;
const TAP_SLOP = 14;
const PAN_SLOP = 6;
/** draw and hold: still this long at the end of a stroke… */
const SHAPE_HOLD_MS = 500;
/** …moving less than this (client px) */
const SHAPE_HOLD_SLOP = 4;

export const deviceRatio = () => Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 2.5);

/** Canvas pixels per point for a page at this zoom (capped so huge zooms don't blow memory). */
export function pagePixelScale(renderScale: number, w: number, h: number) {
  return Math.max(0.1, Math.min(renderScale * deviceRatio(), Math.sqrt(MAX_PAGE_PIXELS / (w * h))));
}

/* ---------- stroke paths, cached per stroke object (strokes are immutable) ---------- */

const pathCache = new WeakMap<InkStroke, Path2D>();
const boundsCache = new WeakMap<InkStroke, Bounds>();

function outlinePath(outline: number[][]): Path2D {
  const p = new Path2D();
  const n = outline.length;
  if (!n) return p;
  p.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < n; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % n];
    p.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  p.closePath();
  return p;
}

export function strokePath(s: InkStroke): Path2D {
  let p = pathCache.get(s);
  if (!p) {
    p = outlinePath(strokeOutline(s.points, { tool: s.tool, size: s.size, pressure: hasPressure(s.points), done: true }));
    pathCache.set(s, p);
  }
  return p;
}

export const cachedBounds = (s: InkStroke) => {
  let b = boundsCache.get(s);
  if (!b) boundsCache.set(s, (b = strokeBounds(s)));
  return b;
};

/** Draws strokes (highlighter under pen) with the context already transformed to page points. */
export function paintStrokes(ctx: CanvasRenderingContext2D, strokes: InkStroke[], skip?: Set<string>) {
  ctx.globalAlpha = HIGHLIGHTER_ALPHA;
  for (const s of strokes) {
    if (s.tool !== "highlighter" || skip?.has(s.id)) continue;
    ctx.fillStyle = s.color;
    ctx.fill(strokePath(s));
  }
  ctx.globalAlpha = 1;
  for (const s of strokes) {
    if (s.tool === "highlighter" || skip?.has(s.id)) continue;
    ctx.fillStyle = s.color;
    ctx.fill(strokePath(s));
  }
}

/* ---------- engine ---------- */

type Active =
  | {
      kind: "draw";
      pointerId: number;
      rect: PageRect;
      tool: InkTool;
      color: string;
      size: number;
      points: InkPoint[];
      predicted: InkPoint[];
      pen: boolean;
      /** where the pointer last settled (client px): holding still near it snaps to a shape */
      hold: { x: number; y: number };
      /** set once the stroke snapped: `points` stay the hand-drawn stroke, this is what's shown */
      shape: { base: Shape; from: Pt; to: Pt; opts: ShapeOptions; points: InkPoint[] } | null;
    }
  | {
      kind: "erase";
      pointerId: number;
      rect: PageRect;
      start: InkStroke[];
      removed: Map<string, { index: number; stroke: InkStroke }>;
      added: Map<string, InkStroke>;
      last: Pt;
    }
  | { kind: "lasso"; pointerId: number; rect: PageRect; path: Pt[] }
  | { kind: "move"; pointerId: number; rect: PageRect; origin: Pt; dx: number; dy: number };

interface TouchPt {
  x: number;
  y: number;
}

interface Gesture {
  t0: number;
  maxTouches: number;
  moved: number;
  panning: boolean;
  startCam: { x: number; y: number; s: number };
  pinch: { dist: number; mid: TouchPt; cam: { x: number; y: number; s: number } } | null;
  samples: { t: number; x: number; y: number }[];
}

export class InkEngine {
  private cam = { x: 0, y: 0, s: 1 };
  private vw = 0;
  private vh = 0;
  private vpLeft = 0;
  private vpTop = 0;
  private rects: PageRect[] = [];
  private contentW = 0;
  private contentH = 0;
  private fitted = false;
  private renderScale = 1;
  private committedScale = 1;
  private visibleKey = "";
  private currentId: string | null = null;

  private pages = new Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; k: number; off: () => void }>();
  private redrawQueue = new Set<string>();
  private liveCtx: CanvasRenderingContext2D;
  private liveDirty = false;
  private raf = 0;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;

  private active: Active | null = null;
  private selection: Selection | null = null;
  private hidden: { pageId: string; ids: Set<string> } | null = null;
  private cursor: { x: number; y: number; r: number } | null = null;

  private touches = new Map<number, TouchPt>();
  private gesture: Gesture | null = null;
  private momentum: { vx: number; vy: number; t: number } | null = null;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private holdOrigin: { x: number; y: number; pointerId: number } | null = null;
  private penDown = false;
  private shapeTimer: ReturnType<typeof setTimeout> | null = null;
  /** Shift held, or fingers put down after a shape snapped: constrain the shape */
  private shift = false;
  private constrainTouches = new Set<number>();
  private ro: ResizeObserver;
  private disposed = false;

  constructor(
    private doc: NotebookDoc,
    private viewport: HTMLElement,
    private stack: HTMLElement,
    private live: HTMLCanvasElement,
    private cb: EngineCallbacks,
    private getTool: () => ToolState,
  ) {
    this.liveCtx = live.getContext("2d", { desynchronized: true }) as CanvasRenderingContext2D;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(viewport);
    viewport.addEventListener("pointerdown", this.onDown);
    viewport.addEventListener("pointermove", this.onMove);
    viewport.addEventListener("pointerup", this.onUp);
    viewport.addEventListener("pointercancel", this.onUp);
    viewport.addEventListener("pointerleave", this.onLeave);
    viewport.addEventListener("wheel", this.onWheel, { passive: false });
    viewport.addEventListener("contextmenu", prevent);
    // Safari's own pinch-zoom and scroll of the page
    viewport.addEventListener("gesturestart", prevent as EventListener, { passive: false });
    viewport.addEventListener("gesturechange", prevent as EventListener, { passive: false });
    viewport.addEventListener("gestureend", prevent as EventListener, { passive: false });
    viewport.addEventListener("touchstart", preventMulti, { passive: false });
    viewport.addEventListener("touchmove", prevent, { passive: false });
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    window.addEventListener("blur", this.onBlur);
    this.resize();
  }

  destroy() {
    this.disposed = true;
    this.ro.disconnect();
    const v = this.viewport;
    v.removeEventListener("pointerdown", this.onDown);
    v.removeEventListener("pointermove", this.onMove);
    v.removeEventListener("pointerup", this.onUp);
    v.removeEventListener("pointercancel", this.onUp);
    v.removeEventListener("pointerleave", this.onLeave);
    v.removeEventListener("wheel", this.onWheel);
    v.removeEventListener("contextmenu", prevent);
    v.removeEventListener("gesturestart", prevent as EventListener);
    v.removeEventListener("gesturechange", prevent as EventListener);
    v.removeEventListener("gestureend", prevent as EventListener);
    v.removeEventListener("touchstart", preventMulti);
    v.removeEventListener("touchmove", prevent);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("blur", this.onBlur);
    if (this.raf) cancelAnimationFrame(this.raf);
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.clearHold();
    this.clearShapeTimer();
    for (const p of this.pages.values()) p.off();
    this.pages.clear();
    this.live.width = 0;
    this.live.height = 0;
    this.doc.setBusy(false);
  }

  /* ---------- layout & camera ---------- */

  setLayout(rects: PageRect[], contentW: number, contentH: number) {
    // keep the page in view where it is on screen
    const anchor = this.currentId ? this.rects.find((r) => r.id === this.currentId) : undefined;
    const screenTop = anchor ? this.cam.y + anchor.y * this.cam.s : null;
    this.rects = rects;
    this.contentW = contentW;
    this.contentH = contentH;
    if (!this.fitted) this.fit();
    else if (anchor && screenTop !== null) {
      const now = rects.find((r) => r.id === anchor.id);
      if (now) this.cam.y = screenTop - now.y * this.cam.s;
    }
    this.applyCamera();
    if (this.selection && !rects.some((r) => r.id === this.selection?.pageId)) this.setSelection(null);
  }

  private fitScale() {
    return this.contentW ? Math.max(0.2, Math.min(1.4, (this.vw - 32) / this.contentW)) : 1;
  }

  private fit() {
    if (!this.vw || !this.contentW) return;
    this.cam.s = this.fitScale();
    this.renderScale = this.cam.s;
    this.cb.onRenderScale(this.renderScale);
    this.cam.x = (this.vw - this.contentW * this.cam.s) / 2;
    this.cam.y = 0;
    this.fitted = true;
  }

  syncRenderScale(scale: number) {
    this.committedScale = scale;
    this.applyTransform();
  }

  fitWidth() {
    const center = this.toStack(this.vw / 2, this.vh / 2, true);
    this.cam.s = this.fitScale();
    this.cam.x = (this.vw - this.contentW * this.cam.s) / 2;
    this.cam.y = this.vh / 2 - center.y * this.cam.s;
    this.applyCamera();
  }

  zoomBy(f: number) {
    this.zoomAt(this.vw / 2, this.vh / 2, f);
    this.applyCamera();
  }

  scrollToPage(id: string) {
    const r = this.rects.find((x) => x.id === id);
    if (!r) return;
    this.cam.y = -(r.y - PAGE_GAP / 2) * this.cam.s;
    this.momentum = null;
    this.applyCamera();
  }

  private zoomAt(sx: number, sy: number, f: number) {
    const min = this.fitScale() * 0.5;
    const s = Math.max(min, Math.min(MAX_SCALE, this.cam.s * f));
    const px = (sx - this.cam.x) / this.cam.s;
    const py = (sy - this.cam.y) / this.cam.s;
    this.cam.s = s;
    this.cam.x = sx - px * s;
    this.cam.y = sy - py * s;
  }

  private clamp() {
    if (!this.vw || !this.vh || !this.contentW || !this.contentH) return;
    const { s } = this.cam;
    const w = this.contentW * s;
    const h = this.contentH * s;
    const mx = Math.min(120, this.vw * 0.25);
    const my = Math.min(120, this.vh * 0.25);
    this.cam.x = Math.min(this.vw - mx, Math.max(mx - w, this.cam.x));
    this.cam.y = Math.min(this.vh - my, Math.max(my - h, this.cam.y));
  }

  private applyTransform() {
    const { x, y, s } = this.cam;
    const rel = s / this.committedScale;
    this.stack.style.transform =
      Math.abs(rel - 1) < 1e-3
        ? `translate(${Math.round(x)}px, ${Math.round(y)}px)`
        : `translate3d(${x}px, ${y}px, 0) scale(${rel})`;
  }

  private applyCamera() {
    this.clamp();
    this.applyTransform();
    if (this.selection || this.cursor || this.active) this.markLive();
    this.updateVisible();
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(this.settle, SETTLE_MS);
  }

  private settle = () => {
    this.settleTimer = null;
    if (this.disposed) return;
    const rs = this.cam.s;
    if (Math.abs(rs - this.renderScale) > 0.01) {
      this.renderScale = rs;
      this.cb.onRenderScale(rs);
    }
    const mid = (this.vh / 2 - this.cam.y) / this.cam.s;
    const cur = this.rects.find((r) => mid >= r.y - PAGE_GAP && mid <= r.y + r.h) ?? this.rects[this.rects.length - 1];
    const id = cur?.id ?? null;
    if (id !== this.currentId) {
      this.currentId = id;
      this.cb.onCurrentPage(id);
    }
  };

  private updateVisible() {
    const top = -this.cam.y / this.cam.s;
    const span = this.vh / this.cam.s;
    const lo = top - span * 0.5;
    const hi = top + span * 1.5;
    const ids = this.rects.filter((r) => r.y + r.h >= lo && r.y <= hi).map((r) => r.id);
    const key = ids.join(",");
    if (key !== this.visibleKey) {
      this.visibleKey = key;
      this.cb.onVisible(ids);
    }
  }

  private resize() {
    const r = this.viewport.getBoundingClientRect();
    this.vw = r.width;
    this.vh = r.height;
    this.vpLeft = r.left;
    this.vpTop = r.top;
    const d = deviceRatio();
    this.live.width = Math.round(r.width * d);
    this.live.height = Math.round(r.height * d);
    if (!this.fitted) this.fit();
    this.applyCamera();
    this.markLive();
  }

  /** viewport (or client, when `local`) coordinates → stack points */
  private toStack(x: number, y: number, local = false): Pt {
    const lx = local ? x : x - this.vpLeft;
    const ly = local ? y : y - this.vpTop;
    return { x: (lx - this.cam.x) / this.cam.s, y: (ly - this.cam.y) / this.cam.s };
  }

  private rectAt(p: Pt) {
    return this.rects.find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  }

  /* ---------- page canvases ---------- */

  attachPage(id: string, canvas: HTMLCanvasElement, k: number) {
    this.detachPage(id);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const off = this.doc.onPage(id, () => this.queueRedraw(id));
    this.pages.set(id, { canvas, ctx, k, off });
    this.drawPage(id);
  }

  detachPage(id: string) {
    const p = this.pages.get(id);
    if (!p) return;
    p.off();
    this.pages.delete(id);
  }

  private queueRedraw(id: string) {
    this.redrawQueue.add(id);
    this.requestFrame();
  }

  private drawPage(id: string) {
    const p = this.pages.get(id);
    if (!p) return;
    const { ctx, canvas, k } = p;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    paintStrokes(ctx, this.doc.getStrokes(id), this.hidden?.pageId === id ? this.hidden.ids : undefined);
  }

  /* ---------- frames ---------- */

  private markLive() {
    this.liveDirty = true;
    this.requestFrame();
  }

  private requestFrame() {
    if (!this.raf && !this.disposed) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (t: number) => {
    this.raf = 0;
    if (this.momentum) this.stepMomentum(t);
    for (const id of this.redrawQueue) this.drawPage(id);
    this.redrawQueue.clear();
    if (this.liveDirty) {
      this.liveDirty = false;
      this.drawLive();
    }
  };

  private toDevice(ctx: CanvasRenderingContext2D, rect: PageRect) {
    const d = deviceRatio();
    const { x, y, s } = this.cam;
    ctx.setTransform(d * s, 0, 0, d * s, d * (x + rect.x * s), d * (y + rect.y * s));
  }

  private drawLive() {
    const ctx = this.liveCtx;
    const d = deviceRatio();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.live.width, this.live.height);
    const a = this.active;
    this.live.style.opacity = a?.kind === "draw" && a.tool === "highlighter" ? String(HIGHLIGHTER_ALPHA) : "1";

    if (a?.kind === "draw") {
      this.toDevice(ctx, a.rect);
      const pts = a.shape ? a.shape.points : a.predicted.length ? [...a.points, ...a.predicted] : a.points;
      const outline = a.shape
        ? strokeOutline(pts, { tool: a.tool, size: a.size, pressure: hasPressure(pts), done: true })
        : strokeOutline(pts, { tool: a.tool, size: a.size, pressure: a.pen, done: false });
      ctx.fillStyle = a.color;
      ctx.fill(outlinePath(outline));
    } else if (a?.kind === "lasso" && a.path.length > 1) {
      this.toDevice(ctx, a.rect);
      ctx.beginPath();
      ctx.moveTo(a.path[0].x, a.path[0].y);
      for (const p of a.path) ctx.lineTo(p.x, p.y);
      ctx.lineWidth = 1.5 / this.cam.s;
      ctx.setLineDash([6 / this.cam.s, 4 / this.cam.s]);
      ctx.strokeStyle = "#3e63dd";
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const sel = this.selection;
    const rect = sel && this.rects.find((r) => r.id === sel.pageId);
    if (sel && rect) {
      const dx = a?.kind === "move" ? a.dx : 0;
      const dy = a?.kind === "move" ? a.dy : 0;
      this.toDevice(ctx, rect);
      if (a?.kind === "move") {
        ctx.save();
        ctx.translate(dx, dy);
        paintStrokes(
          ctx,
          this.doc.getStrokes(sel.pageId).filter((s) => sel.ids.has(s.id)),
        );
        ctx.restore();
      }
      const b = sel.bounds;
      ctx.lineWidth = 1.5 / this.cam.s;
      ctx.setLineDash([6 / this.cam.s, 4 / this.cam.s]);
      ctx.strokeStyle = "#3e63dd";
      ctx.strokeRect(b.minX + dx, b.minY + dy, b.maxX - b.minX, b.maxY - b.minY);
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(62, 99, 221, 0.06)";
      ctx.fillRect(b.minX + dx, b.minY + dy, b.maxX - b.minX, b.maxY - b.minY);
    }

    if (this.cursor) {
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.beginPath();
      ctx.arc(this.cursor.x, this.cursor.y, Math.max(1.5, this.cursor.r), 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
      ctx.stroke();
    }
  }

  /* ---------- pointer input ---------- */

  private pagePoint(e: PointerEvent, rect: PageRect, pen: boolean): InkPoint {
    const p = this.toStack(e.clientX, e.clientY);
    return { x: p.x - rect.x, y: p.y - rect.y, p: pen ? e.pressure || 0.5 : 0.5 };
  }

  private syncBusy() {
    this.doc.setBusy(Boolean(this.active || this.gesture || this.penDown));
  }

  private clearHold() {
    if (this.holdTimer) {
      clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
    this.holdOrigin = null;
  }

  private startHold(e: PointerEvent) {
    this.clearHold();
    const origin = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    this.holdOrigin = origin;
    this.holdTimer = setTimeout(() => {
      this.holdTimer = null;
      this.holdOrigin = null;
      if (this.disposed) return;
      this.abortTouchTool();
      this.penDown = false;
      this.gesture = null;
      this.touches.clear();
      this.syncBusy();
      this.cb.onToolWheel?.({ x: origin.x - this.vpLeft, y: origin.y - this.vpTop, vw: this.vw, vh: this.vh });
    }, 360);
  }

  private onDown = (e: PointerEvent) => {
    const r = this.viewport.getBoundingClientRect();
    this.vpLeft = r.left;
    this.vpTop = r.top;
    this.momentum = null;
    // Stylus barrel button / right-click opens the radial tool wheel right at the pointer
    if ((e.pointerType === "pen" || e.pointerType === "mouse") && (e.button === 2 || e.button === 5)) {
      e.preventDefault();
      this.clearHold();
      this.cancelActive();
      this.cb.onToolWheel?.({ x: e.clientX - this.vpLeft, y: e.clientY - this.vpTop, vw: this.vw, vh: this.vh });
      return;
    }
    if (e.pointerType === "touch") return this.touchDown(e);
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (this.active) return;
    if (e.pointerType === "pen") {
      this.penDown = true;
      this.palmReject();
    }
    if (!this.startTool(e)) {
      if (e.pointerType === "pen") this.penDown = false;
      this.syncBusy();
      return;
    }
    this.startHold(e);
  };

  private startTool(e: PointerEvent): boolean {
    const at = this.toStack(e.clientX, e.clientY);
    const rect = this.rectAt(at);
    if (!rect) {
      if (this.getTool().tool === "lasso") this.setSelection(null);
      return false;
    }
    e.preventDefault();
    try {
      this.viewport.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const tool = this.getTool();
    const pen = e.pointerType === "pen";
    const pt = this.pagePoint(e, rect, pen);
    if (tool.tool === "pen" || tool.tool === "highlighter") {
      this.active = {
        kind: "draw",
        pointerId: e.pointerId,
        rect,
        tool: tool.tool,
        color: tool.color,
        size: tool.size,
        points: [pt],
        predicted: [],
        pen,
        hold: { x: e.clientX, y: e.clientY },
        shape: null,
      };
      this.cursor = null;
      this.armShape(e);
    } else if (tool.tool === "eraser") {
      this.active = { kind: "erase", pointerId: e.pointerId, rect, start: this.doc.getStrokes(rect.id), removed: new Map(), added: new Map(), last: pt };
      this.eraseAt(pt);
      this.setCursor(e, tool.eraserSize);
    } else {
      const sel = this.selection;
      if (sel && sel.pageId === rect.id && inside(sel.bounds, pt)) {
        this.active = { kind: "move", pointerId: e.pointerId, rect, origin: pt, dx: 0, dy: 0 };
        this.hidden = { pageId: rect.id, ids: sel.ids };
        this.queueRedraw(rect.id);
      } else {
        this.setSelection(null);
        this.active = { kind: "lasso", pointerId: e.pointerId, rect, path: [pt] };
      }
    }
    this.syncBusy();
    this.markLive();
    return true;
  }

  private onMove = (e: PointerEvent) => {
    if (this.holdOrigin?.pointerId === e.pointerId && Math.hypot(e.clientX - this.holdOrigin.x, e.clientY - this.holdOrigin.y) > 7) {
      this.clearHold();
    }
    if (e.pointerType === "touch") {
      if (this.active?.pointerId === e.pointerId) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      else if (this.touches.has(e.pointerId)) return this.touchMove(e);
    }
    const a = this.active;
    if (!a || a.pointerId !== e.pointerId) {
      // Apple Pencil hover (iPad Pro M2 and later) and the mouse: show where the nib will land
      if (e.pointerType !== "touch" && e.buttons === 0) this.hover(e);
      return;
    }
    const events = (e.getCoalescedEvents?.() ?? []).length ? e.getCoalescedEvents() : [e];
    if (a.kind === "draw") {
      if (a.shape) {
        // snapped: the pen now drags the shape until it lifts
        const p = this.pagePoint(e, a.rect, a.pen);
        a.shape.to = { x: p.x, y: p.y };
        this.updateShape();
        return;
      }
      for (const ev of events) a.points.push(this.pagePoint(ev, a.rect, a.pen));
      a.predicted = (e.getPredictedEvents?.() ?? []).slice(0, 2).map((ev) => this.pagePoint(ev, a.rect, a.pen));
      if (Math.hypot(e.clientX - a.hold.x, e.clientY - a.hold.y) > SHAPE_HOLD_SLOP) this.armShape(e);
    } else if (a.kind === "erase") {
      for (const ev of events) {
        const p = this.pagePoint(ev, a.rect, false);
        // fill fast sweeps so nothing in between is skipped
        const step = Math.max(1, this.getTool().eraserSize / 2);
        const dist = Math.hypot(p.x - a.last.x, p.y - a.last.y);
        for (let t = step; t < dist; t += step) this.eraseAt({ x: a.last.x + ((p.x - a.last.x) * t) / dist, y: a.last.y + ((p.y - a.last.y) * t) / dist });
        this.eraseAt(p);
        a.last = p;
      }
      this.setCursor(e, this.getTool().eraserSize);
    } else if (a.kind === "lasso") {
      for (const ev of events) a.path.push(this.pagePoint(ev, a.rect, false));
    } else {
      const p = this.pagePoint(e, a.rect, false);
      a.dx = p.x - a.origin.x;
      a.dy = p.y - a.origin.y;
    }
    this.markLive();
  };

  private onUp = (e: PointerEvent) => {
    if (this.holdOrigin?.pointerId === e.pointerId) this.clearHold();
    if (e.pointerType === "touch") {
      if (this.constrainTouches.delete(e.pointerId)) {
        this.updateShape();
        return;
      }
      if (this.touches.has(e.pointerId)) this.touchUp(e);
      if (this.active?.pointerId !== e.pointerId) {
        this.syncBusy();
        return;
      }
    }
    if (e.pointerType === "pen") this.penDown = false;
    const a = this.active;
    if (!a || a.pointerId !== e.pointerId) {
      this.syncBusy();
      return;
    }
    this.active = null;
    if (a.kind === "draw") {
      this.endShape();
      if (a.points.length) {
        const stroke: InkStroke = { id: inkId(), tool: a.tool, color: a.color, size: a.size, points: simplify(a.points) };
        // the page canvas and the cleared live canvas update in the same frame: no flicker
        this.doc.applyStrokes({ kind: "strokes", pageId: a.rect.id, removed: [], added: [stroke] });
        if (a.shape) {
          // two undo steps: first back to the hand-drawn stroke, then no stroke
          const shaped: InkStroke = { ...stroke, id: inkId(), points: a.shape.points };
          this.doc.applyStrokes(strokeChange(a.rect.id, this.doc.getStrokes(a.rect.id), [stroke.id], [shaped]));
        }
      }
    } else if (a.kind === "erase") {
      this.doc.record({ kind: "strokes", pageId: a.rect.id, removed: [...a.removed.values()], added: [...a.added.values()] });
      if (e.pointerType !== "pen" || e.type === "pointercancel") this.cursor = null;
    } else if (a.kind === "lasso") {
      const strokes = this.doc.getStrokes(a.rect.id);
      const ids = lassoSelect(strokes, a.path, cachedBounds);
      this.setSelection(ids.length ? { pageId: a.rect.id, ids: new Set(ids), bounds: boundsOf(strokes, ids) } : null);
    } else if (a.kind === "move") {
      const sel = this.selection;
      this.hidden = null;
      if (sel && Math.abs(a.dx) + Math.abs(a.dy) > 0.3) {
        const strokes = this.doc.getStrokes(sel.pageId);
        const moved = strokes.filter((s) => sel.ids.has(s.id)).map((s) => translateStroke(s, a.dx, a.dy));
        this.doc.applyStrokes(strokeChange(sel.pageId, strokes, sel.ids, moved));
        const b = sel.bounds;
        this.selection = { ...sel, bounds: { minX: b.minX + a.dx, minY: b.minY + a.dy, maxX: b.maxX + a.dx, maxY: b.maxY + a.dy } };
      } else this.queueRedraw(a.rect.id);
    }
    this.syncBusy();
    this.markLive();
  };

  private onLeave = (e: PointerEvent) => {
    if (this.holdOrigin?.pointerId === e.pointerId) this.clearHold();
    if (e.pointerType !== "touch" && !this.active) {
      this.cursor = null;
      this.markLive();
    }
  };

  private hover(e: PointerEvent) {
    const tool = this.getTool();
    if (tool.tool === "lasso") {
      if (this.cursor) {
        this.cursor = null;
        this.markLive();
      }
      return;
    }
    if (e.pointerType === "mouse" && tool.tool !== "eraser") return; // the system cursor is enough
    this.setCursor(e, tool.tool === "eraser" ? tool.eraserSize : tool.size / 2);
    this.markLive();
  }

  private setCursor(e: PointerEvent, radiusPt: number) {
    this.cursor = { x: e.clientX - this.vpLeft, y: e.clientY - this.vpTop, r: radiusPt * this.cam.s };
  }

  private eraseAt(p: Pt) {
    const a = this.active;
    if (a?.kind !== "erase") return;
    const { eraser, eraserSize } = this.getTool();
    const strokes = this.doc.getStrokes(a.rect.id);
    const note = (s: InkStroke) => {
      if (a.added.has(s.id)) a.added.delete(s.id);
      else if (!a.removed.has(s.id)) a.removed.set(s.id, { index: a.start.indexOf(s), stroke: s });
    };
    if (eraser === "stroke") {
      const ids = new Set(strokesHit(strokes, p, eraserSize, cachedBounds));
      if (!ids.size) return;
      for (const s of strokes) if (ids.has(s.id)) note(s);
      this.doc.setStrokesLive(
        a.rect.id,
        strokes.filter((s) => !ids.has(s.id)),
      );
      return;
    }
    let changed = false;
    const next: InkStroke[] = [];
    for (const s of strokes) {
      const pieces = eraseFromStroke(s, p, eraserSize, cachedBounds(s));
      if (!pieces) {
        next.push(s);
        continue;
      }
      changed = true;
      note(s);
      for (const piece of pieces) {
        a.added.set(piece.id, piece);
        next.push(piece);
      }
    }
    if (changed) this.doc.setStrokesLive(a.rect.id, next);
  }

  /* ---------- draw and hold → shape ---------- */

  /** The pointer moved on (or the stroke began): wait for it to settle here. */
  private armShape(e: PointerEvent) {
    const a = this.active;
    if (a?.kind !== "draw" || a.shape) return;
    a.hold = { x: e.clientX, y: e.clientY };
    this.clearShapeTimer();
    if (this.getTool().shapes) this.shapeTimer = setTimeout(this.snapShape, SHAPE_HOLD_MS);
  }

  private clearShapeTimer() {
    if (this.shapeTimer) {
      clearTimeout(this.shapeTimer);
      this.shapeTimer = null;
    }
  }

  private snapShape = () => {
    this.shapeTimer = null;
    const a = this.active;
    if (this.disposed || a?.kind !== "draw" || a.shape) return;
    const opts: ShapeOptions = { axisSnapDeg: a.tool === "highlighter" ? 10 : 5 };
    const base = recognizeShape(a.points, opts);
    if (!base) return;
    const end = a.points[a.points.length - 1];
    a.shape = { base, from: { x: end.x, y: end.y }, to: { x: end.x, y: end.y }, opts, points: [] };
    a.predicted = [];
    this.updateShape();
  };

  private updateShape() {
    const a = this.active;
    if (a?.kind !== "draw" || !a.shape) return;
    const s = a.shape;
    const shape = adjustShape(s.base, s.from, s.to, { ...s.opts, constrain: this.shift || this.constrainTouches.size > 0 });
    s.points = shapePoints(shape);
    this.markLive();
  }

  private endShape() {
    this.clearShapeTimer();
    this.constrainTouches.clear();
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key !== "Shift" || this.shift === (e.type === "keydown")) return;
    this.shift = e.type === "keydown";
    this.updateShape();
  };

  private onBlur = () => {
    this.shift = false;
    this.updateShape();
  };

  /* ---------- selection ---------- */

  private setSelection(sel: Selection | null) {
    this.selection = sel;
    this.cb.onSelection(sel ? { count: sel.ids.size } : null);
    this.markLive();
  }

  clearSelection() {
    if (this.selection) this.setSelection(null);
  }

  deleteSelection() {
    const sel = this.selection;
    if (!sel) return;
    this.doc.applyStrokes(strokeChange(sel.pageId, this.doc.getStrokes(sel.pageId), sel.ids));
    this.setSelection(null);
  }

  recolorSelection(color: string) {
    const sel = this.selection;
    if (!sel) return;
    const strokes = this.doc.getStrokes(sel.pageId);
    const recolored = strokes.filter((s) => sel.ids.has(s.id)).map((s) => ({ ...s, color }));
    this.doc.applyStrokes(strokeChange(sel.pageId, strokes, sel.ids, recolored));
    this.markLive();
  }

  undo() {
    this.cancelActive();
    this.setSelection(null);
    this.doc.undo();
  }

  redo() {
    this.cancelActive();
    this.setSelection(null);
    this.doc.redo();
  }

  private cancelActive() {
    const a = this.active;
    if (a?.kind === "erase") this.doc.record({ kind: "strokes", pageId: a.rect.id, removed: [...a.removed.values()], added: [...a.added.values()] });
    if (a?.kind === "move") this.hidden = null;
    this.endShape();
    this.penDown = false;
    this.active = null;
    this.syncBusy();
    this.markLive();
  }

  private abortTouchTool() {
    const a = this.active;
    if (!a) return;
    if (a.kind === "erase") this.doc.setStrokesLive(a.rect.id, a.start);
    if (a.kind === "move") {
      this.hidden = null;
      this.queueRedraw(a.rect.id);
    }
    this.endShape();
    this.active = null;
    this.syncBusy();
    this.markLive();
  }

  /* ---------- touch: scroll, pinch, two/three-finger taps ---------- */

  /** A pen came down: a resting palm must not have scrolled the page. */
  private palmReject() {
    const g = this.gesture;
    if (g && performance.now() - g.t0 < 1000) {
      this.cam = { ...g.startCam };
      this.applyCamera();
    }
    this.gesture = null;
    this.touches.clear();
    this.syncBusy();
  }

  private touchDown(e: PointerEvent) {
    const a = this.active;
    if (a?.kind === "draw" && a.shape && a.pointerId !== e.pointerId) {
      // a fingertip (not a palm) while a snapped shape is held: constrain it
      e.preventDefault();
      if (e.width <= 55 && e.height <= 55) {
        this.constrainTouches.add(e.pointerId);
        this.updateShape();
      }
      return;
    }
    if (this.penDown && this.active) return; // palm while writing
    this.penDown = false;
    e.preventDefault();
    try {
      this.viewport.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!this.gesture) {
      this.gesture = { t0: performance.now(), maxTouches: 0, moved: 0, panning: false, startCam: { ...this.cam }, pinch: null, samples: [] };
    }
    const g = this.gesture;
    g.maxTouches = Math.max(g.maxTouches, this.touches.size);

    const tool = this.getTool();
    if (this.touches.size === 1 && g.maxTouches === 1) {
      if (e.width <= 55 && e.height <= 55) this.startHold(e);
      if (tool.fingerDraws && !this.active) {
        this.startTool(e);
        this.syncBusy();
        return;
      }
    } else {
      this.clearHold();
    }

    // a second finger while finger-drawing/erasing/lasso/moving transitions into a two-finger pinch/pan
    if (this.touches.size >= 2 && this.active && this.touches.has(this.active.pointerId)) {
      this.abortTouchTool();
    } else if (this.active) {
      this.syncBusy();
      return;
    }

    g.pinch = this.touches.size >= 2 ? this.pinchStart() : null;
    this.syncBusy();
  }

  private pinchStart() {
    const [a, b] = [...this.touches.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2 - this.vpLeft, y: (a.y + b.y) / 2 - this.vpTop }, cam: { ...this.cam } };
  }

  private touchMove(e: PointerEvent) {
    const prev = this.touches.get(e.pointerId);
    const g = this.gesture;
    if (!prev || !g) return;
    const cur = { x: e.clientX, y: e.clientY };
    this.touches.set(e.pointerId, cur);
    g.moved += Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (this.touches.size === 1) {
      if (!g.panning && g.moved < PAN_SLOP) return;
      g.panning = true;
      this.cam.x += cur.x - prev.x;
      this.cam.y += cur.y - prev.y;
      const t = performance.now();
      g.samples.push({ t, x: this.cam.x, y: this.cam.y });
      while (g.samples.length > 2 && t - g.samples[0].t > 100) g.samples.shift();
    } else if (g.pinch) {
      const [a, b] = [...this.touches.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2 - this.vpLeft, y: (a.y + b.y) / 2 - this.vpTop };
      const p = g.pinch;
      const min = this.fitScale() * 0.5;
      const s = Math.max(min, Math.min(MAX_SCALE, (p.cam.s * dist) / p.dist));
      const px = (p.mid.x - p.cam.x) / p.cam.s;
      const py = (p.mid.y - p.cam.y) / p.cam.s;
      this.cam = { s, x: mid.x - px * s, y: mid.y - py * s };
      g.samples = [];
    }
    this.applyCamera();
  }

  private touchUp(e: PointerEvent) {
    this.touches.delete(e.pointerId);
    const g = this.gesture;
    if (!g) return;
    if (this.touches.size >= 2) g.pinch = this.pinchStart();
    else if (this.touches.size === 1) {
      g.pinch = null;
      g.samples = [];
    }
    if (this.touches.size) return;
    this.gesture = null;
    const quick = performance.now() - g.t0 < TAP_MS && g.moved < TAP_SLOP * g.maxTouches;
    if (quick && g.maxTouches === 2) this.undo();
    else if (quick && g.maxTouches === 3) this.redo();
    else if (g.samples.length >= 2) {
      const a = g.samples[0];
      const b = g.samples[g.samples.length - 1];
      const dt = b.t - a.t;
      if (dt > 0) {
        const vx = (b.x - a.x) / dt;
        const vy = (b.y - a.y) / dt;
        if (Math.hypot(vx, vy) > 0.25) {
          this.momentum = { vx, vy, t: performance.now() };
          this.requestFrame();
        }
      }
    }
    this.syncBusy();
  }

  private stepMomentum(t: number) {
    const m = this.momentum;
    if (!m) return;
    const dt = Math.min(32, t - m.t);
    m.t = t;
    this.cam.x += m.vx * dt;
    this.cam.y += m.vy * dt;
    const decay = Math.pow(0.995, dt);
    m.vx *= decay;
    m.vy *= decay;
    const before = { x: this.cam.x, y: this.cam.y };
    this.applyCamera();
    if (before.x !== this.cam.x) m.vx = 0;
    if (before.y !== this.cam.y) m.vy = 0;
    if (Math.hypot(m.vx, m.vy) < 0.02) this.momentum = null;
    else this.requestFrame();
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.vh : 1;
    const dx = e.deltaX * unit;
    const dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) this.zoomAt(e.clientX - this.vpLeft, e.clientY - this.vpTop, Math.exp(-dy * 0.01));
    else {
      this.cam.x -= e.shiftKey && !dx ? dy : dx;
      this.cam.y -= e.shiftKey && !dx ? 0 : dy;
    }
    this.applyCamera();
  };
}

/* ---------- helpers ---------- */

const prevent = (e: Event) => e.preventDefault();
const preventMulti = (e: TouchEvent) => {
  if (e.touches.length > 1) e.preventDefault();
};

const inside = (b: Bounds, p: Pt) => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;

function boundsOf(strokes: InkStroke[], ids: string[]): Bounds {
  const set = new Set(ids);
  return unionBounds(strokes.filter((s) => set.has(s.id)).map(cachedBounds)) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };
}

/** Drops points closer than 0.15 pt to the previous one (240 Hz input repeats a lot when slow). */
function simplify(points: InkPoint[]): InkPoint[] {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = out[out.length - 1];
    const b = points[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) >= 0.15) out.push(b);
  }
  out.push(points[points.length - 1]);
  return out;
}
