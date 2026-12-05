/**
 * Diagram Studio design tokens, curated color palette, shape catalog, and motion timing.
 *
 * Aesthetic direction: "Architectural Ink on Paper" — restrained paper + ink surfaces
 * with muted pigment washes that adapt automatically across StudyFlow's Light and Dark
 * themes while keeping text at WCAG AA+ contrast.
 */

export type DiagramShapeType =
  | "rect"
  | "rounded"
  | "diamond"
  | "stadium"
  | "parallelogram"
  | "cylinder"
  | "circle"
  | "hexagon"
  | "document"
  | "cloud"
  | "sticky";

export type EdgePathType = "bezier" | "straight" | "smoothstep" | "step";
export type EdgeFlowStyle = "dots" | "dash" | "pulse";
export type EdgeFlowDirection = "forward" | "reverse" | "both";
export type EdgeFlowSpeed = "slow" | "normal" | "fast";

export type ShapeCategory = "flowchart" | "system" | "structure";
export type ShapeCatalogKind = "shape" | "group" | "text";

export interface DiagramColorToken {
  id: string;
  /** Plain sentence-case English key for i18n */
  label: string;
  /** CSS color for picker swatch */
  swatch: string;
  /** Theme-adaptive surface fill (uses color-mix with --paper for Light & Dark harmony) */
  fill: string;
  /** Crisp border/outline color legible on both Light & Dark surfaces */
  stroke: string;
  /** High-contrast foreground ink */
  text: string;
}

export interface EdgeColorToken {
  id: string;
  /** Plain sentence-case English key for i18n */
  label: string;
  /** CSS color for picker swatch */
  swatch: string;
  /** Theme-adaptive connector stroke color */
  stroke: string;
}

export interface ShapeCatalogItem {
  id: DiagramShapeType | "group" | "text";
  kind: ShapeCatalogKind;
  shapeType?: DiagramShapeType;
  category: ShapeCategory;
  /** Plain sentence-case English key for i18n */
  label: string;
  defaultTitle: string;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  /** Optional default DiagramColorToken id (e.g. "amber" for sticky notes) */
  defaultFill?: string;
}

/**
 * Curated 7-token surface palette for diagram nodes and frames.
 *
 * Mixing each pigment at ~13% into `--paper` for fills and ~78% into `--ink` for strokes
 * yields soft architectural washes with dark crisp edges in Light mode and deep tinted
 * paper with lifted luminous edges in Dark mode — never neon, never muddy.
 */
export const DIAGRAM_COLORS: readonly DiagramColorToken[] = [
  {
    id: "",
    label: "Paper",
    swatch: "var(--paper)",
    fill: "var(--paper)",
    stroke: "var(--line)",
    text: "var(--ink)",
  },
  {
    id: "slate",
    label: "Slate",
    swatch: "#64748b",
    fill: "color-mix(in srgb, #64748b 13%, var(--paper))",
    stroke: "color-mix(in srgb, #64748b 78%, var(--ink))",
    text: "var(--ink)",
  },
  {
    id: "sky",
    label: "Sky",
    swatch: "#0284c7",
    fill: "color-mix(in srgb, #0284c7 13%, var(--paper))",
    stroke: "color-mix(in srgb, #0284c7 78%, var(--ink))",
    text: "var(--ink)",
  },
  {
    id: "emerald",
    label: "Emerald",
    swatch: "#229e69",
    fill: "color-mix(in srgb, #229e69 13%, var(--paper))",
    stroke: "color-mix(in srgb, #229e69 78%, var(--ink))",
    text: "var(--ink)",
  },
  {
    id: "amber",
    label: "Amber",
    swatch: "#d98a18",
    fill: "color-mix(in srgb, #d98a18 14%, var(--paper))",
    stroke: "color-mix(in srgb, #d98a18 78%, var(--ink))",
    text: "var(--ink)",
  },
  {
    id: "violet",
    label: "Violet",
    swatch: "#7c3aed",
    fill: "color-mix(in srgb, #7c3aed 13%, var(--paper))",
    stroke: "color-mix(in srgb, #7c3aed 78%, var(--ink))",
    text: "var(--ink)",
  },
  {
    id: "rose",
    label: "Rose",
    swatch: "#d9425a",
    fill: "color-mix(in srgb, #d9425a 13%, var(--paper))",
    stroke: "color-mix(in srgb, #d9425a 78%, var(--ink))",
    text: "var(--ink)",
  },
] as const;

