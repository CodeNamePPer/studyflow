"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Pt } from "@/lib/ink/hit";
import { itemChange } from "@/lib/ink/history";
import {
  DEFAULT_TEXT_WIDTH,
  estimateTextHeight,
  MIN_TEXT_WIDTH,
  TEXT_FONT_PT,
  type PageItem,
  type TextBoxItem,
  type TextSize,
} from "@/lib/ink/items";
import { inkId } from "@/lib/ink/model";
import type { NotebookPage } from "@/lib/types";
import { InkEngine, PAGE_GAP, type PageRect, type ToolState } from "./engine/InkEngine";
import type { NotebookDoc } from "./engine/NotebookDoc";
import type { ImageStore } from "./image/imageStore";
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
  copySelection: () => boolean;
  cutSelection: () => boolean;
  duplicateSelection: () => boolean;
  pasteSelection: (targetPageId: string | null) => Promise<boolean>;
  styleActiveText: (patch: { color?: string; fontSize?: number }) => void;
  commitActiveText: () => void;
  selectImage: (pageId: string, itemId: string) => void;
  pageAtClient: (clientX: number, clientY: number) => { pageId: string; pt: Pt } | null;
}

interface Props {
  doc: NotebookDoc;
  pages: NotebookPage[];
  pdfStore: PdfStore;
  imageStore: ImageStore;
  tool: ToolState;
  textColor: string;
  textSize: TextSize;
  /** show the ruler overlay */
  ruler: boolean;
  onCurrentPage: (id: string | null) => void;
  onSelection: (sel: { count: number } | null) => void;
  onToolWheel?: (pt: { x: number; y: number; vw: number; vh: number }) => void;
  onActiveText?: (item: TextBoxItem | null) => void;
  ref?: React.Ref<CanvasApi>;
}

