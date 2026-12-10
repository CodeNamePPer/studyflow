import type {
  CornerRadii,
  DiagramNodeMeta,
  DiagramShadow,
  DiagramShapeType,
  NodeKind,
} from "../types.ts";
import { DIAGRAM_COLORS, EDGE_COLORS, type ShapeCatalogItem } from "./palette.ts";

export const MAX_SHAPE_SIZE = 1600;
export const DEFAULT_STROKE_WIDTH = 1.5;
export const MIN_STROKE_WIDTH = 0;
export const MAX_STROKE_WIDTH = 8;
export const MIN_OPACITY = 0.1;
export const MAX_OPACITY = 1;

export type ShapeSizePresetId = "sm" | "md" | "lg" | "square";

export interface ShapeSizePreset {
  id: ShapeSizePresetId;
  /** Plain sentence-case English key for i18n */
  label: string;
  /** Compact pill label (plain English / i18n key) */
  shortLabel: string;
}

export const SHAPE_SIZE_PRESETS: readonly ShapeSizePreset[] = [
  { id: "sm", label: "Small", shortLabel: "S" },
  { id: "md", label: "Medium", shortLabel: "M" },
  { id: "lg", label: "Large", shortLabel: "L" },
  { id: "square", label: "Square", shortLabel: "Square" },
] as const;

export interface StrokeWidthOption {
  value: number;
  /** Plain sentence-case English key for i18n */
  label: string;
}

export const STROKE_WIDTH_OPTIONS: readonly StrokeWidthOption[] = [
  { value: 0, label: "None" },
  { value: 1, label: "Thin" },
  { value: 1.5, label: "Normal" },
  { value: 3, label: "Bold" },
] as const;

export const SHADOW_OPTIONS: readonly { value: DiagramShadow; label: string }[] = [
  { value: "none", label: "None" },
  { value: "soft", label: "Soft" },
  { value: "strong", label: "Strong" },
] as const;

export interface ShapeCreateDraft {
  width: number;
  height: number;
  lockAspect: boolean;
  borderRadius?: number;
  cornerRadii?: CornerRadii;
  strokeWidth?: number;
  opacity?: number;
  shadow?: DiagramShadow;
  fill?: string;
  stroke?: string;
}

const CORNER_RADIUS_SHAPES = new Set<DiagramShapeType>([
  "rect",
  "rounded",
  "document",
  "sticky",
]);

const PRESET_FILL_IDS = new Set<string>(DIAGRAM_COLORS.map((c) => c.id));
const PRESET_STROKE_IDS = new Set<string>(EDGE_COLORS.map((c) => c.id));

const HEX_3_RE = /^#([0-9a-fA-F]{3})$/;
const HEX_6_RE = /^#([0-9a-fA-F]{6})$/;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function cleanZero(n: number): number {
  return n === 0 ? 0 : n;
}

function fmtSvgNum(n: number): string {
  const fixed = Number(n.toFixed(2));
  return String(fixed === 0 ? 0 : fixed);
}

/**
 * Clamps 4 independent corner radii per the CSS Backgrounds & Borders Level 3 algorithm:
 * negative values become 0, and if any adjacent pair exceeds width or height, all 4 radii
 * are scaled proportionally by the tightest ratio so arcs never self-intersect.
 */