const VIOLET_EDGE_STROKE = "color-mix(in srgb, #7c3aed 82%, var(--ink))";

/**
 * Curated 7-token connector stroke palette backed by StudyFlow's theme tokens
 * so edges stay legible in both Light and Dark modes.
 */
export const EDGE_COLORS: readonly EdgeColorToken[] = [
  {
    id: "",
    label: "Default",
    swatch: "var(--muted)",
    stroke: "var(--muted)",
  },
  {
    id: "ink",
    label: "Ink",
    swatch: "var(--ink)",
    stroke: "var(--ink)",
  },
  {
    id: "focus",
    label: "Blue",
    swatch: "var(--focus)",
    stroke: "var(--focus)",
  },
  {
    id: "emerald",
    label: "Emerald",
    swatch: "var(--success)",
    stroke: "var(--success)",
  },
  {
    id: "amber",
    label: "Amber",
    swatch: "var(--warning)",
    stroke: "var(--warning)",
  },
  {
    id: "violet",
    label: "Violet",
    swatch: VIOLET_EDGE_STROKE,
    stroke: VIOLET_EDGE_STROKE,
  },
  {
    id: "crimson",
    label: "Crimson",
    swatch: "var(--danger)",
    stroke: "var(--danger)",
  },
] as const;

const DIAGRAM_COLOR_MAP = new Map<string, DiagramColorToken>(
  DIAGRAM_COLORS.map((token) => [token.id, token]),
);

const EDGE_COLOR_MAP = new Map<string, EdgeColorToken>(
  EDGE_COLORS.map((token) => [token.id, token]),
);

/** Map canonical raw hex values onto theme-adaptive StudyFlow edge tokens. */
const EDGE_HEX_ALIASES: Record<string, string> = {
  "#1d1e22": "var(--ink)",
  "#ececee": "var(--ink)",
  "#3d5afe": "var(--focus)",
  "#8c9dff": "var(--focus)",
  "#2e9e6b": "var(--success)",
  "#43b884": "var(--success)",
  "#d97706": "var(--warning)",
  "#c97a14": "var(--warning)",
  "#e0973a": "var(--warning)",
  "#7c3aed": VIOLET_EDGE_STROKE,
  "#dc2626": "var(--danger)",
  "#bd3636": "var(--danger)",
  "#ef6363": "var(--danger)",
};

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const CSS_VAR_RE = /^var\(--[a-zA-Z0-9_-]+(?:\s*,\s*[^;{}()]+)?\)$/;
const FUNC_COLOR_RE = /^(?:rgba?|hsla?|oklch|oklab|color-mix)\([^;{}]+\)$/;
const SAFE_COLOR_KEYWORDS = new Set(["transparent", "currentcolor", "inherit"]);

