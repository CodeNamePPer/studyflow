"use client";

import { Copy, GripVertical, Plus, Trash2, X } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import type { NotebookPage } from "@/lib/types";
import { paintStrokes } from "./engine/InkEngine";
import type { NotebookDoc } from "./engine/NotebookDoc";
import { paperStyle } from "./paper";
import { PaperPreviewIcon, templateLabel } from "./PaperPicker";
import type { PdfStore } from "./pdf/pdfStore";

const THUMB_W = 148;

interface Props {
  doc: NotebookDoc;
  pages: NotebookPage[];
  pdfStore: PdfStore;
  currentId: string | null;
  onGo: (id: string) => void;
  onEditPaper: (id: string) => void;
  onClose: () => void;
}

/** Page list: jump, reorder (drag the handle), paper, add and delete. */
export function PageSorter({ doc, pages, pdfStore, currentId, onGo, onEditPaper, onClose }: Props) {
  const t = useT();
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ id: string; to: number } | null>(null);

  const targetIndex = (clientY: number) => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>("[data-page]") ?? [])];
    let i = items.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return clientY < r.top + r.height / 2;
    });
    if (i < 0) i = items.length;
    return i;
  };

  const startDrag = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, to: pages.findIndex((p) => p.id === id) });
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return;
    const to = targetIndex(e.clientY);
    if (to !== drag.to) setDrag({ ...drag, to });
  };
  const endDrag = () => {
    if (!drag) return;
    const from = pages.findIndex((p) => p.id === drag.id);
    // index in the list without the moved page
    const to = drag.to > from ? drag.to - 1 : drag.to;
    setDrag(null);
    if (to !== from) doc.movePage(drag.id, to);
  };

  return (
    <aside className="flex h-full w-[228px] flex-col border-l border-line bg-paper sm:w-[216px]" aria-label={t("Pages")}>
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line pl-3 pr-1">
        <span className="text-[13px] font-semibold">
          {t("Pages")} <span className="tabular font-normal text-muted">{pages.length}</span>
        </span>
        <button type="button" aria-label={t("Close pages")} title={t("Close pages")} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink">
          <X size={16} strokeWidth={2} />
        </button>
      </div>
      <ol ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
        {pages.map((p, i) => (
          <li key={p.id} data-page={p.id} className="relative">
            {drag && drag.to === i && drag.id !== p.id && <span aria-hidden className="absolute -top-2 left-0 right-0 h-0.5 rounded bg-ink" />}
            <div className={`rounded-md border p-2 ${p.id === currentId ? "border-ink" : "border-line"} ${drag?.id === p.id ? "opacity-50" : ""}`}>
              <button type="button" onClick={() => onGo(p.id)} className="block w-full" aria-label={t("Go to page {n}", { n: i + 1 })}>
                <Thumb doc={doc} page={p} pdfStore={pdfStore} />
              </button>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={t("Drag to reorder")}
                    title={t("Drag to reorder")}
                    onPointerDown={(e) => startDrag(e, p.id)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={() => setDrag(null)}
                    className="grid h-8 w-7 shrink-0 touch-none cursor-grab place-items-center rounded text-muted hover:bg-ink/5"
                  >
                    <GripVertical size={15} strokeWidth={2} />
                  </span>
                  <span className="tabular text-[12px] font-medium text-muted">{i + 1}</span>
                </div>
                {p.pdfId && <span className="truncate text-[11px] text-muted">PDF · {p.pdfPage}</span>}
                <div className="flex items-center">
                  <button
                    type="button"
                    aria-label={t("Duplicate page {n}", { n: i + 1 })}
                    title={t("Duplicate page")}
                    onClick={() => {
                      const copyId = doc.duplicatePage(p.id);
                      if (copyId) onGo(copyId);
                    }}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded text-muted hover:bg-ink/5 hover:text-ink"
                  >
                    <Copy size={14} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    aria-label={t("Delete page {n}", { n: i + 1 })}
                    title={t("Delete page")}
                    onClick={() => doc.deletePage(p.id)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded text-muted hover:bg-ink/5 hover:text-danger"
                  >
                    <Trash2 size={14} strokeWidth={2} />
                  </button>
                </div>
              </div>
              {!p.pdfId && (
                <button
                  type="button"
                  onClick={() => onEditPaper(p.id)}
                  aria-label={t("Paper style")}
                  className="mt-1 flex h-8 w-full items-center gap-2 rounded-md border border-line bg-sunken/50 px-2 text-left text-[12px] font-medium text-ink transition-colors hover:border-ink/40 hover:bg-sunken"
                >
                  <PaperPreviewIcon template={p.template} paperColor={p.paperColor} />
                  <span className="min-w-0 flex-1 truncate">{t(templateLabel(p.template))}</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onGo(doc.addPage(p.id, p.pdfId ? "blank" : p.template, undefined, p.pdfId ? "white" : p.paperColor))}
              className="mt-1 flex h-7 w-full items-center justify-center gap-1 rounded text-[12px] text-muted hover:bg-ink/5 hover:text-ink"
            >
              <Plus size={13} strokeWidth={2} /> {t("Page after")}
            </button>
          </li>
        ))}
        {drag && drag.to >= pages.length && <li aria-hidden className="h-0.5 rounded bg-ink" />}
      </ol>
    </aside>
  );
}

/** Small preview; drawn only while it's in view, redrawn (at most every 0.4 s) when the ink changes. */
const Thumb = memo(function Thumb({ doc, page, pdfStore }: { doc: NotebookDoc; page: NotebookPage; pdfStore: PdfStore }) {
  const box = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const pdfBox = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const scale = THUMB_W / page.width;
  const h = Math.round(page.height * scale);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const c = ink.current;
    if (!inView || !c) return;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(THUMB_W * d);
    c.height = Math.round(h * d);
    const draw = () => {
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(scale * d, 0, 0, scale * d, 0, 0);
      paintStrokes(ctx, doc.getStrokes(page.id));
    };
    draw();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = doc.onPage(page.id, () => {
      timer ??= setTimeout(() => {
        timer = null;
        draw();
      }, 400);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
      c.width = 0;
      c.height = 0;
    };
  }, [inView, doc, page.id, scale, h]);

  useEffect(() => {
    const el = pdfBox.current;
    if (!inView || !el || !page.pdfId || !page.pdfPage) return;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full";
    el.appendChild(canvas);
    const cancel = pdfStore.render(page.pdfId, page.pdfPage, canvas, scale * Math.min(window.devicePixelRatio || 1, 2), (s) => s !== "ok" && canvas.remove());
    return () => {
      cancel();
      canvas.remove();
    };
  }, [inView, pdfStore, page.pdfId, page.pdfPage, scale]);

  return (
    <div ref={box} className="relative mx-auto overflow-hidden rounded-sm shadow-[0_0_0_1px_rgba(15,23,42,0.1)]" style={{ width: THUMB_W, height: h }}>
      <div className="absolute inset-0 origin-top-left" style={{ width: page.width, height: page.height, transform: `scale(${scale})`, ...(page.pdfId ? { backgroundColor: "#fff" } : paperStyle(page.template, 1, page.paperColor)) }} />
      <div ref={pdfBox} className="absolute inset-0" />
      <canvas ref={ink} className="absolute inset-0 h-full w-full" />
    </div>
  );
});
