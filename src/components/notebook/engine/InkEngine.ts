"use client";

import { getRepository } from "@/lib/data";
import { buildClip, getNotebookClipboard, instantiateClip, setNotebookClipboard } from "@/lib/ink/clipboard";
import { eraseFromStroke, lassoSelect, strokesHit, translateStroke, type Pt } from "@/lib/ink/hit";
import { itemChange, strokeChange } from "@/lib/ink/history";
import {
  collectPointerSamples,
  filterPredictedSamples,
  isPalmContact,
  secondTouchAction,
  shouldRecoverStaleActive,
} from "@/lib/ink/input";
import { itemBounds, lassoSelectItems, translateItem, type PageItem } from "@/lib/ink/items";
import { HIGHLIGHTER_ALPHA, inkId, strokeBounds, unionBounds, type Bounds, type InkPoint, type InkStroke, type InkTool } from "@/lib/ink/model";
import { MM_PT, onRulerBody, projectOntoLine, RULER_WIDTH, rulerDegrees, rulerEdgeAt, snapRulerAngle, type Ruler } from "@/lib/ink/ruler";
import { adjustShape, recognizeShape, shapePoints, type Shape, type ShapeOptions } from "@/lib/ink/shape";
import { hasPressure, strokeOutline } from "@/lib/ink/stroke";
import {
  computeCornerScale,
  computeRotateAngle,
  hitSelectionHandle,
  oppositeCorner,
  rotateItem,
  rotatePoint,
  rotateStroke,
  scaleItem,
  scalePoint,
  scaleStroke,
  selectionHandles,
  type ScaleCorner,
} from "@/lib/ink/transform";
import type { ImageStore } from "../image/imageStore";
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
  tool: "pen" | "highlighter" | "text" | "eraser" | "lasso";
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
  itemIds: Set<string>;
  bounds: Bounds;
}

export interface EngineCallbacks {
  onVisible: (ids: string[]) => void;
  onRenderScale: (scale: number) => void;
  onCurrentPage: (id: string | null) => void;
  onSelection: (sel: { count: number } | null) => void;
  onToolWheel?: (pt: { x: number; y: number; vw: number; vh: number }) => void;
  onTextTap?: (pageId: string, pt: Pt) => void;
  onCanvasPointerDown?: () => void;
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
      pointerType: string;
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
      /** started at the ruler: every point goes onto this line (page points) */
      lock: { o: Pt; dir: Pt } | null;
    }
  | {
      kind: "erase";
      pointerId: number;
      pointerType: string;
      rect: PageRect;
      start: InkStroke[];
      removed: Map<string, { index: number; stroke: InkStroke }>;
      added: Map<string, InkStroke>;
      last: Pt;
    }
  | { kind: "lasso"; pointerId: number; pointerType: string; rect: PageRect; path: Pt[] }
  | { kind: "move"; pointerId: number; pointerType: string; rect: PageRect; origin: Pt; dx: number; dy: number }
  | { kind: "scale"; pointerId: number; pointerType: string; rect: PageRect; corner: ScaleCorner; pivot: Pt; sx: number; sy: number; last: Pt }
  | { kind: "rotate"; pointerId: number; pointerType: string; rect: PageRect; center: Pt; startAngle: number; angle: number; last: Pt };

interface TouchPt {
  x: number;
  y: number;
}

/** Moving (one pointer) or rotating (two) the ruler; positions in viewport px. */
interface RulerGesture {
  pointers: Map<number, TouchPt>;
  touch: boolean;
  t0: number;
  /** the ruler before the gesture (a pen landing right after a palm puts it back) */
  start: Ruler;
  base: { cx: number; cy: number; raw: number; a: TouchPt; b: TouchPt | null };
}

interface Gesture {
  t0: number;
  maxTouches: number;
  moved: number;
  panning: boolean;
  startClient: TouchPt;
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
  private ruler: Ruler | null = null;
  private lastRuler: Ruler | null = null;
  /** the ruler's angle before snapping to 0/45/90° */
  private rulerRaw = 0;
  private rulerCtx: CanvasRenderingContext2D;
  private rulerDirty = false;
  private rulerScale = 0;
  private rulerGesture: RulerGesture | null = null;
  private ro: ResizeObserver;
  private disposed = false;

