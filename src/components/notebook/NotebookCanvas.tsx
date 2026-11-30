"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { NotebookPage } from "@/lib/types";
import { InkEngine, PAGE_GAP, type PageRect, type ToolState } from "./engine/InkEngine";
import type { NotebookDoc } from "./engine/NotebookDoc";
import { InkPage } from "./InkPage";
import type { PdfStore } from "./pdf/pdfStore";

export interface CanvasApi {
  undo: () => void;
  redo: () => void;
  scrollToPage: (id: string) => void;
  zoomBy: (f: number) => void;
  fitWidth: () => void;
  deleteSelection: () => void;
  recolorSelection: (color: string) => void;
  clearSelection: () => void;
}

interface Props {
  doc: NotebookDoc;
  pages: NotebookPage[];
  pdfStore: PdfStore;
  tool: ToolState;
  /** show the ruler overlay */
  ruler: boolean;
  onCurrentPage: (id: string | null) => void;
  onSelection: (sel: { count: number } | null) => void;
  onToolWheel?: (pt: { x: number; y: number; vw: number; vh: number }) => void;
  ref?: React.Ref<CanvasApi>;
}

/** Pages stacked top to bottom, centred; positions in points. */
function layout(pages: NotebookPage[]) {
  const w = Math.max(...pages.map((p) => p.width), 1);
  let y = PAGE_GAP;
  const rects: PageRect[] = pages.map((p) => {
    const r = { id: p.id, x: PAGE_GAP + (w - p.width) / 2, y, w: p.width, h: p.height };
    y += p.height + PAGE_GAP;
    return r;
  });
  return { rects, width: w + PAGE_GAP * 2, height: y };
}

export function NotebookCanvas({ doc, pages, pdfStore, tool, ruler, onCurrentPage, onSelection, onToolWheel, ref }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<InkEngine | null>(null);
  const [visible, setVisible] = useState<Set<string>>(() => new Set());
  const [renderScale, setRenderScale] = useState(1);

  // the engine reads the tool on each stroke; keep the latest without rebuilding it
  const toolRef = useRef(tool);
  const cbRef = useRef({ onCurrentPage, onSelection, onToolWheel });
  useEffect(() => {
    toolRef.current = tool;
    cbRef.current = { onCurrentPage, onSelection, onToolWheel };
  });

  useEffect(() => {
    if (!viewport.current || !stack.current || !live.current || !overlay.current) return;
    const e = new InkEngine(
      doc,
      viewport.current,
      stack.current,
      live.current,
      overlay.current,
      {
        onVisible: (ids) => setVisible(new Set(ids)),
        onRenderScale: setRenderScale,
        onCurrentPage: (id) => cbRef.current.onCurrentPage(id),
        onSelection: (s) => cbRef.current.onSelection(s),
        onToolWheel: (pt) => cbRef.current.onToolWheel?.(pt),
      },
      () => toolRef.current,
    );
    setEngine(e);
    return () => {
      e.destroy();
      setEngine(null);
    };
  }, [doc]);

  const { rects, width, height } = useMemo(() => layout(pages), [pages]);
  useEffect(() => {
    engine?.setLayout(rects, width, height);
  }, [engine, rects, width, height]);

  useLayoutEffect(() => {
    engine?.syncRenderScale(renderScale);
  }, [engine, renderScale]);

  useEffect(() => {
    engine?.setRuler(ruler);
  }, [engine, ruler]);

  // switching away from the lasso drops the selection
  useEffect(() => {
    if (tool.tool !== "lasso") engine?.clearSelection();
  }, [tool.tool, engine]);

  useImperativeHandle(
    ref,
    () => ({
      undo: () => engine?.undo(),
      redo: () => engine?.redo(),
      scrollToPage: (id) => engine?.scrollToPage(id),
      zoomBy: (f) => engine?.zoomBy(f),
      fitWidth: () => engine?.fitWidth(),
      deleteSelection: () => engine?.deleteSelection(),
      recolorSelection: (c) => engine?.recolorSelection(c),
      clearSelection: () => engine?.clearSelection(),
    }),
    [engine],
  );

  const byId = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);

  return (
    <div
      ref={viewport}
      className="relative h-full w-full touch-none select-none overflow-hidden bg-sunken"
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", cursor: tool.tool === "lasso" ? "crosshair" : "default" }}
    >
      <div ref={stack} className="absolute left-0 top-0 origin-top-left" style={{ width: width * renderScale, height: height * renderScale }}>
        {rects.map((r) => {
          const page = byId.get(r.id);
          return page ? (
            <InkPage key={r.id} page={page} rect={r} mounted={visible.has(r.id)} renderScale={renderScale} engine={engine} pdfStore={pdfStore} />
          ) : null;
        })}
      </div>
      <canvas ref={live} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas ref={overlay} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}