function clampCornerRadii(raw: CornerRadii, width: number, height: number): CornerRadii {
  const w = Math.max(0, Number.isFinite(width) ? width : 0);
  const h = Math.max(0, Number.isFinite(height) ? height : 0);
  if (w === 0 || h === 0) return { tl: 0, tr: 0, br: 0, bl: 0 };

  const tl = Math.max(0, Number.isFinite(raw.tl) ? raw.tl : 0);
  const tr = Math.max(0, Number.isFinite(raw.tr) ? raw.tr : 0);
  const br = Math.max(0, Number.isFinite(raw.br) ? raw.br : 0);
  const bl = Math.max(0, Number.isFinite(raw.bl) ? raw.bl : 0);

  const topSum = tl + tr;
  const bottomSum = bl + br;
  const leftSum = tl + bl;
  const rightSum = tr + br;

  let factor = 1;
  if (topSum > w) factor = Math.min(factor, w / topSum);
  if (bottomSum > w) factor = Math.min(factor, w / bottomSum);
  if (leftSum > h) factor = Math.min(factor, h / leftSum);
  if (rightSum > h) factor = Math.min(factor, h / rightSum);

  if (factor < 1) {
    // Floor to 2 decimal places so scaled adjacent pairs never exceed width/height due to rounding.
    const scale = (v: number) => cleanZero(Math.floor(v * factor * 100) / 100);
    return {
      tl: scale(tl),
      tr: scale(tr),
      br: scale(br),
      bl: scale(bl),
    };
  }

  return {
    tl: cleanZero(Math.round(tl * 100) / 100),
    tr: cleanZero(Math.round(tr * 100) / 100),
    br: cleanZero(Math.round(br * 100) / 100),
    bl: cleanZero(Math.round(bl * 100) / 100),
  };
}

/** True for node/shape combinations that support customizable corner radii. */
export function supportsCornerRadius(kind: NodeKind, shapeType?: DiagramShapeType): boolean {
  if (kind === "group" || kind === "text") return true;
  if (kind === "shape") {
    return !shapeType || CORNER_RADIUS_SHAPES.has(shapeType);
  }
  return false;
}

/** Default corner radius in px for a node kind / diagram shape type. */
export function defaultCornerRadius(kind: NodeKind, shapeType?: DiagramShapeType): number {
  if (kind === "group") return 10;
  if (kind === "text") return 6;
  if (kind === "shape") {
    switch (shapeType ?? "rect") {
      case "rounded":
        return 12;
      case "document":
        return 4;
      case "sticky":
        return 3;
      case "rect":
        return 3;
      default:
        return 0;
    }
  }
  return 0;
}

/**
 * Resolves the effective, non-intersecting 4-corner radii for a node of size `width × height`.
 * Precedence: `meta.cornerRadii` -> `meta.borderRadius` -> `defaultCornerRadius(kind, shapeType)`.
 */
export function resolveCornerRadii(
  meta: DiagramNodeMeta | null | undefined,
  kind: NodeKind,
  width: number,
  height: number,
): CornerRadii {
  if (!supportsCornerRadius(kind, meta?.shapeType)) {
    return { tl: 0, tr: 0, br: 0, bl: 0 };
  }

  let raw: CornerRadii;
  if (meta?.cornerRadii) {
    raw = meta.cornerRadii;
  } else if (typeof meta?.borderRadius === "number" && Number.isFinite(meta.borderRadius)) {
    const r = Math.max(0, meta.borderRadius);
    raw = { tl: r, tr: r, br: r, bl: r };
  } else {
    const r = defaultCornerRadius(kind, meta?.shapeType);
    raw = { tl: r, tr: r, br: r, bl: r };
  }

  return clampCornerRadii(raw, width, height);
}

/**
 * Builds a crisp SVG `<path d="...">` string for a rectangle with 4 independent corner radii.
 * Defensively clamps radii to `(w, h)` so the resulting path never self-intersects.
 */
