"use client";

import { getRepository } from "@/lib/data";
import { downscaleSize, MAX_IMAGE_PX } from "@/lib/ink/items";

/*
  Notebook image preparation and object-URL cache (mirrors pdfStore.ts):
  - downscales large images so the long side is <= 2000 px and encodes as WebP/JPEG
  - keeps binaries out of note_pages.items (stored in IndexedDB / Supabase Storage)
  - ImageStore caches object URLs for one open notebook and revokes them on dispose()
*/

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Couldn't decode image"));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
  mime: string;
}

/** Decodes, downscales (long side <= 2000 px), and compresses an image as WebP (or JPEG/PNG fallback). */
export async function prepareImageForNotebook(file: Blob): Promise<PreparedImage> {
  let source: CanvasImageSource;
  let naturalW = 0;
  let naturalH = 0;
  let closeBitmap: (() => void) | null = null;

  if (typeof createImageBitmap === "function") {
    try {
      const bm = await createImageBitmap(file);
      source = bm;
      naturalW = bm.width;
      naturalH = bm.height;
      closeBitmap = () => bm.close();
    } catch {
      const img = await loadImageElement(file);
      source = img;
      naturalW = img.naturalWidth;
      naturalH = img.naturalHeight;
    }
  } else {
    const img = await loadImageElement(file);
    source = img;
    naturalW = img.naturalWidth;
    naturalH = img.naturalHeight;
  }

  try {
    const { width, height } = downscaleSize(naturalW, naturalH, MAX_IMAGE_PX);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    ctx.drawImage(source, 0, 0, width, height);

    // Prefer WebP (preserves transparency and stays compact); fall back to PNG (for transparent PNGs) or JPEG
    let blob = await canvasToBlob(canvas, "image/webp", 0.86);
    if (!blob || blob.type !== "image/webp") {
      const fallbackMime = file.type === "image/png" ? "image/png" : "image/jpeg";
      blob = await canvasToBlob(canvas, fallbackMime, 0.86);
    }
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error("Couldn't encode image");
    return { blob, width, height, mime: blob.type || "image/jpeg" };
  } finally {
    closeBitmap?.();
  }
}

export type ImageStatus = "ok" | "missing";

/** Cached object URLs for images in one open notebook. Call dispose() on unmount. */
export class ImageStore {
  private urls = new Map<string, Promise<string | null>>();
  private created: string[] = [];
  private disposed = false;

  getUrl(imageId: string): Promise<string | null> {
    let p = this.urls.get(imageId);
    if (!p) {
      p = (async () => {
        const blob = await getRepository().getImageBlob(imageId);
        if (!blob || this.disposed) return null;
        const url = URL.createObjectURL(blob);
        this.created.push(url);
        return url;
      })();
      this.urls.set(imageId, p);
      // Missing image may still be uploading from another device: retry next time
      void p.then((u) => !u && this.urls.delete(imageId));
    }
    return p;
  }

  /** Pre-register a freshly inserted blob so it displays instantly without waiting on IndexedDB. */
  prime(imageId: string, blob: Blob) {
    if (this.disposed || this.urls.has(imageId)) return;
    const url = URL.createObjectURL(blob);
    this.created.push(url);
    this.urls.set(imageId, Promise.resolve(url));
  }

  dispose() {
    this.disposed = true;
    for (const u of this.created) URL.revokeObjectURL(u);
    this.created = [];
    this.urls.clear();
  }
}
