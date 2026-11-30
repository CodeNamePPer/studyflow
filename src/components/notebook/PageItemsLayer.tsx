"use client";

import { GripHorizontal, Trash2 } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import {
  MIN_TEXT_WIDTH,
  TEXT_LINE_HEIGHT,
  TEXT_PAD_X,
  TEXT_PAD_Y,
  type PageItem,
  type TextBoxItem,
} from "@/lib/ink/items";
import type { NotebookDoc } from "./engine/NotebookDoc";

interface Props {
  doc: NotebookDoc;
  pageId: string;
  pageW: number;
  pageH: number;
  renderScale: number;
  /** true when the Text tool is active; false keeps pointer-events off so drawing stays 60 fps */
  interactive: boolean;
  activeItemId: string | null;
  onActivate: (pageId: string, itemId: string) => void;
  onDelete: (pageId: string, itemId: string) => void;
  onDone: () => void;
  /** called after a move/resize drag finishes so the edit session can commit one undo step */
  onTransformCommit: (pageId: string, before: PageItem, after: PageItem) => void;
}

/** DOM layer for non-stroke page items (text boxes, and later images). Subscribes only to item changes. */
export const PageItemsLayer = memo(function PageItemsLayer({
  doc,
  pageId,
  pageW,
  pageH,
  renderScale,
  interactive,
  activeItemId,
  onActivate,
  onDelete,
  onDone,
  onTransformCommit,
}: Props) {
  const [, setTick] = useState(0);
  useEffect(() => doc.onPageItems(pageId, () => setTick((v) => v + 1)), [doc, pageId]);

  const items = doc.getItems(pageId);
  if (!items.length) return null;

  return (
    <div className={`absolute inset-0 ${interactive ? "pointer-events-none" : "pointer-events-none"}`}>
      {items.map((item) => (
        <TextBoxNode
          key={item.id}
          doc={doc}
          pageId={pageId}
          pageW={pageW}
          pageH={pageH}
          item={item}
          renderScale={renderScale}
          interactive={interactive}
          active={interactive && activeItemId === item.id}
          onActivate={() => onActivate(pageId, item.id)}
          onDelete={() => onDelete(pageId, item.id)}
          onDone={onDone}
          onTransformCommit={(before, after) => onTransformCommit(pageId, before, after)}
        />
      ))}
    </div>
  );
});

interface TextNodeProps {
  doc: NotebookDoc;
  pageId: string;
  pageW: number;
  pageH: number;
  item: TextBoxItem;
  renderScale: number;
  interactive: boolean;
  active: boolean;
  onActivate: () => void;
  onDelete: () => void;
  onDone: () => void;
  onTransformCommit: (before: PageItem, after: PageItem) => void;
}