export function buildRoundedRectPath(
  x: number,
  y: number,
  w: number,
  h: number,
  radii: CornerRadii,
): string {
  const width = Math.max(0, Number.isFinite(w) ? w : 0);
  const height = Math.max(0, Number.isFinite(h) ? h : 0);
  const x0 = Number.isFinite(x) ? x : 0;
  const y0 = Number.isFinite(y) ? y : 0;
  const { tl, tr, br, bl } = clampCornerRadii(radii, width, height);

  const right = x0 + width;
  const bottom = y0 + height;

  const parts: string[] = [
    `M ${fmtSvgNum(x0 + tl)} ${fmtSvgNum(y0)}`,
    `H ${fmtSvgNum(right - tr)}`,
  ];

  if (tr > 0) {
    parts.push(`A ${fmtSvgNum(tr)} ${fmtSvgNum(tr)} 0 0 1 ${fmtSvgNum(right)} ${fmtSvgNum(y0 + tr)}`);
  }

  parts.push(`V ${fmtSvgNum(bottom - br)}`);

  if (br > 0) {
    parts.push(`A ${fmtSvgNum(br)} ${fmtSvgNum(br)} 0 0 1 ${fmtSvgNum(right - br)} ${fmtSvgNum(bottom)}`);
  }

  parts.push(`H ${fmtSvgNum(x0 + bl)}`);

  if (bl > 0) {
    parts.push(`A ${fmtSvgNum(bl)} ${fmtSvgNum(bl)} 0 0 1 ${fmtSvgNum(x0)} ${fmtSvgNum(bottom - bl)}`);
  }

  parts.push(`V ${fmtSvgNum(y0 + tl)}`);

  if (tl > 0) {
    parts.push(`A ${fmtSvgNum(tl)} ${fmtSvgNum(tl)} 0 0 1 ${fmtSvgNum(x0 + tl)} ${fmtSvgNum(y0)}`);
  }

  parts.push("Z");
  return parts.join(" ");
}

/** Resolves shape outline thickness in px, clamped to `[0, 8]` (default `1.5`). */
export function resolveStrokeWidth(meta?: DiagramNodeMeta | null): number {
  if (typeof meta?.strokeWidth === "number" && Number.isFinite(meta.strokeWidth)) {
    return cleanZero(Math.round(clamp(meta.strokeWidth, MIN_STROKE_WIDTH, MAX_STROKE_WIDTH) * 100) / 100);
  }
  return DEFAULT_STROKE_WIDTH;
}

/** Resolves shape visual opacity, clamped to `[0.1, 1]` (default `1`). */
export function resolveOpacity(meta?: DiagramNodeMeta | null): number {
  if (typeof meta?.opacity === "number" && Number.isFinite(meta.opacity)) {
    return Math.round(clamp(meta.opacity, MIN_OPACITY, MAX_OPACITY) * 100) / 100;
  }
  return MAX_OPACITY;
}

/** Resolves an SVG CSS `filter` string for shape-hugging shadows (works in both Light & Dark themes). */
export function resolveSvgShadowFilter(shadow?: DiagramShadow): string | undefined {
  switch (shadow) {
    case "soft":
      return "drop-shadow(0 2px 4px rgb(0 0 0 / 0.12)) drop-shadow(0 1px 1px rgb(0 0 0 / 0.07))";
    case "strong":
      return "drop-shadow(0 6px 14px rgb(0 0 0 / 0.22)) drop-shadow(0 2px 4px rgb(0 0 0 / 0.12))";
    default:
      return undefined;
  }
}

/** Resolves a CSS `box-shadow` string for HTML-backed diagram nodes (`group` / `text`). */
export function resolveBoxShadow(shadow?: DiagramShadow): string | undefined {
  switch (shadow) {
    case "soft":
      return "0 2px 8px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.06)";
    case "strong":
      return "0 8px 24px rgb(0 0 0 / 0.2), 0 2px 6px rgb(0 0 0 / 0.12)";
    default:
      return undefined;
  }
}

/**
 * Computes preset dimensions for `spec` respecting `[spec.minWidth, MAX_SHAPE_SIZE]`
 * and `[spec.minHeight, MAX_SHAPE_SIZE]`.
 */
