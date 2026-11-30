import { pointInPolygon, type Pt } from "./hit.ts";
import { boundsOverlap, unionBounds, type Bounds } from "./model.ts";

/*
  Non-stroke items on a notebook page (text boxes; images added next).
  Pure: no "@/" imports so `node --test` can load it directly.
  All coordinates are in page points (1/72 inch), top-left origin.
*/

export type TextSize = "s" | "m" | "l";

/** Font size in page points for S / M / L presets. */
export const TEXT_FONT_PT: Record<TextSize, number> = { s: 12, m: 16, l: 24 };
export const TEXT_LINE_HEIGHT = 1.38;
export const TEXT_PAD_X = 6;
export const TEXT_PAD_Y = 4;
export const MIN_TEXT_WIDTH = 48;
export const DEFAULT_TEXT_WIDTH = 220;
export const MIN_IMAGE_SIZE = 32;
export const MAX_IMAGE_PX = 2000;

export interface TextBoxItem {
  id: string;
  kind: "text";
  /** top-left corner in page points (unrotated box) */
  x: number;
  y: number;
  /** box width in page points */
  w: number;
  /** box height in page points */
  h: number;
  /** rotation in radians around the box centre (0 when omitted) */
  rotation?: number;
  text: string;
  /** CSS "#rrggbb" */
  color: string;
  /** font size in page points */
  fontSize: number;
}

export interface ImageItem {
  id: string;
  kind: "image";
  /** binary id stored in IndexedDB (`imageBlobs`) and Supabase Storage (`note-images/<userId>/<imageId>`) */
  imageId: string;
  /** MIME type of the stored image */
  mime: string;
  /** natural aspect ratio (w / h) */
  aspect: number;
  /** top-left corner in page points (unrotated box) */
  x: number;
  y: number;
  w: number;
  h: number;
  /** rotation in radians around the box centre (0 when omitted) */
  rotation?: number;
}

export type PageItem = TextBoxItem | ImageItem;

const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE_MIMES = new Set(["image/jpeg", "image/webp", "image/png"]);
const finite = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Fits an image of pixel dimensions (imgW × imgH) onto a page (pageW × pageH), keeping aspect ratio. */
export function fitImageOnPage(
  imgW: number,
  imgH: number,
  pageW: number,
  pageH: number,
  center?: Pt,
): { x: number; y: number; w: number; h: number; aspect: number } {
  const aspect = imgW > 0 && imgH > 0 ? imgW / imgH : 1;
  const maxW = Math.max(MIN_IMAGE_SIZE, pageW * 0.65);
  const maxH = Math.max(MIN_IMAGE_SIZE, pageH * 0.55);
  // start from CSS-ish points (roughly 0.75 pt per px) capped to maxW × maxH
  let w = Math.min(maxW, Math.max(MIN_IMAGE_SIZE, imgW * 0.75));
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  if (w < MIN_IMAGE_SIZE) {
    w = MIN_IMAGE_SIZE;
    h = Math.max(MIN_IMAGE_SIZE, w / aspect);
  }
  const cx = center ? center.x : pageW / 2;
  const cy = center ? center.y : pageH / 2;
  const x = clamp(cx - w / 2, 8, Math.max(8, pageW - w - 8));
  const y = clamp(cy - h / 2, 8, Math.max(8, pageH - h - 8));
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, aspect };
}

