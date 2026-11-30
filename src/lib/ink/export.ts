/*
  Pure helpers for exporting notebooks (PDF / PNG): page-space mapping for PDF pages,
  ink outlines as SVG path data, paper rulings, file names. No "@/" imports (node --test).
*/

/** page point (top-left origin, as shown) → PDF user space */
export type PdfMapper = (x: number, y: number) => [number, number];

export interface PdfBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Maps a point on the page as displayed (top-left origin, y down, the PDF's /Rotate applied)
 * into the PDF page's own user space (bottom-left origin, y up, unrotated), for a visible box.
 */
export function pdfMapper(box: PdfBox, rotation: number): PdfMapper {
  const x0 = box.x;
  const y0 = box.y;
  const x1 = box.x + box.width;
  const y1 = box.y + box.height;
  switch (((Math.round(rotation / 90) * 90) % 360 + 360) % 360) {
    case 90:
      return (x, y) => [x0 + y, y0 + x];
    case 180:
      return (x, y) => [x1 - x, y0 + y];
    case 270:
      return (x, y) => [x1 - y, y1 - x];
    default:
      return (x, y) => [x0 + x, y1 - y];
  }
}

/**
 * Computes the PDF drawImage anchor (bottom-left corner in PDF user space) and counter-clockwise
 * rotation in degrees for a page-space box `(x, y, w, h)` rotated clockwise by `rotation` radians.
 */
export function pdfRectPlacement(
  x: number,
  y: number,
  w: number,
  h: number,
  rotation: number,
  map: PdfMapper,
): { x: number; y: number; rotateDeg: number } {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  // local visual bottom-left is (-w/2, +h/2) from centre in screen (y-down) coordinates
  const blX = cx - (w / 2) * cos - (h / 2) * sin;
  const blY = cy - (w / 2) * sin + (h / 2) * cos;
  const [px, py] = map(blX, blY);
  const [px1, py1] = map(blX + cos, blY + sin);
  const rotateDeg = (Math.atan2(py1 - py, px1 - px) * 180) / Math.PI;
  return { x: px, y: py, rotateDeg: Math.abs(rotateDeg) < 1e-6 ? 0 : rotateDeg };
}

const num = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};

/**
 * An ink outline (perfect-freehand polygon) as SVG path data, smoothed exactly like the canvas
 * draws it (quadratic curves through the midpoints). `map` places each point; `flipY` negates y
 * (pdf-lib's drawSvgPath turns SVG y-down into PDF y-up by negating y).
 */
export function outlineSvgPath(outline: number[][], map?: PdfMapper, flipY = false): string {
  const n = outline.length;
  if (!n) return "";
  const pts = outline.map(([x, y]) => {
    const [a, b] = map ? map(x, y) : [x, y];
    return [a, flipY ? -b : b];
  });
  let d = `M${num(pts[0][0])} ${num(pts[0][1])}`;
  for (let i = 1; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    d += `Q${num(x0)} ${num(y0)} ${num((x0 + x1) / 2)} ${num((y0 + y1) / 2)}`;
  }
  return d + "Z";
}

export type Template = "blank" | "lined" | "grid" | "dotted";

/** Paper rulings in page points, matching the on-screen CSS of each template. */
export interface PaperRulings {
  /** 1 pt lines, as [x0, y0, x1, y1] (centre line) */
  rules: [number, number, number, number][];
  /** the red margin line of lined paper */
  margin: [number, number, number, number] | null;
  /** dot centres and radius (dotted paper) */
  dots: [number, number][];
  dotRadius: number;
}

export function paperRulings(template: Template | string, w: number, h: number): PaperRulings {
  const out: PaperRulings = { rules: [], margin: null, dots: [], dotRadius: 1.15 };
  if (template === "lined") {
    // CSS: 28 pt rows from y = 44, the 1 pt rule at the bottom of each row, repeated up and down
    for (let y = 15; y < h; y += 28) out.rules.push([0, y + 0.5, w, y + 0.5]);
    out.margin = [55.5, 0, 55.5, h];
  } else if (template === "grid") {
    for (let x = 0; x <= w; x += 20) out.rules.push([x, 0, x, h]);
    for (let y = 0; y <= h; y += 20) out.rules.push([0, y, w, y]);
  } else if (template === "dotted") {
    for (let y = 20; y < h; y += 20) for (let x = 20; x < w; x += 20) out.dots.push([x, y]);
  }
  return out;
}

/** "#rrggbb" or "rgba(r, g, b, a)" → 0..1 channels and alpha. */
export function parseColor(c: string): { r: number; g: number; b: number; a: number } {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.trim());
  if (hex) return { r: parseInt(hex[1], 16) / 255, g: parseInt(hex[2], 16) / 255, b: parseInt(hex[3], 16) / 255, a: 1 };
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c.trim());
  if (m) return { r: +m[1] / 255, g: +m[2] / 255, b: +m[3] / 255, a: m[4] === undefined ? 1 : +m[4] };
  return { r: 0, g: 0, b: 0, a: 1 };
}

/** A file name from the note title: no path or reserved characters, never empty. */
export function exportFileName(title: string, ext: string, fallback = "Notebook"): string {
  const clean = title
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 120)
    .trim();
  return `${clean || fallback}.${ext}`;
}