interface EditingText {
  pageId: string;
  itemId: string;
  /** null = newly created draft not yet in history */
  initial: TextBoxItem | null;
  initialIndex: number;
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

export function NotebookCanvas({
  doc,
  pages,
  pdfStore,
  imageStore,
  tool,
  textColor,
  textSize,
  ruler,
  onCurrentPage,
  onSelection,
  onToolWheel,
  onActiveText,
  ref,
}: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<InkEngine | null>(null);
  const [visible, setVisible] = useState<Set<string>>(() => new Set());
  const [renderScale, setRenderScale] = useState(1);

  const [editing, setEditing] = useState<EditingText | null>(null);
  const editingRef = useRef<EditingText | null>(null);
  const [activeImage, setActiveImage] = useState<{ pageId: string; itemId: string } | null>(null);
  const activeImageRef = useRef<{ pageId: string; itemId: string } | null>(null);

  const setActiveImageState = useCallback((next: { pageId: string; itemId: string } | null) => {
    activeImageRef.current = next;
    setActiveImage(next);
  }, []);

  const setEditingState = useCallback(
    (next: EditingText | null) => {
      editingRef.current = next;
      setEditing(next);
      if (!next) {
        onActiveText?.(null);
      } else {
        const cur = doc.getItems(next.pageId).find((x) => x.id === next.itemId);
        onActiveText?.(cur && cur.kind === "text" ? cur : null);
      }
    },
    [doc, onActiveText],
  );

  const commitActiveText = useCallback(() => {
    const e = editingRef.current;
    if (!e) return;
    setEditingState(null);
    const list = doc.getItems(e.pageId);
    const cur = list.find((x) => x.id === e.itemId);
    if (!cur || cur.kind !== "text") return;
    if (!cur.text.trim()) {
      doc.setItemsLive(
        e.pageId,
        list.filter((x) => x.id !== e.itemId),
      );
      if (e.initial) {
        doc.record({ kind: "items", pageId: e.pageId, removed: [{ index: e.initialIndex, item: e.initial }], added: [] });
      }
      return;
    }
    if (!e.initial) {
      doc.record({ kind: "items", pageId: e.pageId, removed: [], added: [{ ...cur }] });
    } else if (
      cur.text !== e.initial.text ||
      cur.x !== e.initial.x ||
      cur.y !== e.initial.y ||
      cur.w !== e.initial.w ||
      cur.h !== e.initial.h ||
      cur.color !== e.initial.color ||
      cur.fontSize !== e.initial.fontSize
    ) {
      doc.record({
        kind: "items",
        pageId: e.pageId,
        removed: [{ index: e.initialIndex, item: e.initial }],
        added: [{ ...cur }],
      });
    }
  }, [doc, setEditingState]);

  const textOptsRef = useRef({ textColor, textSize });
  useEffect(() => {
    textOptsRef.current = { textColor, textSize };
  }, [textColor, textSize]);

  const handleTextTap = useCallback(
    (pageId: string, pt: Pt) => {
      if (activeImageRef.current) {
        setActiveImageState(null);
        return;
      }
      if (editingRef.current) {
        commitActiveText();
        return;
      }
      const page = doc.page(pageId);
      if (!page) return;
      const fontSize = TEXT_FONT_PT[textOptsRef.current.textSize];
      const w = Math.max(MIN_TEXT_WIDTH, Math.min(DEFAULT_TEXT_WIDTH, page.width - 24));
      const h = estimateTextHeight("", w, fontSize);
      const x = Math.max(8, Math.min(page.width - w - 8, pt.x - 12));
      const y = Math.max(8, Math.min(page.height - h - 8, pt.y - h / 2));
      const draft: TextBoxItem = {
        id: inkId(),
        kind: "text",
        x,
        y,
        w,
        h,
        text: "",
        color: textOptsRef.current.textColor,
        fontSize,
      };
      doc.setItemsLive(pageId, [...doc.getItems(pageId), draft]);
      setEditingState({ pageId, itemId: draft.id, initial: null, initialIndex: -1 });
    },
    [commitActiveText, doc, setActiveImageState, setEditingState],
  );

  const handleActivateItem = useCallback(
    (pageId: string, itemId: string) => {
      if (editingRef.current?.itemId === itemId || activeImageRef.current?.itemId === itemId) return;
      commitActiveText();
      setActiveImageState(null);
      const list = doc.getItems(pageId);
      const idx = list.findIndex((x) => x.id === itemId);
      const item = idx >= 0 ? list[idx] : undefined;
      if (!item) return;
      if (item.kind === "text") {
        setEditingState({ pageId, itemId, initial: { ...item }, initialIndex: idx });
      } else {
        setActiveImageState({ pageId, itemId });
      }
    },
    [commitActiveText, doc, setActiveImageState, setEditingState],
  );

  const handleDeleteItem = useCallback(
    (pageId: string, itemId: string) => {
      if (activeImageRef.current?.itemId === itemId) setActiveImageState(null);
      const e = editingRef.current;
      if (e && e.pageId === pageId && e.itemId === itemId) {
        setEditingState(null);
        const list = doc.getItems(pageId);
        doc.setItemsLive(
          pageId,
          list.filter((x) => x.id !== itemId),
        );
        if (e.initial) {
          doc.record({ kind: "items", pageId, removed: [{ index: e.initialIndex, item: e.initial }], added: [] });
        }
        return;
      }
      doc.applyItems(itemChange(pageId, doc.getItems(pageId), [itemId]));
    },
    [doc, setActiveImageState, setEditingState],
  );

  const handleDoneItem = useCallback(() => {
    commitActiveText();
    setActiveImageState(null);
  }, [commitActiveText, setActiveImageState]);

  const handleCanvasPointerDown = useCallback(() => {
    if (activeImageRef.current) setActiveImageState(null);
  }, [setActiveImageState]);

  const handleTransformCommit = useCallback(
    (pageId: string, before: PageItem, after: PageItem) => {
      const e = editingRef.current;
      if (e && e.pageId === pageId && e.itemId === before.id) {
        if (!e.initial) return; // draft hasn't been committed yet
        if (before.kind === "text" && after.kind === "text" && before.text === e.initial.text) {
          doc.record({
            kind: "items",
            pageId,
            removed: [{ index: e.initialIndex, item: before }],
            added: [{ ...after }],
          });
          const nextIdx = doc.getItems(pageId).findIndex((x) => x.id === after.id);
          editingRef.current = { ...e, initial: { ...after }, initialIndex: nextIdx >= 0 ? nextIdx : e.initialIndex };
        }
        return;
      }
      const list = doc.getItems(pageId);
      const idx = list.findIndex((x) => x.id === after.id);
      doc.record({
        kind: "items",
        pageId,
        removed: [{ index: idx >= 0 ? idx : list.length, item: before }],
        added: [{ ...after }],
      });
    },
    [doc],
  );

  const styleActiveText = useCallback(
    (patch: { color?: string; fontSize?: number }) => {
      const e = editingRef.current;
      if (!e) return;
      const list = doc.getItems(e.pageId);
      const cur = list.find((x) => x.id === e.itemId);
      if (!cur || cur.kind !== "text") return;
      const next: TextBoxItem = { ...cur, ...patch };
      if (next.color === cur.color && next.fontSize === cur.fontSize) return;
      doc.setItemsLive(
        e.pageId,
        list.map((x) => (x.id === e.itemId ? next : x)),
      );
      onActiveText?.(next);
      if (e.initial && cur.text === e.initial.text) {
        doc.record({
          kind: "items",
          pageId: e.pageId,
          removed: [{ index: e.initialIndex, item: cur }],
          added: [{ ...next }],
        });
        editingRef.current = { ...e, initial: { ...next } };
      }
    },
    [doc, onActiveText],
  );

  // the engine reads the tool on each stroke; keep the latest without rebuilding it
  const toolRef = useRef(tool);
  const cbRef = useRef({ onCurrentPage, onSelection, onToolWheel, handleTextTap, handleCanvasPointerDown });
  useEffect(() => {
    toolRef.current = tool;
    cbRef.current = { onCurrentPage, onSelection, onToolWheel, handleTextTap, handleCanvasPointerDown };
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
        onTextTap: (pageId, pt) => cbRef.current.handleTextTap(pageId, pt),
        onCanvasPointerDown: () => cbRef.current.handleCanvasPointerDown(),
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

  // switching away from lasso drops selection; switching away from text commits active text box
  useEffect(() => {
    if (tool.tool !== "lasso") engine?.clearSelection();
    if (tool.tool !== "text" && editingRef.current) commitActiveText();
  }, [tool.tool, engine, commitActiveText]);

  // commit active text on unmount
  useEffect(() => () => commitActiveText(), [commitActiveText]);

  useImperativeHandle(
    ref,
    () => ({
      undo: () => {
        if (editingRef.current) commitActiveText();
        setActiveImageState(null);
        engine?.undo();
      },
      redo: () => {
        if (editingRef.current) commitActiveText();
        setActiveImageState(null);
        engine?.redo();
      },
      scrollToPage: (id) => engine?.scrollToPage(id),
      zoomBy: (f) => engine?.zoomBy(f),
      fitWidth: () => engine?.fitWidth(),
      deleteSelection: () => engine?.deleteSelection(),
      recolorSelection: (c) => engine?.recolorSelection(c),
      clearSelection: () => engine?.clearSelection(),
      copySelection: () => engine?.copySelection() ?? false,
      cutSelection: () => engine?.cutSelection() ?? false,
      duplicateSelection: () => engine?.duplicateSelection() ?? false,
      pasteSelection: (pageId) => engine?.pasteClipboard(pageId, imageStore) ?? Promise.resolve(false),
      styleActiveText,
      commitActiveText,
      selectImage: (pageId, itemId) => {
        commitActiveText();
        engine?.clearSelection();
        setActiveImageState({ pageId, itemId });
      },
      pageAtClient: (x, y) => engine?.pageAtClient(x, y) ?? null,
    }),
    [engine, commitActiveText, imageStore, setActiveImageState, styleActiveText],
  );

  const byId = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);
  const itemsInteractive = tool.tool === "text";

  return (
    <div
      ref={viewport}
      className="relative h-full w-full touch-none select-none overflow-hidden bg-sunken"
      style={{
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
        cursor: tool.tool === "lasso" ? "crosshair" : tool.tool === "text" ? "text" : "default",
      }}
    >
      <div ref={stack} className="absolute left-0 top-0 origin-top-left" style={{ width: width * renderScale, height: height * renderScale }}>
        {rects.map((r) => {
          const page = byId.get(r.id);
          const activeId =
            editing?.pageId === r.id
              ? editing.itemId
              : activeImage?.pageId === r.id
                ? activeImage.itemId
                : null;
          return page ? (
            <InkPage
              key={r.id}
              doc={doc}
              page={page}
              rect={r}
              mounted={visible.has(r.id)}
              renderScale={renderScale}
              engine={engine}
              pdfStore={pdfStore}
              imageStore={imageStore}
              itemsInteractive={itemsInteractive}
              activeItemId={activeId}
              onActivateItem={handleActivateItem}
              onDeleteItem={handleDeleteItem}
              onDoneItem={handleDoneItem}
              onTransformCommit={handleTransformCommit}
            />
          ) : null;
        })}
      </div>
      <canvas ref={live} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas ref={overlay} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}