export function computePresetSize(
  spec: ShapeCatalogItem,
  preset: ShapeSizePresetId,
  currentW: number,
  currentH: number,
): { width: number; height: number } {
  const minW = Math.max(24, spec.minWidth);
  const minH = Math.max(24, spec.minHeight);

  if (preset === "square") {
    const validCurrent =
      Number.isFinite(currentW) && currentW > 0 && Number.isFinite(currentH) && currentH > 0;
    const avg = validCurrent
      ? (currentW + currentH) / 2
      : (spec.defaultWidth + spec.defaultHeight) / 2;
    const minSide = Math.max(minW, minH);
    const side = Math.round(clamp(avg, minSide, MAX_SHAPE_SIZE));
    return { width: side, height: side };
  }

  const scale = preset === "sm" ? 0.75 : preset === "lg" ? 1.5 : 1;
  return {
    width: Math.round(clamp(spec.defaultWidth * scale, minW, MAX_SHAPE_SIZE)),
    height: Math.round(clamp(spec.defaultHeight * scale, minH, MAX_SHAPE_SIZE)),
  };
}

/**
 * Updates width or height while preserving the previous `prevW / prevH` aspect ratio,
 * clamping both dimensions cleanly to `[minW, maxW]` and `[minH, maxH]`.
 */
export function computeAspectLockedSize(
  changed: "width" | "height",
  nextVal: number,
  prevW: number,
  prevH: number,
  minW: number,
  minH: number,
  maxW = MAX_SHAPE_SIZE,
  maxH = MAX_SHAPE_SIZE,
): { width: number; height: number } {
  const safePrevW = Number.isFinite(prevW) && prevW > 0 ? prevW : minW;
  const safePrevH = Number.isFinite(prevH) && prevH > 0 ? prevH : minH;
  const ratio = safePrevW / safePrevH;

  if (changed === "width") {
    let w = clamp(nextVal, minW, maxW);
    let h = w / ratio;
    if (h < minH) {
      h = minH;
      w = clamp(h * ratio, minW, maxW);
    } else if (h > maxH) {
      h = maxH;
      w = clamp(h * ratio, minW, maxW);
    }
    return {
      width: Math.round(clamp(w, minW, maxW)),
      height: Math.round(clamp(h, minH, maxH)),
    };
  }

  let h = clamp(nextVal, minH, maxH);
  let w = h * ratio;
  if (w < minW) {
    w = minW;
    h = clamp(w / ratio, minH, maxH);
  } else if (w > maxW) {
    w = maxW;
    h = clamp(w / ratio, minH, maxH);
  }
  return {
    width: Math.round(clamp(w, minW, maxW)),
    height: Math.round(clamp(h, minH, maxH)),
  };
}

/** Creates an initial pre-create style/size draft for a catalog shape/frame/text item. */
export function createDefaultShapeDraft(item: ShapeCatalogItem): ShapeCreateDraft {
  const hasRadius = supportsCornerRadius(item.kind, item.shapeType);
  return {
    width: item.defaultWidth,
    height: item.defaultHeight,
    lockAspect: false,
    ...(hasRadius ? { borderRadius: defaultCornerRadius(item.kind, item.shapeType) } : {}),
    strokeWidth: DEFAULT_STROKE_WIDTH,
    opacity: MAX_OPACITY,
    shadow: "none",
    fill: item.defaultFill ?? "",
    stroke: "",
  };
}

/**
 * Converts a `ShapeCreateDraft` (plus optional drag-drawn `overrideRect`) into a clean
 * `DiagramNodeMeta` object ready for node creation.
 */
