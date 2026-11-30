import type { InkPoint, InkStroke, InkTool } from "./model.ts";

/*
  Compact storage for a page's strokes.
  JSON envelope {"v":1,"s":[[id, tool, color, size, points]]}, where `points` is base64 of
  zig-zag varints: x and y in tenths of a point, pressure 0..255, each as a delta from the
  previous point. A typical handwritten line costs ~3 bytes per point instead of ~40 in JSON.
*/

const VERSION = 1;
const TOOL_CODE: Record<InkTool, string> = { pen: "p", highlighter: "h" };
const CODE_TOOL: Record<string, InkTool> = { p: "pen", h: "highlighter" };

type Packed = [string, string, string, number, string];

const zig = (n: number) => (n << 1) ^ (n >> 31);
const unzig = (n: number) => (n >>> 1) ^ -(n & 1);

function pushVarint(out: number[], value: number) {
  let v = zig(value) >>> 0;
  while (v > 0x7f) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
}

function bytesToBase64(bytes: number[]) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.slice(i, i + 0x8000));
  return btoa(bin);
}

export function packPoints(points: InkPoint[]): string {
  const out: number[] = [];
  let px = 0;
  let py = 0;
  let pp = 0;
  for (const pt of points) {
    const x = Math.round(pt.x * 10);
    const y = Math.round(pt.y * 10);
    const p = Math.max(0, Math.min(255, Math.round(pt.p * 255)));
    pushVarint(out, x - px);
    pushVarint(out, y - py);
    pushVarint(out, p - pp);
    px = x;
    py = y;
    pp = p;
  }
  return bytesToBase64(out);
}

export function unpackPoints(b64: string): InkPoint[] {
  const bin = atob(b64);
  const vals: number[] = [];
  let cur = 0;
  let shift = 0;
  for (let i = 0; i < bin.length; i++) {
    const b = bin.charCodeAt(i);
    cur |= (b & 0x7f) << shift;
    if (b & 0x80) {
      shift += 7;
      if (shift > 28) throw new Error("bad varint");
    } else {
      vals.push(unzig(cur >>> 0));
      cur = 0;
      shift = 0;
    }
  }
  const points: InkPoint[] = [];
  let x = 0;
  let y = 0;
  let p = 0;
  for (let i = 0; i + 2 < vals.length; i += 3) {
    x += vals[i];
    y += vals[i + 1];
    p += vals[i + 2];
    points.push({ x: x / 10, y: y / 10, p: p / 255 });
  }
  return points;
}

export function encodeStrokes(strokes: InkStroke[]): string {
  if (!strokes.length) return "";
  const s: Packed[] = strokes
    .filter((k) => k.points.length > 0)
    .map((k) => [k.id, TOOL_CODE[k.tool], k.color, Math.round(k.size * 100) / 100, packPoints(k.points)]);
  return JSON.stringify({ v: VERSION, s });
}

const COLOR = /^#[0-9a-f]{6}$/i;

/** Anything unreadable is skipped rather than failing the whole page. */
export function decodeStrokes(data: string | null | undefined): InkStroke[] {
  if (!data) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return [];
  }
  const list = (parsed as { s?: unknown })?.s;
  if (!Array.isArray(list)) return [];
  const out: InkStroke[] = [];
  for (const item of list) {
    if (!Array.isArray(item) || item.length < 5) continue;
    const [id, tool, color, size, pts] = item as unknown[];
    if (typeof id !== "string" || typeof pts !== "string") continue;
    try {
      const points = unpackPoints(pts);
      if (!points.length) continue;
      out.push({
        id,
        tool: CODE_TOOL[String(tool)] ?? "pen",
        color: typeof color === "string" && COLOR.test(color) ? color : "#1f2937",
        size: typeof size === "number" && size > 0 && size < 200 ? size : 2,
        points,
      });
    } catch {
      // skip a damaged stroke
    }
  }
  return out;
}
