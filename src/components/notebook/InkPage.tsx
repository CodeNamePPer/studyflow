"use client";

import { memo, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import type { PageItem } from "@/lib/ink/items";
import type { NotebookPage } from "@/lib/types";
import { pagePixelScale, type InkEngine, type PageRect } from "./engine/InkEngine";
import type { NotebookDoc } from "./engine/NotebookDoc";
import type { ImageStore } from "./image/imageStore";
import { PageImagesLayer, PageItemsLayer } from "./PageItemsLayer";
import { paperStyle } from "./paper";
import type { PdfStatus, PdfStore } from "./pdf/pdfStore";

interface Props {
  doc: NotebookDoc;
  page: NotebookPage;
  rect: PageRect;
  /** on or near the screen: only then the page has canvases (memory) */
  mounted: boolean;
  renderScale: number;
  engine: InkEngine | null;
  pdfStore: PdfStore;
  imageStore: ImageStore;
  itemsInteractive: boolean;
  activeItemId: string | null;
  onActivateItem: (pageId: string, itemId: string) => void;
  onDeleteItem: (pageId: string, itemId: string) => void;
  onDoneItem: () => void;
  onTransformCommit: (pageId: string, before: PageItem, after: PageItem) => void;
}

/** One page in the stack: paper (CSS), the PDF page under it, images, its ink canvas, and its page items. */
export const InkPage = memo(function InkPage({
  doc,
  page,
  rect,
  mounted,
  renderScale,
  engine,
  pdfStore,
  imageStore,
  itemsInteractive,
  activeItemId,
  onActivateItem,
  onDeleteItem,
  onDoneItem,
  onTransformCommit,
}: Props) {
  const k = pagePixelScale(renderScale, rect.w, rect.h);
  return (
    <div
      className="absolute rounded-[3px] ring-1 ring-slate-900/15 shadow-[0_6px_20px_rgba(15,23,42,0.16),0_1px_4px_rgba(15,23,42,0.12)]"
      style={{
        left: rect.x * renderScale,
        top: rect.y * renderScale,
        width: rect.w * renderScale,
        height: rect.h * renderScale,
        ...(page.pdfId ? { backgroundColor: "#fff" } : paperStyle(page.template, renderScale, page.paperColor)),
      }}
    >
      <div className="absolute inset-0 overflow-hidden rounded-[3px]">
        {mounted && page.pdfId && page.pdfPage && <PdfLayer pdfId={page.pdfId} pdfPage={page.pdfPage} k={k} store={pdfStore} />}
        {mounted && <PageImagesLayer doc={doc} pageId={page.id} renderScale={renderScale} imageStore={imageStore} />}
        {mounted && engine && <InkLayer pageId={page.id} w={rect.w} h={rect.h} k={k} engine={engine} />}
      </div>
      {mounted && (
        <PageItemsLayer
          doc={doc}
          pageId={page.id}
          pageW={rect.w}
          pageH={rect.h}
          renderScale={renderScale}
          interactive={itemsInteractive}
          activeItemId={activeItemId}
          onActivate={onActivateItem}
          onDelete={onDeleteItem}
          onDone={onDoneItem}
          onTransformCommit={onTransformCommit}
        />
      )}
    </div>
  );
});

function InkLayer({ pageId, w, h, k, engine }: { pageId: string; w: number; h: number; k: number; engine: InkEngine }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    engine.attachPage(pageId, canvas, k);
    return () => {
      engine.detachPage(pageId);
      // give the pixels back right away (Safari counts canvas memory until then)
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [pageId, w, h, k, engine]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/**
 * The PDF page. Each render goes into a fresh canvas laid over the old one, which is removed
 * once the new one is drawn: zooming never flashes an empty page.
 */
function PdfLayer({ pdfId, pdfPage, k, store }: { pdfId: string; pdfPage: number; k: number; store: PdfStore }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<PdfStatus | "loading">("loading");
  // a missing file may still be uploading from another device: look again now and then
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (status !== "missing") return;
    const again = () => setAttempt((n) => n + 1);
    const timer = setTimeout(again, 15_000);
    window.addEventListener("online", again);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", again);
    };
  }, [status, attempt]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full";
    el.appendChild(canvas);
    let drawn = false;
    const cancel = store.render(pdfId, pdfPage, canvas, k, (s) => {
      setStatus(s);
      if (s !== "ok") return canvas.remove();
      drawn = true;
      for (const old of [...el.children]) if (old !== canvas) old.remove();
    });
    return () => {
      cancel();
      // a finished render stays up until the next one replaces it
      if (!drawn) canvas.remove();
    };
  }, [pdfId, pdfPage, k, store, attempt]);
  return (
    <>
      {/* canvases go in here by hand, so React never touches them */}
      <div ref={box} className="absolute inset-0" />
      {status === "missing" && (
        <p className="absolute inset-x-6 top-6 rounded-md bg-sunken px-3 py-2 text-[11px] text-muted">
          {t("This PDF file isn’t on this device yet. It downloads when you’re online and it has finished uploading.")}
        </p>
      )}
      {status === "error" && <p className="absolute inset-x-6 top-6 rounded-md bg-sunken px-3 py-2 text-[11px] text-danger">{t("Couldn’t open this PDF page.")}</p>}
    </>
  );
}