export function draftToDiagramMeta(
  item: ShapeCatalogItem,
  draft: ShapeCreateDraft,
  overrideRect?: { width: number; height: number },
): DiagramNodeMeta {
  const rawW = overrideRect?.width ?? draft.width;
  const rawH = overrideRect?.height ?? draft.height;
  const width = Math.round(clamp(rawW, item.minWidth, MAX_SHAPE_SIZE));
  const height = Math.round(clamp(rawH, item.minHeight, MAX_SHAPE_SIZE));

  const meta: DiagramNodeMeta = {
    width,
    height,
    textAlign: item.kind === "group" || item.kind === "text" ? "left" : "center",
    fontSize: "md",
  };

  if (item.kind === "shape" && item.shapeType) {
    meta.shapeType = item.shapeType;
  }
  if (item.kind === "group") {
    meta.strokeStyle = "dashed";
  }

  const fill = draft.fill !== undefined ? draft.fill.trim() : (item.defaultFill ?? "");
  if (fill) meta.fill = fill;

  const stroke = draft.stroke?.trim() ?? "";
  if (stroke) meta.stroke = stroke;

  if (supportsCornerRadius(item.kind, item.shapeType)) {
    if (draft.cornerRadii) {
      meta.cornerRadii = {
        tl: Math.max(0, Math.round(Number.isFinite(draft.cornerRadii.tl) ? draft.cornerRadii.tl : 0)),
        tr: Math.max(0, Math.round(Number.isFinite(draft.cornerRadii.tr) ? draft.cornerRadii.tr : 0)),
        br: Math.max(0, Math.round(Number.isFinite(draft.cornerRadii.br) ? draft.cornerRadii.br : 0)),
        bl: Math.max(0, Math.round(Number.isFinite(draft.cornerRadii.bl) ? draft.cornerRadii.bl : 0)),
      };
    } else if (typeof draft.borderRadius === "number" && Number.isFinite(draft.borderRadius)) {
      meta.borderRadius = Math.max(0, Math.round(draft.borderRadius));
    }
  }

  if (typeof draft.strokeWidth === "number" && Number.isFinite(draft.strokeWidth)) {
    meta.strokeWidth = resolveStrokeWidth({ strokeWidth: draft.strokeWidth });
  }
  if (typeof draft.opacity === "number" && Number.isFinite(draft.opacity)) {
    meta.opacity = resolveOpacity({ opacity: draft.opacity });
  }
  if (draft.shadow) {
    meta.shadow = draft.shadow;
  }

  return meta;
}

/** Returns true if `val` is one of the curated `DIAGRAM_COLORS` preset IDs (including `""` for Paper). */
export function isPresetFillColor(val?: string): boolean {
  return PRESET_FILL_IDS.has((val ?? "").trim().toLowerCase());
}

/** Returns true if `val` is one of the curated `EDGE_COLORS` preset IDs (including `""` for Default). */
export function isPresetStrokeColor(val?: string): boolean {
  return PRESET_STROKE_IDS.has((val ?? "").trim().toLowerCase());
}

/**
 * Normalizes a `#rgb` or `#rrggbb` hex string into lowercase 6-digit `#rrggbb`
 * (compatible with `<input type="color" />`). Returns `null` for non-hex values.
 */
export function normalizeHexColor(val?: string): string | null {
  const trimmed = (val ?? "").trim();
  const m6 = HEX_6_RE.exec(trimmed);
  if (m6) return `#${m6[1].toLowerCase()}`;
  const m3 = HEX_3_RE.exec(trimmed);
  if (m3) {
    const [r, g, b] = m3[1].toLowerCase().split("");
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

export interface HexContrastColors {
  text: string;
  muted: string;
}

function srgbChannelToLinear(channel8: number): number {
  const c = channel8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * Computes WCAG-legible foreground text & muted colors for a custom hex fill (`#rgb` or `#rrggbb`).
 * Returns `null` for empty/palette tokens so curated themes keep using theme-adaptive `--ink` / `--muted`.
 */
export function resolveHexContrastColors(fill?: string): HexContrastColors | null {
  const hex = normalizeHexColor(fill);
  if (!hex) return null;

  const r = srgbChannelToLinear(Number.parseInt(hex.slice(1, 3), 16));
  const g = srgbChannelToLinear(Number.parseInt(hex.slice(3, 5), 16));
  const b = srgbChannelToLinear(Number.parseInt(hex.slice(5, 7), 16));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;

  return luminance > 0.42
    ? { text: "#1d1e22", muted: "#52555c" }
    : { text: "#ffffff", muted: "rgba(255, 255, 255, 0.78)" };
}