function isSafeRawCssColor(value: string): boolean {
  if (HEX_COLOR_RE.test(value)) return true;
  if (CSS_VAR_RE.test(value)) return true;
  if (SAFE_COLOR_KEYWORDS.has(value.toLowerCase())) return true;
  if (FUNC_COLOR_RE.test(value) && !/url\s*\(|expression\s*\(/i.test(value)) {
    return true;
  }
  return false;
}

/** Return the matching DiagramColorToken, falling back to Paper default (`""`). */
export function getDiagramColor(id?: string): DiagramColorToken {
  const key = (id ?? "").trim().toLowerCase();
  return DIAGRAM_COLOR_MAP.get(key) ?? DIAGRAM_COLORS[0];
}

/**
 * Resolve a node/frame fill token id (`"sky"`), raw CSS hex (`"#38bdf8"`), or `""`
 * into a safe, theme-adaptive CSS color string.
 */
export function resolveDiagramFill(fill?: string): string {
  const trimmed = (fill ?? "").trim();
  if (!trimmed) return DIAGRAM_COLORS[0].fill;

  const token = DIAGRAM_COLOR_MAP.get(trimmed.toLowerCase());
  if (token) return token.fill;

  if (!isSafeRawCssColor(trimmed)) return DIAGRAM_COLORS[0].fill;

  if (
    trimmed.startsWith("var(") ||
    trimmed.startsWith("color-mix(") ||
    SAFE_COLOR_KEYWORDS.has(trimmed.toLowerCase())
  ) {
    return trimmed;
  }

  return `color-mix(in srgb, ${trimmed} 15%, var(--paper))`;
}

/**
 * Resolve a node/frame stroke token id (`"sky"`), raw CSS hex (`"#38bdf8"`), or `""`
 * into a safe CSS stroke color string.
 */
export function resolveDiagramStroke(stroke?: string): string {
  const trimmed = (stroke ?? "").trim();
  if (!trimmed) return DIAGRAM_COLORS[0].stroke;

  const lower = trimmed.toLowerCase();
  const diagramToken = DIAGRAM_COLOR_MAP.get(lower);
  if (diagramToken) return diagramToken.stroke;

  const edgeToken = EDGE_COLOR_MAP.get(lower);
  if (edgeToken) return edgeToken.stroke;

  if (!isSafeRawCssColor(trimmed)) return DIAGRAM_COLORS[0].stroke;

  return trimmed;
}

const EDGE_STATE_STROKE: Record<string, string> = {
  blocked: "var(--muted)",
  open: "var(--muted)",
  doing: "var(--ink)",
  done: "var(--success)",
  group: "var(--line)",
};

/**
 * Resolve a connector color token id (`"focus"`), diagram color id (`"sky"`),
 * raw hex (`"#3d5afe"`), or `""` (falling back to edge `state`) into a safe,
 * dark-mode-legible CSS stroke color.
 */
export function resolveEdgeColor(color?: string, state?: string): string {
  const fallback = (state && EDGE_STATE_STROKE[state]) || "var(--muted)";
  const trimmed = (color ?? "").trim();
  if (!trimmed) return fallback;

  const lower = trimmed.toLowerCase();

  const edgeToken = EDGE_COLOR_MAP.get(lower);
  if (edgeToken) return edgeToken.stroke;

  const diagramToken = DIAGRAM_COLOR_MAP.get(lower);
  if (diagramToken) return diagramToken.stroke;

  const hexAlias = EDGE_HEX_ALIASES[lower];
  if (hexAlias) return hexAlias;

  if (!isSafeRawCssColor(trimmed)) return fallback;

  return trimmed;
}

export const SHAPE_CATEGORIES: readonly { id: ShapeCategory; label: string }[] = [
  { id: "flowchart", label: "Flowchart" },
  { id: "system", label: "System" },
  { id: "structure", label: "Structure" },
] as const;

/**
 * Ordered catalog of all 11 diagram shapes plus Frame (`group`) and Text (`text`).
 * Dimensions follow StudyFlow's 4px spatial rhythm for clean snapping and alignment.
 */
export const SHAPE_CATALOG: readonly ShapeCatalogItem[] = [
  // Flowchart
  {
    id: "rect",
    kind: "shape",
    shapeType: "rect",
    category: "flowchart",
    label: "Process",
    defaultTitle: "Process",
    defaultWidth: 168,
    defaultHeight: 76,
    minWidth: 96,
    minHeight: 44,
  },
  {
    id: "rounded",
    kind: "shape",
    shapeType: "rounded",
    category: "flowchart",
    label: "Step",
    defaultTitle: "Step",
    defaultWidth: 168,
    defaultHeight: 76,
    minWidth: 96,
    minHeight: 44,
  },
  {
    id: "diamond",
    kind: "shape",
    shapeType: "diamond",
    category: "flowchart",
    label: "Decision",
    defaultTitle: "Decision?",
    defaultWidth: 152,
    defaultHeight: 116,
    minWidth: 96,
    minHeight: 72,
  },
  {
    id: "stadium",
    kind: "shape",
    shapeType: "stadium",
    category: "flowchart",
    label: "Start / End",
    defaultTitle: "Start",
    defaultWidth: 160,
    defaultHeight: 60,
    minWidth: 96,
    minHeight: 44,
  },
  {
    id: "parallelogram",
    kind: "shape",
    shapeType: "parallelogram",
    category: "flowchart",
    label: "Input / Output",
    defaultTitle: "Data I/O",
    defaultWidth: 176,
    defaultHeight: 76,
    minWidth: 112,
    minHeight: 44,
  },
  {
    id: "document",
    kind: "shape",
    shapeType: "document",
    category: "flowchart",
    label: "Document",
    defaultTitle: "Document",
    defaultWidth: 168,
    defaultHeight: 88,
    minWidth: 104,
    minHeight: 56,
  },
  {
    id: "circle",
    kind: "shape",
    shapeType: "circle",
    category: "flowchart",
    label: "Connector",
    defaultTitle: "Node",
    defaultWidth: 96,
    defaultHeight: 96,
    minWidth: 56,
    minHeight: 56,
  },
  // System
  {
    id: "cylinder",
    kind: "shape",
    shapeType: "cylinder",
    category: "system",
    label: "Database",
    defaultTitle: "Database",
    defaultWidth: 148,
    defaultHeight: 104,
    minWidth: 96,
    minHeight: 68,
  },
  {
    id: "cloud",
    kind: "shape",
    shapeType: "cloud",
    category: "system",
    label: "Cloud",
    defaultTitle: "External API",
    defaultWidth: 184,
    defaultHeight: 104,
    minWidth: 120,
    minHeight: 72,
  },
  {
    id: "hexagon",
    kind: "shape",
    shapeType: "hexagon",
    category: "system",
    label: "Service",
    defaultTitle: "Service",
    defaultWidth: 172,
    defaultHeight: 84,
    minWidth: 108,
    minHeight: 52,
  },
  // Structure
  {
    id: "sticky",
    kind: "shape",
    shapeType: "sticky",
    category: "structure",
    label: "Sticky note",
    defaultTitle: "Note",
    defaultWidth: 184,
    defaultHeight: 128,
    minWidth: 120,
    minHeight: 80,
    defaultFill: "amber",
  },
  {
    id: "group",
    kind: "group",
    category: "structure",
    label: "Frame",
    defaultTitle: "Section",
    defaultWidth: 360,
    defaultHeight: 240,
    minWidth: 180,
    minHeight: 120,
  },
  {
    id: "text",
    kind: "text",
    category: "structure",
    label: "Text",
    defaultTitle: "Label",
    defaultWidth: 168,
    defaultHeight: 44,
    minWidth: 64,
    minHeight: 32,
  },
] as const;

const SHAPE_CATALOG_MAP = new Map<string, ShapeCatalogItem>(
  SHAPE_CATALOG.map((item) => [item.id, item]),
);

/** Look up shape/group/text catalog metadata by id or DiagramShapeType. Defaults to `rect`. */
export function getShapeSpec(
  shapeType?: DiagramShapeType | "group" | "text" | (string & {}),
): ShapeCatalogItem {
  if (!shapeType) return SHAPE_CATALOG[0];
  return SHAPE_CATALOG_MAP.get(shapeType) ?? SHAPE_CATALOG[0];
}

/** Duration (in seconds) for SVG `<animateMotion>` and CSS dash data-flow animations. */
export const FLOW_SPEED_SEC: Record<EdgeFlowSpeed, number> = {
  slow: 3.6,
  normal: 2.0,
  fast: 1.05,
};