/** Downscale target dimensions keeping the long side <= MAX_IMAGE_PX. */
export function downscaleSize(w: number, h: number, maxSide = MAX_IMAGE_PX): { width: number; height: number } {
  if (w <= 0 || h <= 0) return { width: 1, height: 1 };
  const long = Math.max(w, h);
  if (long <= maxSide) return { width: Math.round(w), height: Math.round(h) };
  const scale = maxSide / long;
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** Fallback box height when DOM measurement isn't available (tests, initial creation). */
export function estimateTextHeight(text: string, w: number, fontSize: number): number {
  const innerW = Math.max(20, w - TEXT_PAD_X * 2);
  const charsPerLine = Math.max(1, Math.floor(innerW / (fontSize * 0.58)));
  const paragraphs = (text || " ").split(/\r?\n/);
  let lines = 0;
  for (const para of paragraphs) {
    lines += Math.max(1, Math.ceil(para.length / charsPerLine));
  }
  return Math.max(fontSize * TEXT_LINE_HEIGHT + TEXT_PAD_Y * 2, Math.ceil(lines * fontSize * TEXT_LINE_HEIGHT + TEXT_PAD_Y * 2));
}

/** Closest S/M/L preset for a continuous font size. */
export function closestTextSize(fontSize: number): TextSize {
  if (fontSize <= (TEXT_FONT_PT.s + TEXT_FONT_PT.m) / 2) return "s";
  if (fontSize >= (TEXT_FONT_PT.m + TEXT_FONT_PT.l) / 2) return "l";
  return "m";
}

/** Sanitizes persisted/synced JSON into valid PageItem[]. */
export function normalizeItems(raw: unknown): PageItem[] {
  if (!Array.isArray(raw)) return [];
  const out: PageItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    const id = typeof r.id === "string" && r.id ? r.id.slice(0, 64) : "";
    if (!id) continue;
    const x = clamp(finite(r.x, 0), -14400, 14400);
    const y = clamp(finite(r.y, 0), -14400, 14400);
    const rot = finite(r.rotation, 0);
    if (r.kind === "text") {
      const fontSize = clamp(finite(r.fontSize, TEXT_FONT_PT.m), 6, 200);
      const w = clamp(finite(r.w, DEFAULT_TEXT_WIDTH), MIN_TEXT_WIDTH, 14400);
      const text = typeof r.text === "string" ? r.text.slice(0, 20_000) : "";
      const minH = fontSize * TEXT_LINE_HEIGHT + TEXT_PAD_Y * 2;
      const h = clamp(finite(r.h, estimateTextHeight(text, w, fontSize)), minH, 14400);
      const color = typeof r.color === "string" && HEX.test(r.color) ? r.color : "#0f172a";
      const item: TextBoxItem = { id, kind: "text", x, y, w, h, text, color, fontSize };
      if (Math.abs(rot) > 1e-6) item.rotation = rot;
      out.push(item);
    } else if (r.kind === "image") {
      const imageId = typeof r.imageId === "string" && r.imageId ? r.imageId.slice(0, 64) : "";
      if (!imageId) continue;
      const w = clamp(finite(r.w, 200), MIN_IMAGE_SIZE, 14400);
      const h = clamp(finite(r.h, 150), MIN_IMAGE_SIZE, 14400);
      const aspect = clamp(finite(r.aspect, w / h), 0.05, 20);
      const mime = typeof r.mime === "string" && IMAGE_MIMES.has(r.mime) ? r.mime : "image/webp";
      const item: ImageItem = { id, kind: "image", imageId, mime, aspect, x, y, w, h };
      if (Math.abs(rot) > 1e-6) item.rotation = rot;
      out.push(item);
    }
  }
  return out;
}

/** Rotates point `p` around `c` by `angle` radians. */
function rotatePt(p: Pt, c: Pt, angle: number): Pt {
  if (!angle) return p;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

/** The 4 corners of an item in page space (top-left, top-right, bottom-right, bottom-left). */
export function itemCorners(item: PageItem): [Pt, Pt, Pt, Pt] {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const c = { x: cx, y: cy };
  const a = item.rotation ?? 0;
  return [
    rotatePt({ x: item.x, y: item.y }, c, a),
    rotatePt({ x: item.x + item.w, y: item.y }, c, a),
    rotatePt({ x: item.x + item.w, y: item.y + item.h }, c, a),
    rotatePt({ x: item.x, y: item.y + item.h }, c, a),
  ];
}

/** Axis-aligned bounding box of an item in page points. */
export function itemBounds(item: PageItem): Bounds {
  const pts = itemCorners(item);
  return {
    minX: Math.min(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
    minY: Math.min(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
    maxX: Math.max(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
    maxY: Math.max(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
  };
}

/** True when page point `p` falls inside `item` (with optional padding in page points). */
export function pointInItem(item: PageItem, p: Pt, pad = 0): boolean {
  const c = { x: item.x + item.w / 2, y: item.y + item.h / 2 };
  const local = rotatePt(p, c, -(item.rotation ?? 0));
  return local.x >= item.x - pad && local.x <= item.x + item.w + pad && local.y >= item.y - pad && local.y <= item.y + item.h + pad;
}

/** Translates an item by (dx, dy) in page points. */
export function translateItem(item: PageItem, dx: number, dy: number): PageItem {
  return { ...item, x: item.x + dx, y: item.y + dy };
}

/** Items whose centre or at least half of a 3×3 sample grid falls inside the lasso polygon. */
export function lassoSelectItems(items: PageItem[], poly: Pt[]): string[] {
  if (poly.length < 3 || !items.length) return [];
  const pb: Bounds = {
    minX: Math.min(...poly.map((p) => p.x)),
    minY: Math.min(...poly.map((p) => p.y)),
    maxX: Math.max(...poly.map((p) => p.x)),
    maxY: Math.max(...poly.map((p) => p.y)),
  };
  const ids: string[] = [];
  for (const item of items) {
    if (!boundsOverlap(itemBounds(item), pb)) continue;
    const c = { x: item.x + item.w / 2, y: item.y + item.h / 2 };
    if (pointInPolygon(c, poly)) {
      ids.push(item.id);
      continue;
    }
    const a = item.rotation ?? 0;
    let inside = 0;
    for (const fx of [0.15, 0.5, 0.85]) {
      for (const fy of [0.15, 0.5, 0.85]) {
        const pt = rotatePt({ x: item.x + item.w * fx, y: item.y + item.h * fy }, c, a);
        if (pointInPolygon(pt, poly)) inside++;
      }
    }
    if (inside >= 5) ids.push(item.id);
  }
  return ids;
}

/** Combined bounding box of a list of items. */
export function itemsBounds(items: PageItem[]): Bounds | null {
  return unionBounds(items.map(itemBounds));
}