  constructor(
    private doc: NotebookDoc,
    private viewport: HTMLElement,
    private stack: HTMLElement,
    private live: HTMLCanvasElement,
    /** the ruler, over everything else */
    private overlay: HTMLCanvasElement,
    private cb: EngineCallbacks,
    private getTool: () => ToolState,
  ) {
    this.liveCtx = live.getContext("2d") as CanvasRenderingContext2D;
    this.rulerCtx = overlay.getContext("2d") as CanvasRenderingContext2D;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(viewport);
    viewport.addEventListener("pointerdown", this.onDown);
    viewport.addEventListener("pointermove", this.onMove);
    viewport.addEventListener("pointerup", this.onUp);
    viewport.addEventListener("pointercancel", this.onUp);
    viewport.addEventListener("lostpointercapture", this.onLostCapture);
    viewport.addEventListener("pointerleave", this.onLeave);
    viewport.addEventListener("wheel", this.onWheel, { passive: false });
    viewport.addEventListener("contextmenu", preventNonItem);
    // Safari's own pinch-zoom and scroll of the page
    viewport.addEventListener("gesturestart", prevent as EventListener, { passive: false });
    viewport.addEventListener("gesturechange", prevent as EventListener, { passive: false });
    viewport.addEventListener("gestureend", prevent as EventListener, { passive: false });
    viewport.addEventListener("touchstart", preventNonItem, { passive: false });
    viewport.addEventListener("touchmove", preventNonItem, { passive: false });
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
    v.removeEventListener("lostpointercapture", this.onLostCapture);
    v.removeEventListener("pointerleave", this.onLeave);
    v.removeEventListener("wheel", this.onWheel);
    v.removeEventListener("contextmenu", preventNonItem);
    v.removeEventListener("gesturestart", prevent as EventListener);
    v.removeEventListener("gesturechange", prevent as EventListener);
    v.removeEventListener("gestureend", prevent as EventListener);
    v.removeEventListener("touchstart", preventNonItem);
    v.removeEventListener("touchmove", preventNonItem);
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
    this.overlay.width = 0;
    this.overlay.height = 0;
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
    if (this.ruler && this.cam.s !== this.rulerScale) this.markRuler(); // its mm marks follow the zoom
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
    this.overlay.width = this.live.width;
    this.overlay.height = this.live.height;
    if (!this.fitted) this.fit();
    this.applyCamera();
    this.markLive();
    if (this.ruler) this.placeRuler(this.ruler);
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

  /** Page and page-point coordinates under a client (viewport) coordinate, if over a page. */
  pageAtClient(clientX: number, clientY: number): { pageId: string; pt: Pt } | null {
    const r = this.viewport.getBoundingClientRect();
    this.vpLeft = r.left;
    this.vpTop = r.top;
    const at = this.toStack(clientX, clientY);
    const rect = this.rectAt(at);
    return rect ? { pageId: rect.id, pt: { x: at.x - rect.x, y: at.y - rect.y } } : null;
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
    if (this.rulerDirty) {
      this.rulerDirty = false;
      this.drawRuler();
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

    if (a?.kind === "draw") {
      this.toDevice(ctx, a.rect);
      const pts = a.shape ? a.shape.points : a.predicted.length ? [...a.points, ...a.predicted] : a.points;
      const outline = a.shape
        ? strokeOutline(pts, { tool: a.tool, size: a.size, pressure: hasPressure(pts), done: true })
        : strokeOutline(pts, { tool: a.tool, size: a.size, pressure: a.pen, done: false });
      ctx.globalAlpha = a.tool === "highlighter" ? HIGHLIGHTER_ALPHA : 1;
      ctx.fillStyle = a.color;
      ctx.fill(outlinePath(outline));
      ctx.globalAlpha = 1;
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
      this.toDevice(ctx, rect);
      const b = sel.bounds;
      const bw = b.maxX - b.minX;
      const s = this.cam.s;

      const drawBoxAndHandles = (box: Bounds, showHandles: boolean) => {
        ctx.lineWidth = 1.5 / s;
        ctx.setLineDash([6 / s, 4 / s]);
        ctx.strokeStyle = "#3e63dd";
        ctx.strokeRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(62, 99, 221, 0.06)";
        ctx.fillRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
        if (!showHandles) return;
        const h = selectionHandles(box, s);
        const topMidX = (box.minX + box.maxX) / 2;
        // stem to rotate handle
        ctx.beginPath();
        ctx.moveTo(topMidX, box.minY);
        ctx.lineTo(h.rotate.x, h.rotate.y);
        ctx.lineWidth = 1.5 / s;
        ctx.strokeStyle = "#3e63dd";
        ctx.stroke();
        // 4 corner scale handles
        const cr = 5.5 / s;
        for (const k of ["nw", "ne", "sw", "se"] as const) {
          const p = h[k];
          ctx.beginPath();
          ctx.arc(p.x, p.y, cr, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 2 / s;
          ctx.strokeStyle = "#3e63dd";
          ctx.stroke();
        }
        // rotate handle
        const rr = 6.5 / s;
        ctx.beginPath();
        ctx.arc(h.rotate.x, h.rotate.y, rr, 0, Math.PI * 2);
        ctx.fillStyle = "#3e63dd";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(h.rotate.x, h.rotate.y, 2.2 / s, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      };

      if (a?.kind === "move") {
        ctx.save();
        ctx.translate(a.dx, a.dy);
        if (sel.ids.size) {
          paintStrokes(
            ctx,
            this.doc.getStrokes(sel.pageId).filter((st) => sel.ids.has(st.id)),
          );
        }
        drawBoxAndHandles(b, false);
        ctx.restore();
      } else if (a?.kind === "scale") {
        if (sel.ids.size) {
          ctx.save();
          ctx.translate(a.pivot.x, a.pivot.y);
          ctx.scale(a.sx, a.sy);
          ctx.translate(-a.pivot.x, -a.pivot.y);
          paintStrokes(
            ctx,
            this.doc.getStrokes(sel.pageId).filter((st) => sel.ids.has(st.id)),
          );
          ctx.restore();
        }
        const p0 = scalePoint({ x: b.minX, y: b.minY }, a.pivot, a.sx, a.sy);
        const p1 = scalePoint({ x: b.maxX, y: b.maxY }, a.pivot, a.sx, a.sy);
        drawBoxAndHandles(
          { minX: Math.min(p0.x, p1.x), minY: Math.min(p0.y, p1.y), maxX: Math.max(p0.x, p1.x), maxY: Math.max(p0.y, p1.y) },
          true,
        );
      } else if (a?.kind === "rotate") {
        ctx.save();
        ctx.translate(a.center.x, a.center.y);
        ctx.rotate(a.angle);
        ctx.translate(-a.center.x, -a.center.y);
        if (sel.ids.size) {
          paintStrokes(
            ctx,
            this.doc.getStrokes(sel.pageId).filter((st) => sel.ids.has(st.id)),
          );
        }
        drawBoxAndHandles(b, true);
        ctx.restore();

        // Live rotation angle pill above the selection
        const deg = Math.round((a.angle * 180) / Math.PI);
        const label = `${deg}°`;
        ctx.save();
        ctx.setTransform(d, 0, 0, d, 0, 0);
        const top = rotatePoint({ x: b.minX + bw / 2, y: b.minY - 46 / s }, a.center, a.angle);
        const sx = this.cam.x + (rect.x + top.x) * s;
        const sy = this.cam.y + (rect.y + top.y) * s;
        ctx.font = "600 12px system-ui, sans-serif";
        const tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
        ctx.beginPath();
        ctx.roundRect(sx - tw / 2, sy - 10, tw, 20, 10);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, sx, sy);
        ctx.restore();
      } else {
        drawBoxAndHandles(b, true);
      }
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
      if (this.disposed || this.active) return;
      this.penDown = false;
      this.gesture = null;
      this.touches.clear();
      this.syncBusy();
      this.cb.onToolWheel?.({ x: origin.x - this.vpLeft, y: origin.y - this.vpTop, vw: this.vw, vh: this.vh });
    }, 360);
  }

  private onDown = (e: PointerEvent) => {
    if (isItemTarget(e.target)) return;
    this.cb.onCanvasPointerDown?.();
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
    if (e.pointerType === "pen") {
      this.penDown = true;
      this.palmReject();
    }
    if (this.active) {
      if (shouldRecoverStaleActive(this.active.pointerType, e.pointerType)) {
        if (this.active.pointerType === "touch") this.abortTouchTool();
        else this.finishActive(this.active.pointerType, false);
      } else {
        return;
      }
    }
    if (this.rulerGesture) return;
    if (e.pointerType === "mouse" && this.onRuler(e)) return this.startRulerGesture(e, false);
    if (!this.startTool(e)) {
      if (e.pointerType === "pen") this.penDown = false;
      this.syncBusy();
      return;
    }
  };

  private startTool(e: PointerEvent): boolean {
    const at = this.toStack(e.clientX, e.clientY);
    const tool = this.getTool();
    // Check selection corner / rotate handles first (rotate handle may sit slightly above the page top edge)
    if (tool.tool === "lasso" && this.selection) {
      const sel = this.selection;
      const selRect = this.rects.find((r) => r.id === sel.pageId);
      if (selRect) {
        const pt = { x: at.x - selRect.x, y: at.y - selRect.y };
        const handle = hitSelectionHandle(sel.bounds, pt, this.cam.s);
        if (handle) {
          e.preventDefault();
          try {
            this.viewport.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          if (handle === "rotate") {
            const center = { x: (sel.bounds.minX + sel.bounds.maxX) / 2, y: (sel.bounds.minY + sel.bounds.maxY) / 2 };
            const startAngle = Math.atan2(pt.y - center.y, pt.x - center.x);
            this.active = { kind: "rotate", pointerId: e.pointerId, pointerType: e.pointerType, rect: selRect, center, startAngle, angle: 0, last: pt };
          } else {
            const pivot = oppositeCorner(sel.bounds, handle);
            this.active = { kind: "scale", pointerId: e.pointerId, pointerType: e.pointerType, rect: selRect, corner: handle, pivot, sx: 1, sy: 1, last: pt };
          }
          if (sel.ids.size) {
            this.hidden = { pageId: selRect.id, ids: sel.ids };
            this.queueRedraw(selRect.id);
          }
          this.syncBusy();
          this.markLive();
          return true;
        }
      }
    }
    const rect = this.rectAt(at);
    if (!rect) {
      if (tool.tool === "lasso") this.setSelection(null);
      return false;
    }
    e.preventDefault();
    try {
      this.viewport.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (tool.tool === "text") {
      const pt = this.pagePoint(e, rect, false);
      this.cb.onTextTap?.(rect.id, { x: pt.x, y: pt.y });
      return false;
    }
    const pen = e.pointerType === "pen";
    let pt = this.pagePoint(e, rect, pen);
    if (tool.tool === "pen" || tool.tool === "highlighter") {
      const lock = this.rulerLock(e, rect, tool.size);
      if (lock) pt = lockPoint(pt, lock);
      this.active = {
        kind: "draw",
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        rect,
        tool: tool.tool,
        color: tool.color,
        size: tool.size,
        points: [pt],
        predicted: [],
        pen,
        hold: { x: e.clientX, y: e.clientY },
        shape: null,
        lock,
      };
      this.cursor = null;
      this.armShape(e);
    } else if (tool.tool === "eraser") {
      this.active = { kind: "erase", pointerId: e.pointerId, pointerType: e.pointerType, rect, start: this.doc.getStrokes(rect.id), removed: new Map(), added: new Map(), last: pt };
      this.eraseAt(pt);
      this.setCursor(e, tool.eraserSize);
    } else {
      const sel = this.selection;
      if (sel && sel.pageId === rect.id && inside(sel.bounds, pt)) {
        this.active = { kind: "move", pointerId: e.pointerId, pointerType: e.pointerType, rect, origin: pt, dx: 0, dy: 0 };
        if (sel.ids.size) {
          this.hidden = { pageId: rect.id, ids: sel.ids };
          this.queueRedraw(rect.id);
        }
      } else {
        this.setSelection(null);
        this.active = { kind: "lasso", pointerId: e.pointerId, pointerType: e.pointerType, rect, path: [pt] };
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
    if (this.rulerGesture?.pointers.has(e.pointerId)) return this.rulerMove(e);
    if (e.pointerType === "touch") {
      if (this.active?.pointerId === e.pointerId) {
        const prev = this.touches.get(e.pointerId);
        const cur = { x: e.clientX, y: e.clientY };
        if (prev && this.gesture) this.gesture.moved += Math.hypot(cur.x - prev.x, cur.y - prev.y);
        this.touches.set(e.pointerId, cur);
      } else if (this.touches.has(e.pointerId)) return this.touchMove(e);
    }
    const a = this.active;
    if (!a || a.pointerId !== e.pointerId) {
      // Apple Pencil hover (iPad Pro M2 and later) and the mouse: show where the nib will land
      if (e.pointerType !== "touch" && e.buttons === 0) this.hover(e);
      return;
    }
    if (e.pointerType === "mouse" && e.buttons === 0) {
      this.finishActive(e.pointerType, false);
      this.hover(e);
      return;
    }
    const events = collectPointerSamples(e, e.getCoalescedEvents?.());
    if (a.kind === "draw") {
      if (a.shape) {
        // snapped: the pen now drags the shape until it lifts
        const p = this.pagePoint(e, a.rect, a.pen);
        a.shape.to = { x: p.x, y: p.y };
        this.updateShape();
        return;
      }
      for (const ev of events) a.points.push(lockPoint(this.pagePoint(ev, a.rect, a.pen), a.lock));
      a.predicted = filterPredictedSamples(e, e.getPredictedEvents?.()).map((ev) => lockPoint(this.pagePoint(ev, a.rect, a.pen), a.lock));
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
    } else if (a.kind === "move") {
      const p = this.pagePoint(e, a.rect, false);
      a.dx = p.x - a.origin.x;
      a.dy = p.y - a.origin.y;
      this.previewSelectedItems(a.dx, a.dy);
    } else if (a.kind === "scale") {
      const p = this.pagePoint(e, a.rect, false);
      a.last = { x: p.x, y: p.y };
      this.updateActiveTransform();
    } else if (a.kind === "rotate") {
      const p = this.pagePoint(e, a.rect, false);
      a.last = { x: p.x, y: p.y };
      this.updateActiveTransform();
    }
    this.markLive();
  };

  private onLostCapture = (e: PointerEvent) => {
    if (this.active?.pointerId === e.pointerId) {
      if (e.pointerType === "pen") this.penDown = false;
      this.finishActive(e.pointerType, true);
    }
  };

  private onUp = (e: PointerEvent) => {
    if (this.holdOrigin?.pointerId === e.pointerId) this.clearHold();
    const rg = this.rulerGesture;
    if (rg?.pointers.delete(e.pointerId)) {
      if (rg.pointers.size) this.rebaseRuler();
      else this.rulerGesture = null;
      return;
    }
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
    this.finishActive(e.pointerType, e.type === "pointercancel");
  };

  private finishActive(pointerType: string, isCancel: boolean) {
    const a = this.active;
    if (!a) {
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
      if (pointerType !== "pen" || isCancel) this.cursor = null;
    } else if (a.kind === "lasso") {
      const strokes = this.doc.getStrokes(a.rect.id);
      const items = this.doc.getItems(a.rect.id);
      const ids = lassoSelect(strokes, a.path, cachedBounds);
      const itemIds = lassoSelectItems(items, a.path);
      this.setSelection(
        ids.length || itemIds.length
          ? { pageId: a.rect.id, ids: new Set(ids), itemIds: new Set(itemIds), bounds: selectionBounds(strokes, ids, items, itemIds) }
          : null,
      );
    } else if (a.kind === "move") {
      const sel = this.selection;
      this.hidden = null;
      this.clearSelectedItemPreview();
      if (sel && Math.abs(a.dx) + Math.abs(a.dy) > 0.3) {
        const strokes = this.doc.getStrokes(sel.pageId);
        const movedStrokes = strokes.filter((s) => sel.ids.has(s.id)).map((s) => translateStroke(s, a.dx, a.dy));
        const items = this.doc.getItems(sel.pageId);
        const movedItems = items.filter((it) => sel.itemIds.has(it.id)).map((it) => translateItem(it, a.dx, a.dy));
        this.doc.applyContent({
          kind: "content",
          pageId: sel.pageId,
          strokes: sel.ids.size ? strokeChange(sel.pageId, strokes, sel.ids, movedStrokes) : undefined,
          items: sel.itemIds.size ? itemChange(sel.pageId, items, sel.itemIds, movedItems) : undefined,
        });
        const b = sel.bounds;
        this.selection = { ...sel, bounds: { minX: b.minX + a.dx, minY: b.minY + a.dy, maxX: b.maxX + a.dx, maxY: b.maxY + a.dy } };
      } else this.queueRedraw(a.rect.id);
    } else if (a.kind === "scale") {
      const sel = this.selection;
      this.hidden = null;
      this.clearSelectedItemPreview();
      if (sel && (Math.abs(a.sx - 1) > 1e-3 || Math.abs(a.sy - 1) > 1e-3)) {
        const strokes = this.doc.getStrokes(sel.pageId);
        const scaledStrokes = strokes.filter((s) => sel.ids.has(s.id)).map((s) => scaleStroke(s, a.pivot, a.sx, a.sy));
        const items = this.doc.getItems(sel.pageId);
        const scaledItems = items.filter((it) => sel.itemIds.has(it.id)).map((it) => scaleItem(it, a.pivot, a.sx, a.sy));
        this.doc.applyContent({
          kind: "content",
          pageId: sel.pageId,
          strokes: sel.ids.size ? strokeChange(sel.pageId, strokes, sel.ids, scaledStrokes) : undefined,
          items: sel.itemIds.size ? itemChange(sel.pageId, items, sel.itemIds, scaledItems) : undefined,
        });
        this.selection = {
          ...sel,
          bounds: selectionBounds(this.doc.getStrokes(sel.pageId), [...sel.ids], this.doc.getItems(sel.pageId), [...sel.itemIds]),
        };
      } else this.queueRedraw(a.rect.id);
    } else if (a.kind === "rotate") {
      const sel = this.selection;
      this.hidden = null;
      this.clearSelectedItemPreview();
      if (sel && Math.abs(a.angle) > 1e-3) {
        const strokes = this.doc.getStrokes(sel.pageId);
        const rotatedStrokes = strokes.filter((s) => sel.ids.has(s.id)).map((s) => rotateStroke(s, a.center, a.angle));
        const items = this.doc.getItems(sel.pageId);
        const rotatedItems = items.filter((it) => sel.itemIds.has(it.id)).map((it) => rotateItem(it, a.center, a.angle));
        this.doc.applyContent({
          kind: "content",
          pageId: sel.pageId,
          strokes: sel.ids.size ? strokeChange(sel.pageId, strokes, sel.ids, rotatedStrokes) : undefined,
          items: sel.itemIds.size ? itemChange(sel.pageId, items, sel.itemIds, rotatedItems) : undefined,
        });
        this.selection = {
          ...sel,
          bounds: selectionBounds(this.doc.getStrokes(sel.pageId), [...sel.ids], this.doc.getItems(sel.pageId), [...sel.itemIds]),
        };
      } else this.queueRedraw(a.rect.id);
    }
    this.syncBusy();
    this.markLive();
  }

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
      if (e.pointerType === "mouse") {
        const sel = this.selection;
        const selRect = sel && this.rects.find((r) => r.id === sel.pageId);
        if (sel && selRect) {
          const at = this.toStack(e.clientX, e.clientY);
          const pt = { x: at.x - selRect.x, y: at.y - selRect.y };
          const h = hitSelectionHandle(sel.bounds, pt, this.cam.s);
          this.viewport.style.cursor =
            h === "rotate"
              ? "grab"
              : h === "nw" || h === "se"
                ? "nwse-resize"
                : h === "ne" || h === "sw"
                  ? "nesw-resize"
                  : inside(sel.bounds, pt)
                    ? "move"
                    : "crosshair";
        } else {
          this.viewport.style.cursor = "crosshair";
        }
      }
      return;
    }
    if (tool.tool === "text") {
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
    if (a?.kind !== "draw" || a.shape || a.lock) return;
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
    this.updateActiveTransform();
  };

  private onBlur = () => {
    this.shift = false;
    this.clearHold();
    this.penDown = false;
    this.gesture = null;
    this.touches.clear();
    this.rulerGesture = null;
    if (this.active) {
      this.finishActive(this.active.pointerType, true);
      return;
    }
    this.syncBusy();
  };

  private updateActiveTransform() {
    const a = this.active;
    const sel = this.selection;
    if (!a || !sel) return;
    if (a.kind === "scale") {
      // Keep aspect ratio by default; hold Shift for free non-uniform scaling
      const res = computeCornerScale(sel.bounds, a.corner, a.last, !this.shift);
      a.sx = res.sx;
      a.sy = res.sy;
      this.previewScaleSelectedItems(a.pivot, a.sx, a.sy);
      this.markLive();
    } else if (a.kind === "rotate") {
      a.angle = computeRotateAngle(a.center, a.startAngle, a.last, this.shift);
      this.previewRotateSelectedItems(a.center, a.angle);
      this.markLive();
    }
  }

  /* ---------- ruler ---------- */

  /** Show or hide the ruler (it comes back where it was). */
  setRuler(on: boolean) {
    if (on === !!this.ruler) return;
    this.rulerGesture = null;
    if (on) {
      const r = this.lastRuler ?? { cx: this.vw / 2, cy: this.vh / 2, angle: 0 };
      this.rulerRaw = r.angle;
      this.placeRuler(r);
    } else {
      this.lastRuler = this.ruler;
      this.ruler = null;
      this.markRuler();
    }
  }

  /** Move the ruler, keeping its centre on screen (its ends then always stay off screen). */
  private placeRuler(r: Ruler) {
    this.ruler = {
      cx: Math.max(0, Math.min(this.vw, r.cx)),
      cy: Math.max(0, Math.min(this.vh, r.cy)),
      angle: r.angle,
    };
    this.markRuler();
  }

  private markRuler() {
    this.rulerDirty = true;
    this.requestFrame();
  }

  private localPt(e: { clientX: number; clientY: number }): TouchPt {
    return { x: e.clientX - this.vpLeft, y: e.clientY - this.vpTop };
  }

  private onRuler(e: { clientX: number; clientY: number }) {
    return !!this.ruler && onRulerBody(this.ruler, this.localPt(e));
  }

  private startRulerGesture(e: PointerEvent, touch: boolean) {
    if (!this.ruler) return;
    e.preventDefault();
    try {
      this.viewport.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    this.clearHold();
    this.momentum = null;
    this.rulerGesture = {
      pointers: new Map([[e.pointerId, this.localPt(e)]]),
      touch,
      t0: performance.now(),
      start: { ...this.ruler },
      base: { cx: 0, cy: 0, raw: 0, a: { x: 0, y: 0 }, b: null },
    };
    this.rebaseRuler();
  }

  /** Pointers changed: measure the rest of the gesture from here. */
  private rebaseRuler() {
    const rg = this.rulerGesture;
    const r = this.ruler;
    if (!rg || !r) return;
    const [a, b] = [...rg.pointers.values()];
    rg.base = { cx: r.cx, cy: r.cy, raw: this.rulerRaw, a: { ...a }, b: b ? { ...b } : null };
  }

  private rulerMove(e: PointerEvent) {
    const rg = this.rulerGesture;
    if (!rg || !this.ruler) return;
    rg.pointers.set(e.pointerId, this.localPt(e));
    const [a, b] = [...rg.pointers.values()];
    const base = rg.base;
    if (!b || !base.b) {
      this.placeRuler({ cx: base.cx + a.x - base.a.x, cy: base.cy + a.y - base.a.y, angle: this.ruler.angle });
      return;
    }
    // two fingers: turn by as much as the line between them turned, about their midpoint, which it follows
    const turnBy = Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(base.b.y - base.a.y, base.b.x - base.a.x);
    const raw = base.raw + turnBy;
    const angle = snapRulerAngle(raw);
    const by = angle - base.raw; // the turn actually shown (after snapping)
    const m0 = { x: (base.a.x + base.b.x) / 2, y: (base.a.y + base.b.y) / 2 };
    const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = base.cx - m0.x;
    const dy = base.cy - m0.y;
    this.rulerRaw = raw;
    this.placeRuler({ cx: m1.x + dx * Math.cos(by) - dy * Math.sin(by), cy: m1.y + dx * Math.sin(by) + dy * Math.cos(by), angle });
  }

  /** A pen / highlighter stroke starting on or near the ruler follows its edge. */
  private rulerLock(e: PointerEvent, rect: PageRect, size: number) {
    if (!this.ruler) return null;
    const edge = rulerEdgeAt(this.ruler, this.localPt(e));
    if (!edge) return null;
    const p = this.toStack(edge.point.x, edge.point.y, true);
    // the nib runs along the edge: the line's centre sits half a stroke outside it
    const o = { x: p.x - rect.x + (edge.normal.x * size) / 2, y: p.y - rect.y + (edge.normal.y * size) / 2 };
    return { o, dir: edge.dir };
  }

  private drawRuler() {
    const ctx = this.rulerCtx;
    const d = deviceRatio();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    const r = this.ruler;
    if (!r) return;
    this.rulerScale = this.cam.s;
    const half = Math.hypot(this.vw, this.vh) + 40;
    const w = RULER_WIDTH;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.translate(r.cx, r.cy);
    ctx.rotate(r.angle);

    ctx.fillStyle = "rgba(241, 245, 249, 0.84)";
    ctx.fillRect(-half, -w / 2, half * 2, w);
    ctx.strokeStyle = "rgba(15, 23, 42, 0.5)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-half, -w / 2, half * 2, w);

    // mm / 5 mm / cm marks on both edges at the page's real size, 0 in the middle
    const mm = MM_PT * this.cam.s;
    const every = mm >= 4 ? 1 : mm * 5 >= 4 ? 5 : 10;
    const n = Math.floor(half / mm / every) * every;
    ctx.beginPath();
    for (let i = -n; i <= n; i += every) {
      const x = i * mm;
      const len = i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 6;
      ctx.moveTo(x, -w / 2);
      ctx.lineTo(x, -w / 2 + len);
      ctx.moveTo(x, w / 2);
      ctx.lineTo(x, w / 2 - len);
    }
    ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
    ctx.stroke();
    const cm = mm * 10;
    const labelEvery = cm >= 18 ? 1 : cm * 5 >= 18 ? 5 : 10;
    ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const nc = Math.floor(half / cm / labelEvery) * labelEvery;
    for (let i = -nc; i <= nc; i += labelEvery) ctx.fillText(String(Math.abs(i)), i * cm, -w / 2 + 16);

    // the angle, where the ruler passes closest to the middle of the screen
    const u = (this.vw / 2 - r.cx) * Math.cos(r.angle) + (this.vh / 2 - r.cy) * Math.sin(r.angle);
    const label = `${rulerDegrees(r.angle)}°`;
    ctx.font = "600 12px system-ui, sans-serif";
    const tw = ctx.measureText(label).width + 16;
    ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
    ctx.beginPath();
    ctx.roundRect(u - tw / 2, 0, tw, 20, 10);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText(label, u, 10);
  }


  /* ---------- selection ---------- */

  private previewSelectedItems(dx: number, dy: number) {
    const sel = this.selection;
    if (!sel || !sel.itemIds.size) return;
    const tx = dx * this.committedScale;
    const ty = dy * this.committedScale;
    const val = dx || dy ? `${tx}px ${ty}px` : "";
    for (const id of sel.itemIds) {
      const el = this.stack.querySelector<HTMLElement>(`[data-item-id="${id}"]`);
      if (el) el.style.translate = val;
    }
  }

  private previewScaleSelectedItems(pivot: Pt, sx: number, sy: number) {
    const sel = this.selection;
    if (!sel || !sel.itemIds.size) return;
    const items = this.doc.getItems(sel.pageId);
    const k = Math.sqrt(Math.abs(sx * sy));
    for (const it of items) {
      if (!sel.itemIds.has(it.id)) continue;
      const el = this.stack.querySelector<HTMLElement>(`[data-item-id="${it.id}"]`);
      if (!el) continue;
      const cx = it.x + it.w / 2;
      const cy = it.y + it.h / 2;
      const nc = scalePoint({ x: cx, y: cy }, pivot, sx, sy);
      el.style.translate = `${(nc.x - cx) * this.committedScale}px ${(nc.y - cy) * this.committedScale}px`;
      el.style.scale = String(k);
    }
  }

  private previewRotateSelectedItems(center: Pt, angle: number) {
    const sel = this.selection;
    if (!sel || !sel.itemIds.size) return;
    const items = this.doc.getItems(sel.pageId);
    for (const it of items) {
      if (!sel.itemIds.has(it.id)) continue;
      const el = this.stack.querySelector<HTMLElement>(`[data-item-id="${it.id}"]`);
      if (!el) continue;
      const cx = it.x + it.w / 2;
      const cy = it.y + it.h / 2;
      const nc = rotatePoint({ x: cx, y: cy }, center, angle);
      el.style.translate = `${(nc.x - cx) * this.committedScale}px ${(nc.y - cy) * this.committedScale}px`;
      el.style.rotate = `${angle}rad`;
    }
  }

  private clearSelectedItemPreview() {
    const sel = this.selection;
    if (!sel || !sel.itemIds.size) return;
    for (const id of sel.itemIds) {
      const el = this.stack.querySelector<HTMLElement>(`[data-item-id="${id}"]`);
      if (!el) continue;
      el.style.translate = "";
      el.style.scale = "";
      el.style.rotate = "";
    }
  }

  private setSelection(sel: Selection | null) {
    this.clearSelectedItemPreview();
    this.selection = sel;
    this.cb.onSelection(sel ? { count: sel.ids.size + sel.itemIds.size } : null);
    this.markLive();
  }

  clearSelection() {
    if (this.selection) this.setSelection(null);
  }

  deleteSelection() {
    const sel = this.selection;
    if (!sel) return;
    this.doc.applyContent({
      kind: "content",
      pageId: sel.pageId,
      strokes: sel.ids.size ? strokeChange(sel.pageId, this.doc.getStrokes(sel.pageId), sel.ids) : undefined,
      items: sel.itemIds.size ? itemChange(sel.pageId, this.doc.getItems(sel.pageId), sel.itemIds) : undefined,
    });
    this.setSelection(null);
  }

  recolorSelection(color: string) {
    const sel = this.selection;
    if (!sel) return;
    const strokes = this.doc.getStrokes(sel.pageId);
    const recoloredStrokes = strokes.filter((s) => sel.ids.has(s.id)).map((s) => ({ ...s, color }));
    const items = this.doc.getItems(sel.pageId);
    const textIds = new Set<string>();
    const recoloredItems: PageItem[] = [];
    for (const it of items) {
      if (sel.itemIds.has(it.id) && it.kind === "text") {
        textIds.add(it.id);
        recoloredItems.push({ ...it, color });
      }
    }
    this.doc.applyContent({
      kind: "content",
      pageId: sel.pageId,
      strokes: sel.ids.size ? strokeChange(sel.pageId, strokes, sel.ids, recoloredStrokes) : undefined,
      items: textIds.size ? itemChange(sel.pageId, items, textIds, recoloredItems) : undefined,
    });
    this.markLive();
  }

  copySelection(): boolean {
    const sel = this.selection;
    if (!sel) return false;
    const strokes = this.doc.getStrokes(sel.pageId).filter((s) => sel.ids.has(s.id));
    const items = this.doc.getItems(sel.pageId).filter((it) => sel.itemIds.has(it.id));
    const clip = buildClip(strokes, items, this.doc.noteId, sel.pageId);
    if (!clip) return false;
    setNotebookClipboard(clip);
    return true;
  }

  cutSelection(): boolean {
    if (!this.copySelection()) return false;
    this.deleteSelection();
    return true;
  }

  duplicateSelection(): boolean {
    const sel = this.selection;
    if (!sel) return false;
    const page = this.doc.page(sel.pageId);
    if (!page) return false;
    const strokes = this.doc.getStrokes(sel.pageId).filter((s) => sel.ids.has(s.id));
    const items = this.doc.getItems(sel.pageId).filter((it) => sel.itemIds.has(it.id));
    const clip = buildClip(strokes, items, this.doc.noteId, sel.pageId);
    if (!clip) return false;
    const dup = instantiateClip(clip, sel.pageId, page.width, page.height, 1);
    this.doc.applyContent({
      kind: "content",
      pageId: sel.pageId,
      strokes: dup.strokes.length ? { kind: "strokes", pageId: sel.pageId, removed: [], added: dup.strokes } : undefined,
      items: dup.items.length ? { kind: "items", pageId: sel.pageId, removed: [], added: dup.items } : undefined,
    });
    this.setSelection({
      pageId: sel.pageId,
      ids: new Set(dup.strokes.map((s) => s.id)),
      itemIds: new Set(dup.items.map((it) => it.id)),
      bounds: dup.bounds,
    });
    return true;
  }

  async pasteClipboard(targetPageId: string | null, imageStore?: ImageStore): Promise<boolean> {
    const clip = getNotebookClipboard();
    if (!clip) return false;
    const pageId = targetPageId ?? this.selection?.pageId ?? this.currentId ?? this.doc.pages[0]?.id;
    const page = pageId ? this.doc.page(pageId) : undefined;
    if (!page) return false;

    const nextCount = clip.pasteCount + 1;
    setNotebookClipboard({ ...clip, pasteCount: nextCount });
    const pasted = instantiateClip(clip, page.id, page.width, page.height, nextCount);

    // Pasting an image into another notebook copies its binary under a fresh id owned by the target note
    if (clip.sourceNoteId !== this.doc.noteId) {
      const repo = getRepository();
      for (let i = 0; i < pasted.items.length; i++) {
        const it = pasted.items[i];
        if (it.kind !== "image") continue;
        const blob = await repo.getImageBlob(it.imageId);
        if (!blob) continue;
        const newImageId = inkId();
        imageStore?.prime(newImageId, blob);
        await repo.putImage(newImageId, this.doc.noteId, blob);
        pasted.items[i] = { ...it, imageId: newImageId };
      }
    }
    if (this.disposed) return false;

    this.doc.applyContent({
      kind: "content",
      pageId: page.id,
      strokes: pasted.strokes.length ? { kind: "strokes", pageId: page.id, removed: [], added: pasted.strokes } : undefined,
      items: pasted.items.length ? { kind: "items", pageId: page.id, removed: [], added: pasted.items } : undefined,
    });
    this.setSelection({
      pageId: page.id,
      ids: new Set(pasted.strokes.map((s) => s.id)),
      itemIds: new Set(pasted.items.map((it) => it.id)),
      bounds: pasted.bounds,
    });
    return true;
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
    if (a?.kind === "move" || a?.kind === "scale" || a?.kind === "rotate") {
      this.hidden = null;
      this.clearSelectedItemPreview();
      this.queueRedraw(a.rect.id);
    }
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
    if (a.kind === "move" || a.kind === "scale" || a.kind === "rotate") {
      this.hidden = null;
      this.clearSelectedItemPreview();
      this.queueRedraw(a.rect.id);
    }
    this.endShape();
    this.active = null;
    this.syncBusy();
    this.markLive();
  }

  /* ---------- touch: scroll, pinch, two/three-finger taps ---------- */

  /** A pen came down: a resting palm must not have scrolled the page or started a touch stroke. */
  private palmReject() {
    if (this.active?.pointerType === "touch") this.abortTouchTool();
    const g = this.gesture;
    if (g && performance.now() - g.t0 < 1000) {
      this.cam = { ...g.startCam };
      this.applyCamera();
    }
    const rg = this.rulerGesture;
    if (rg?.touch) {
      if (performance.now() - rg.t0 < 1000) this.placeRuler(rg.start);
      this.rulerGesture = null;
    }
    this.gesture = null;
    this.touches.clear();
    this.syncBusy();
  }

  private touchDown(e: PointerEvent) {
    const palm = isPalmContact(e.width, e.height);
    const a = this.active;
    if (a?.kind === "draw" && a.shape && a.pointerId !== e.pointerId) {
      // a fingertip (not a palm) while a snapped shape is held: constrain it
      e.preventDefault();
      if (!palm) {
        this.constrainTouches.add(e.pointerId);
        this.updateShape();
      }
      return;
    }
    if (this.penDown && this.active) {
      e.preventDefault();
      return; // palm while writing
    }
    if (this.active && palm) {
      e.preventDefault();
      return; // resting palm while finger-drawing
    }
    this.penDown = false;
    e.preventDefault();
    try {
      this.viewport.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const rg = this.rulerGesture;
    if (rg) {
      // a second finger rotates the ruler
      if (rg.touch && rg.pointers.size < 2) {
        rg.pointers.set(e.pointerId, this.localPt(e));
        this.rebaseRuler();
      }
      return;
    }
    // a fingertip (not a palm) on the ruler moves it, even when fingers draw
    if (!this.gesture && !this.active && !palm && this.onRuler(e)) return this.startRulerGesture(e, true);
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!this.gesture) {
      this.gesture = {
        t0: performance.now(),
        maxTouches: 0,
        moved: 0,
        panning: false,
        startClient: { x: e.clientX, y: e.clientY },
        startCam: { ...this.cam },
        pinch: null,
        samples: [],
      };
    }
    const g = this.gesture;
    g.maxTouches = Math.max(g.maxTouches, this.touches.size);

    const tool = this.getTool();
    if (this.touches.size === 1 && g.maxTouches === 1) {
      if (tool.fingerDraws && tool.tool !== "text" && !this.active) {
        if (!palm) this.startTool(e);
        this.syncBusy();
        return;
      }
      if (!palm) this.startHold(e);
    } else {
      this.clearHold();
    }

    // a second finger while finger-drawing/erasing/lasso/moving: abort only a tiny initial dot, otherwise commit
    if (this.touches.size >= 2 && this.active && this.touches.has(this.active.pointerId)) {
      const action = secondTouchAction({ elapsedMs: performance.now() - g.t0, movedPx: g.moved, secondIsPalm: palm });
      if (action === "ignore") {
        this.touches.delete(e.pointerId);
        this.syncBusy();
        return;
      }
      if (action === "abort") this.abortTouchTool();
      else this.finishActive("touch", false);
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
    if (quick && g.maxTouches === 1 && this.getTool().tool === "text") {
      const at = this.toStack(g.startClient.x, g.startClient.y);
      const rect = this.rectAt(at);
      if (rect) this.cb.onTextTap?.(rect.id, { x: at.x - rect.x, y: at.y - rect.y });
    } else if (quick && g.maxTouches === 2) this.undo();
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
    if (this.ruler && !e.ctrlKey && !e.metaKey && this.onRuler(e)) {
      // the wheel over the ruler turns it
      const unit = e.deltaMode === 1 ? 16 : 1;
      const dy = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit;
      this.rulerRaw += (Math.max(-2, Math.min(2, dy * 0.05)) * Math.PI) / 180;
      this.placeRuler({ ...this.ruler, angle: snapRulerAngle(this.rulerRaw) });
      return;
    }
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

const isItemTarget = (t: EventTarget | null) =>
  t instanceof HTMLElement && !!t.closest("[data-notebook-item]");

const prevent = (e: Event) => e.preventDefault();
const preventNonItem = (e: Event) => {
  if (!isItemTarget(e.target)) e.preventDefault();
};

const inside = (b: Bounds, p: Pt) => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;

function selectionBounds(strokes: InkStroke[], ids: string[], items: PageItem[], itemIds: string[]): Bounds {
  const sSet = new Set(ids);
  const iSet = new Set(itemIds);
  const list = [
    ...strokes.filter((s) => sSet.has(s.id)).map(cachedBounds),
    ...items.filter((it) => iSet.has(it.id)).map(itemBounds),
  ];
  return unionBounds(list) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };
}

/** Puts a point onto the ruler line, keeping its pressure. */
function lockPoint(p: InkPoint, lock: { o: Pt; dir: Pt } | null): InkPoint {
  if (!lock) return p;
  const q = projectOntoLine(p, lock.o, lock.dir);
  return { x: q.x, y: q.y, p: p.p };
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
