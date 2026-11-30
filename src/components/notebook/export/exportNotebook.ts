"use client";

import { getRepository } from "@/lib/data";
import { exportFileName, outlineSvgPath, paperRulings, parseColor, pdfMapper, type PdfMapper } from "@/lib/ink/export";
import { HIGHLIGHTER_ALPHA, type InkStroke } from "@/lib/ink/model";
import { hasPressure, strokeOutline } from "@/lib/ink/stroke";
import type { NotebookPage } from "@/lib/types";
import { paintStrokes } from "../engine/InkEngine";
import type { NotebookDoc } from "../engine/NotebookDoc";
import { paperPalette } from "../paper";
import type { PdfStore } from "../pdf/pdfStore";

/*
  Export: the whole notebook as a PDF (vector ink over the paper, imported PDF pages copied
  in as the original vector pages so their text stays selectable), or one page as a PNG.
  pdf-lib loads only when exporting. Work is split per page with a yield in between, so the
  UI keeps responding and can show progress.
*/

export type ExportProgress = (done: number, total: number) => void;

const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

type PdfLib = typeof import("pdf-lib");
type PDFDocumentT = import("pdf-lib").PDFDocument;
type PDFPageT = import("pdf-lib").PDFPage;

/** Strokes in the order the screen paints them: highlighter under pen. */
const paintOrder = (strokes: InkStroke[]) => [...strokes.filter((s) => s.tool === "highlighter"), ...strokes.filter((s) => s.tool !== "highlighter")];

function drawPaper(lib: PdfLib, page: PDFPageT, p: NotebookPage) {
  const pal = paperPalette(p.paperColor);
  const { width: w, height: h } = p;
  const color = (c: string) => {
    const k = parseColor(c);
    return { color: lib.rgb(k.r, k.g, k.b), opacity: k.a };
  };
  page.drawRectangle({ x: 0, y: 0, width: w, height: h, ...color(pal.bg) });
  const r = paperRulings(p.template, w, h);
  const flip: PdfMapper = (x, y) => [x, h - y];
  const lines = (segs: [number, number, number, number][]) =>
    segs.map(([x0, y0, x1, y1]) => `M${x0} ${-flip(x0, y0)[1]}L${x1} ${-flip(x1, y1)[1]}`).join("");
  const stroke = (d: string, c: string, width: number, round = false) => {
    if (!d) return;
    const k = color(c);
    page.drawSvgPath(d, {
      x: 0,
      y: 0,
      borderColor: k.color,
      borderOpacity: k.opacity,
      borderWidth: width,
      borderLineCap: round ? lib.LineCapStyle.Round : lib.LineCapStyle.Butt,
    });
  };
  stroke(lines(r.rules), p.template === "grid" ? pal.grid : pal.rule, 1);
  if (r.margin) stroke(lines([r.margin]), pal.margin, 1);
  // dots: zero-length round-capped lines (one tiny operator each instead of a curve)
  stroke(r.dots.map(([x, y]) => `M${x} ${-(h - y)}L${x} ${-(h - y)}`).join(""), pal.dot, r.dotRadius * 2, true);
}

function drawInk(lib: PdfLib, page: PDFPageT, strokes: InkStroke[], map: PdfMapper) {
  for (const s of paintOrder(strokes)) {
    const outline = strokeOutline(s.points, { tool: s.tool, size: s.size, pressure: hasPressure(s.points), done: true });
    const d = outlineSvgPath(outline, map, true);
    if (!d) continue;
    const c = parseColor(s.color);
    page.drawSvgPath(d, { x: 0, y: 0, color: lib.rgb(c.r, c.g, c.b), opacity: s.tool === "highlighter" ? HIGHLIGHTER_ALPHA : 1 });
  }
}

/** The part of a PDF page that viewers (and pdf.js) show: CropBox within MediaBox. */
function visibleBox(page: PDFPageT) {
  const m = page.getMediaBox();
  const c = page.getCropBox();
  const x = Math.max(m.x, c.x);
  const y = Math.max(m.y, c.y);
  return { x, y, width: Math.min(m.x + m.width, c.x + c.width) - x, height: Math.min(m.y + m.height, c.y + c.height) - y };
}

