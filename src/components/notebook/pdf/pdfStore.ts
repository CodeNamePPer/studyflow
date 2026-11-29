"use client";

import type { PDFDocumentProxy, PDFWorker } from "pdfjs-dist";
import { getRepository } from "@/lib/data";

/*
  PDF reading with as little memory as possible:
  - pdf.js loads only on notebook pages (dynamic import) and parses in its own worker
  - the file is read from its stored Blob in 64 KB ranges on demand, never copied whole into JS
  - pages render off the main thread where the browser allows (pdf.js renderer worker),
    at most two at a time, and only while they're on screen
*/

type PdfLib = typeof import("pdfjs-dist");
let libPromise: Promise<PdfLib> | null = null;
let sharedWorker: PDFWorker | null = null;

function loadLib(): Promise<PdfLib> {
  libPromise ??= import("pdfjs-dist").then((lib) => {
    try {
      if (!sharedWorker) {
        sharedWorker = lib.PDFWorker.create({
          port: new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" }),
        });
      }
    } catch {
      // fall back to pdf.js default / fake worker
    }
    try {
      if (typeof OffscreenCanvas !== "undefined" && !lib.GlobalWorkerOptions.rendererPorts.length) {
        lib.GlobalWorkerOptions.rendererPorts = [new Worker(new URL("pdfjs-dist/build/pdf.renderer.min.mjs", import.meta.url), { type: "module" })];
      }
    } catch {
      // no renderer worker: pdf.js renders on the main thread
    }
    return lib;
  });
  return libPromise;
}

async function openBlob(blob: Blob, disableWorkerRendering = false): Promise<PDFDocumentProxy> {
  const lib = await loadLib();
  class BlobRange extends lib.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      void blob
        .slice(begin, end)
        .arrayBuffer()
        .then((b) => this.onDataRange(begin, new Uint8Array(b)));
    }
  }
  const range = new BlobRange(blob.size, null);
  return lib.getDocument({
    range,
    rangeChunkSize: 65536,
    worker: sharedWorker ?? undefined,
    disableAutoFetch: true,
    disableStream: true,
    disableWorkerRendering,
    enableXfa: false,
  }).promise;
}

/** Page sizes in points (rotation applied) and the page count, read once when importing. */
export async function readPdfInfo(file: Blob, onProgress?: (done: number, total: number) => void) {
  const doc = await openBlob(file, true);
  try {
    const sizes: { width: number; height: number }[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      sizes.push({ width: Math.round(vp.width * 100) / 100, height: Math.round(vp.height * 100) / 100 });
      page.cleanup();
      if (n % 10 === 0) onProgress?.(n, doc.numPages);
    }
    return { pageCount: doc.numPages, sizes };
  } finally {
    await doc.loadingTask.destroy();
  }
}

/** Is this file a PDF at all (checks the header, not the name)? */
export async function looksLikePdf(file: Blob) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = String.fromCharCode(...head);
  return text.includes("%PDF-");
}

/* ---------- render queue: at most two pages at a time ---------- */

const MAX_RENDERS = 2;
let running = 0;
const waiting: (() => void)[] = [];
const acquire = () =>
  new Promise<void>((resolve) => {
    if (running < MAX_RENDERS) {
      running++;
      resolve();
    } else waiting.push(resolve);
  });
const release = () => {
  const next = waiting.shift();
  if (next) next();
  else running--;
};

export type PdfStatus = "ok" | "missing" | "error";

/** The PDFs of one open notebook. dispose() frees everything (call when the notebook closes or hides). */
export class PdfStore {
  private docs = new Map<string, Promise<PDFDocumentProxy | null>>();
  private status = new Map<string, PdfStatus>();
  private disposed = false;

  private doc(pdfId: string) {
    let p = this.docs.get(pdfId);
    if (!p) {
      p = (async () => {
        const blob = await getRepository().getPdfBlob(pdfId);
        if (!blob) {
          this.status.set(pdfId, "missing");
          return null;
        }
        try {
          const d = await openBlob(blob);
          if (this.disposed) {
            void d.loadingTask.destroy();
            return null;
          }
          this.status.set(pdfId, "ok");
          return d;
        } catch (e) {
          console.error("PDF open failed", e);
          this.status.set(pdfId, "error");
          return null;
        }
      })();
      this.docs.set(pdfId, p);
      // a missing file may arrive later (still uploading from another device): try again next time
      void p.then((d) => !d && this.status.get(pdfId) === "missing" && this.docs.delete(pdfId));
    }
    return p;
  }

  getStatus(pdfId: string) {
    return this.status.get(pdfId);
  }

  /**
   * Renders one page into `canvas` at `scale` canvas pixels per point.
   * Returns a cancel function. `done` gets the result once the page is drawn (or isn't).
   */
  render(pdfId: string, pageNumber: number, canvas: HTMLCanvasElement, scale: number, done: (status: PdfStatus) => void) {
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    void (async () => {
      const d = await this.doc(pdfId);
      if (cancelled) return;
      if (!d) return done(this.status.get(pdfId) ?? "error");
      await acquire();
      try {
        if (cancelled) return;
        const page = await d.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const t = page.render({ canvas, viewport });
        task = t;
        await t.promise;
        page.cleanup();
        if (!cancelled) done("ok");
      } catch (e) {
        if (!cancelled && (e as { name?: string })?.name !== "RenderingCancelledException") {
          console.error("PDF page render failed", e);
          done("error");
        }
      } finally {
        release();
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }

  dispose() {
    this.disposed = true;
    for (const p of this.docs.values()) void p.then((d) => d?.loadingTask.destroy());
    this.docs.clear();
  }
}