function TextBoxNode({
  doc,
  pageId,
  pageW,
  pageH,
  item,
  renderScale,
  interactive,
  active,
  onActivate,
  onDelete,
  onDone,
  onTransformCommit,
}: TextNodeProps) {
  const t = useT();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragRef = useRef<{
    mode: "move" | "resize-r" | "resize-l";
    pointerId: number;
    sx: number;
    sy: number;
    start: TextBoxItem;
  } | null>(null);

  // Focus textarea when becoming active
  useEffect(() => {
    if (!active) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, [active]);

  // Keep height synced to wrapped text (handles Thai + Latin accurately)
  useLayoutEffect(() => {
    if (!active) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    const neededPx = el.scrollHeight;
    el.style.height = `${neededPx}px`;
    const minH = item.fontSize * TEXT_LINE_HEIGHT + TEXT_PAD_Y * 2;
    const nextH = Math.max(minH, Math.ceil(neededPx / renderScale));
    if (Math.abs(nextH - item.h) >= 1) {
      updateLive(doc, pageId, item.id, { h: nextH });
    }
  }, [active, doc, pageId, item.id, item.text, item.w, item.fontSize, item.h, renderScale]);

  const startDrag = (mode: "move" | "resize-r" | "resize-l", e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { mode, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, start: { ...item } };
    doc.setBusy(true);
  };

  const onDragMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dxPt = (e.clientX - d.sx) / renderScale;
    const dyPt = (e.clientY - d.sy) / renderScale;
    const s = d.start;
    if (d.mode === "move") {
      const nx = Math.max(0, Math.min(pageW - Math.min(s.w, pageW), s.x + dxPt));
      const ny = Math.max(0, Math.min(pageH - Math.min(s.h, pageH), s.y + dyPt));
      updateLive(doc, pageId, item.id, { x: nx, y: ny });
    } else if (d.mode === "resize-r") {
      const nw = Math.max(MIN_TEXT_WIDTH, Math.min(pageW - s.x, s.w + dxPt));
      updateLive(doc, pageId, item.id, { w: nw });
    } else {
      const maxDx = s.w - MIN_TEXT_WIDTH;
      const clampedDx = Math.max(-s.x, Math.min(maxDx, dxPt));
      updateLive(doc, pageId, item.id, { x: s.x + clampedDx, w: s.w - clampedDx });
    }
  };

  const onDragEnd = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;
    doc.setBusy(false);
    const latest = doc.getItems(pageId).find((x) => x.id === item.id);
    if (latest && (latest.x !== d.start.x || latest.y !== d.start.y || latest.w !== d.start.w || latest.h !== d.start.h)) {
      onTransformCommit(d.start, latest);
    }
  };

  const fontPx = item.fontSize * renderScale;
  const padX = TEXT_PAD_X * renderScale;
  const padY = TEXT_PAD_Y * renderScale;
  const showBarBelow = item.y * renderScale < 46;

  return (
    <div
      data-item-id={item.id}
      data-notebook-item={interactive ? "1" : undefined}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        if (!active) onActivate();
      }}
      style={{
        left: item.x * renderScale,
        top: item.y * renderScale,
        width: item.w * renderScale,
        minHeight: item.h * renderScale,
        transform: item.rotation ? `rotate(${item.rotation}rad)` : undefined,
        transformOrigin: "center center",
      }}
      className={`absolute ${interactive ? "pointer-events-auto" : "pointer-events-none"} ${
        active ? "z-20 rounded-[4px] ring-2 ring-[#3e63dd] bg-paper/45" : interactive ? "z-10 cursor-text rounded-[4px] hover:ring-1 hover:ring-[#3e63dd]/60" : ""
      }`}
    >
      {active ? (
        <>
          {/* Floating move + delete controls */}
          <div
            className={`absolute left-0 z-30 flex items-center gap-0.5 rounded-lg border border-line bg-paper/95 p-0.5 shadow-md backdrop-blur ${
              showBarBelow ? "top-[calc(100%+6px)]" : "bottom-[calc(100%+6px)]"
            }`}
          >
            <button
              type="button"
              aria-label={t("Move text box")}
              title={t("Move text box")}
              onPointerDown={(e) => startDrag("move", e)}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
              className="grid h-9 w-9 touch-none cursor-grab place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink active:cursor-grabbing"
            >
              <GripHorizontal size={16} strokeWidth={2} />
            </button>
            <button
              type="button"
              aria-label={t("Delete text box")}
              title={t("Delete text box")}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="grid h-9 w-9 place-items-center rounded-md text-danger hover:bg-danger/10"
            >
              <Trash2 size={16} strokeWidth={2} />
            </button>
          </div>

          {/* Left width resize handle */}
          <div
            role="separator"
            aria-label={t("Resize text box width")}
            title={t("Resize text box width")}
            onPointerDown={(e) => startDrag("resize-l", e)}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            className="absolute -left-4 top-0 bottom-0 z-20 flex w-8 touch-none cursor-ew-resize items-center justify-center"
          >
            <span className="h-5 w-1.5 rounded-full border border-[#3e63dd] bg-paper shadow-sm" />
          </div>

          {/* Right width resize handle */}
          <div
            role="separator"
            aria-label={t("Resize text box width")}
            title={t("Resize text box width")}
            onPointerDown={(e) => startDrag("resize-r", e)}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            className="absolute -right-4 top-0 bottom-0 z-20 flex w-8 touch-none cursor-ew-resize items-center justify-center"
          >
            <span className="h-5 w-1.5 rounded-full border border-[#3e63dd] bg-paper shadow-sm" />
          </div>

          <textarea
            ref={textareaRef}
            value={item.text}
            rows={1}
            aria-label={t("Text box")}
            placeholder={t("Type here…")}
            onChange={(e) => {
              const el = e.currentTarget;
              el.style.height = "0px";
              const neededPx = el.scrollHeight;
              el.style.height = `${neededPx}px`;
              const minH = item.fontSize * TEXT_LINE_HEIGHT + TEXT_PAD_Y * 2;
              const nextH = Math.max(minH, Math.ceil(neededPx / renderScale));
              updateLive(doc, pageId, item.id, { text: e.target.value, h: nextH });
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onDone();
              }
            }}
            style={{
              fontSize: fontPx,
              lineHeight: TEXT_LINE_HEIGHT,
              color: item.color,
              padding: `${padY}px ${padX}px`,
            }}
            className="block w-full resize-none overflow-hidden bg-transparent font-normal outline-none placeholder:text-muted/50 break-words whitespace-pre-wrap"
          />
        </>
      ) : (
        <div
          style={{
            fontSize: fontPx,
            lineHeight: TEXT_LINE_HEIGHT,
            color: item.color,
            padding: `${padY}px ${padX}px`,
          }}
          className="w-full break-words whitespace-pre-wrap"
        >
          {item.text}
        </div>
      )}
    </div>
  );
}

function updateLive(doc: NotebookDoc, pageId: string, itemId: string, patch: Partial<TextBoxItem>) {
  const list = doc.getItems(pageId);
  const next = list.map((x) => (x.id === itemId && x.kind === "text" ? { ...x, ...patch } : x));
  doc.setItemsLive(pageId, next);
}