/** The whole notebook as one PDF: a PDF page per notebook page, at the page's size in points. */
export async function exportNotebookPdf(doc: NotebookDoc, title: string, onProgress?: ExportProgress): Promise<{ file: File; missingPdfs: number }> {
  const lib = await import("pdf-lib");
  const out = await lib.PDFDocument.create();
  out.setTitle(title || "Notebook");
  out.setCreator("StudyFlow");
  const pages = doc.pages.slice();
  const total = pages.length;
  onProgress?.(0, total);

  // the original PDFs, each loaded once; their pages copied in one go so shared fonts are copied once
  const sources = new Map<string, PDFDocumentT | null>();
  const copied = new Map<string, PDFPageT[]>();
  const wanted = new Map<string, number[]>();
  for (const p of pages) {
    if (!p.pdfId || !p.pdfPage) continue;
    const list = wanted.get(p.pdfId) ?? [];
    if (!list.includes(p.pdfPage - 1)) list.push(p.pdfPage - 1);
    wanted.set(p.pdfId, list);
  }
  for (const [pdfId, indices] of wanted) {
    const blob = await getRepository().getPdfBlob(pdfId);
    let src: PDFDocumentT | null = null;
    if (blob) {
      try {
        src = await lib.PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
      } catch (e) {
        console.error("Export: couldn't read the PDF", e);
      }
    }
    sources.set(pdfId, src);
    if (src) {
      const valid = indices.filter((i) => i < src.getPageCount());
      const got = await out.copyPages(src, valid);
      valid.forEach((i, k) => copied.set(`${pdfId}:${i}`, [got[k]]));
    }
    await yieldToUi();
  }

  let missingPdfs = 0;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const strokes = doc.getStrokes(p.id);
    const src = p.pdfId ? sources.get(p.pdfId) : null;
    const pdfIdx = (p.pdfPage ?? 1) - 1;
    const key = `${p.pdfId}:${pdfIdx}`;
    if (p.pdfId && src && pdfIdx >= 0 && pdfIdx < src.getPageCount()) {
      // the original page, as vectors; a second use of the same page needs its own copy
      let page = copied.get(key)?.shift();
      if (!page) [page] = await out.copyPages(src, [pdfIdx]);
      out.addPage(page);
      drawInk(lib, page, strokes, pdfMapper(visibleBox(page), page.getRotation().angle));
    } else {
      if (p.pdfId) missingPdfs++;
      const page = out.addPage([p.width, p.height]);
      if (p.pdfId) page.drawRectangle({ x: 0, y: 0, width: p.width, height: p.height, color: lib.rgb(1, 1, 1) });
      else drawPaper(lib, page, p);
      drawInk(lib, page, strokes, (x, y) => [x, p.height - y]);
    }
    onProgress?.(i + 1, total);
    await yieldToUi();
  }

  const bytes = await out.save({ useObjectStreams: true });
  return { file: new File([bytes as BlobPart], exportFileName(title, "pdf"), { type: "application/pdf" }), missingPdfs };
}

/* ---------- one page as PNG ---------- */

function paintPaper(ctx: CanvasRenderingContext2D, p: NotebookPage) {
  const pal = paperPalette(p.paperColor);
  ctx.fillStyle = p.pdfId ? "#ffffff" : pal.bg;
  ctx.fillRect(0, 0, p.width, p.height);
  if (p.pdfId) return;
  const r = paperRulings(p.template, p.width, p.height);
  const line = (segs: [number, number, number, number][], color: string) => {
    if (!segs.length) return;
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of segs) {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  line(r.rules, p.template === "grid" ? pal.grid : pal.rule);
  if (r.margin) line([r.margin], pal.margin);
  if (r.dots.length) {
    ctx.beginPath();
    for (const [x, y] of r.dots) {
      ctx.moveTo(x + r.dotRadius, y);
      ctx.arc(x, y, r.dotRadius, 0, Math.PI * 2);
    }
    ctx.fillStyle = pal.dot;
    ctx.fill();
  }
}

function renderPdfPage(store: PdfStore, pdfId: string, pageNo: number, k: number): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    store.render(pdfId, pageNo, canvas, k, (s) => resolve(s === "ok" ? canvas : null));
  });
}

/** One page as a PNG at up to 3× (about 4.5 MP for A4). */
export async function exportPagePng(doc: NotebookDoc, pageId: string, store: PdfStore, title: string): Promise<File | null> {
  const p = doc.page(pageId);
  if (!p) return null;
  const k = Math.min(3, Math.sqrt(8_000_000 / (p.width * p.height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(p.width * k);
  canvas.height = Math.round(p.height * k);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  paintPaper(ctx, p);
  if (p.pdfId && p.pdfPage) {
    const under = await renderPdfPage(store, p.pdfId, p.pdfPage, k);
    if (under) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(under, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      under.width = 0;
      under.height = 0;
    }
  }
  paintStrokes(ctx, doc.getStrokes(pageId));
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) return null;
  const n = doc.pages.findIndex((x) => x.id === pageId) + 1;
  return new File([blob], exportFileName(doc.pages.length > 1 ? `${title || "Notebook"} - ${n}` : title, "png"), { type: "image/png" });
}

/* ---------- share or save ---------- */

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * The share sheet where there is one (iPad), otherwise a download.
 * "blocked" = sharing needs a fresh tap (the export took too long): ask the user to tap again.
 */
export async function shareOrDownload(file: File): Promise<"shared" | "downloaded" | "cancelled" | "blocked"> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: file.name });
      return "shared";
    } catch (e) {
      const name = (e as { name?: string })?.name;
      if (name === "AbortError") return "cancelled";
      if (name === "NotAllowedError") return "blocked";
      // anything else: fall back to a download
    }
  }
  downloadFile(file);
  return "downloaded";
}
