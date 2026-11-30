"use client";

import { Check, GripHorizontal, ImageOff, Trash2 } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/useT";
import {
  MIN_IMAGE_SIZE,
  MIN_TEXT_WIDTH,
  TEXT_LINE_HEIGHT,
  TEXT_PAD_X,
  TEXT_PAD_Y,
  type ImageItem,
  type PageItem,
  type TextBoxItem,
} from "@/lib/ink/items";
import type { NotebookDoc } from "./engine/NotebookDoc";
import type { ImageStore } from "./image/imageStore";

/* ---------- visual image layer (renders under the ink canvas so users can annotate over images) ---------- */

interface ImagesLayerProps {
  doc: NotebookDoc;
  pageId: string;
  renderScale: number;
  imageStore: ImageStore;
}

export const PageImagesLayer = memo(function PageImagesLayer({ doc, pageId, renderScale, imageStore }: ImagesLayerProps) {
  const [, setTick] = useState(0);
  useEffect(() => doc.onPageItems(pageId, () => setTick((v) => v + 1)), [doc, pageId]);

  const images = doc.getItems(pageId).filter((it): it is ImageItem => it.kind === "image");
  if (!images.length) return null;

  return (
    <div className="pointer-events-none absolute inset-0">
      {images.map((item) => (
        <ImageVisual key={item.id} item={item} renderScale={renderScale} imageStore={imageStore} />
      ))}
    </div>
  );
});

function ImageVisual({ item, renderScale, imageStore }: { item: ImageItem; renderScale: number; imageStore: ImageStore }) {
  const t = useT();
  const [state, setState] = useState<{ status: "loading" | "ok" | "missing"; url: string | null }>({ status: "loading", url: null });

  useEffect(() => {
    let active = true;
    void imageStore.getUrl(item.imageId).then((url) => {
      if (!active) return;
      setState(url ? { status: "ok", url } : { status: "missing", url: null });
    });
    return () => {
      active = false;
    };
  }, [imageStore, item.imageId]);

  return (
    <div
      data-item-id={item.id}
      style={{
        left: item.x * renderScale,
        top: item.y * renderScale,
        width: item.w * renderScale,
        height: item.h * renderScale,
        transform: item.rotation ? `rotate(${item.rotation}rad)` : undefined,
        transformOrigin: "center center",
      }}
      className="absolute overflow-hidden"
    >
      {state.status === "ok" && state.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={state.url}
          alt=""
          draggable={false}
          className="h-full w-full select-none object-fill"
        />
      ) : state.status === "missing" ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 border border-dashed border-line bg-sunken/80 p-2 text-center text-[11px] text-muted">
          <ImageOff size={16} strokeWidth={1.8} />
          <span>{t("Image unavailable")}</span>
        </div>
      ) : (
        <div className="h-full w-full animate-pulse bg-sunken/60" />
      )}
    </div>
  );
}

/* ---------- interactive overlay layer (text boxes + active image move/resize/delete handles) ---------- */

interface Props {
  doc: NotebookDoc;
  pageId: string;
  pageW: number;
  pageH: number;
  renderScale: number;
  /** true when the Text tool is active; false keeps non-active items pointer-events-none for 60 fps drawing */
  interactive: boolean;
  activeItemId: string | null;
  onActivate: (pageId: string, itemId: string) => void;
  onDelete: (pageId: string, itemId: string) => void;
  onDone: () => void;
  /** called after a move/resize drag finishes so the edit session can commit one undo step */
  onTransformCommit: (pageId: string, before: PageItem, after: PageItem) => void;
}

/** DOM layer for text boxes and active image controls. Subscribes only to item changes. */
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
    <div className="pointer-events-none absolute inset-0">
      {items.map((item) =>
        item.kind === "text" ? (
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
        ) : (
          <ImageOverlayNode
            key={item.id}
            doc={doc}
            pageId={pageId}
            pageW={pageW}
            pageH={pageH}
            item={item}
            renderScale={renderScale}
            interactive={interactive}
            active={activeItemId === item.id}
            onActivate={() => onActivate(pageId, item.id)}
            onDelete={() => onDelete(pageId, item.id)}
            onDone={onDone}
            onTransformCommit={(before, after) => onTransformCommit(pageId, before, after)}
          />
        ),
      )}
    </div>
  );
});

/* ---------- image interactive move / aspect-ratio resize / delete controls ---------- */

type Corner = "nw" | "ne" | "sw" | "se";

function ImageOverlayNode({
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
}: {
  doc: NotebookDoc;
  pageId: string;
  pageW: number;
  pageH: number;
  item: ImageItem;
  renderScale: number;
  interactive: boolean;
  active: boolean;
  onActivate: () => void;
  onDelete: () => void;
  onDone: () => void;
  onTransformCommit: (before: PageItem, after: PageItem) => void;
}) {
  const t = useT();
  const dragRef = useRef<{
    mode: "move" | Corner;
    pointerId: number;
    sx: number;
    sy: number;
    start: ImageItem;
  } | null>(null);

  if (!active && !interactive) return null;

  const startDrag = (mode: "move" | Corner, e: React.PointerEvent) => {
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
      const nx = Math.max(-s.w * 0.5, Math.min(pageW - s.w * 0.5, s.x + dxPt));
      const ny = Math.max(-s.h * 0.5, Math.min(pageH - s.h * 0.5, s.y + dyPt));
      updateImageLive(doc, pageId, item.id, { x: nx, y: ny });
      return;
    }
    const aspect = s.aspect > 0 ? s.aspect : s.w / Math.max(1, s.h);
    const signX = d.mode === "ne" || d.mode === "se" ? 1 : -1;
    const signY = d.mode === "sw" || d.mode === "se" ? 1 : -1;
    // Project pointer delta onto the box's diagonal to resize smoothly while keeping aspect ratio
    const candidateW = s.w + signX * dxPt;
    const candidateH = s.h + signY * dyPt;
    const rawW = Math.abs(dxPt) >= Math.abs(dyPt) * aspect ? candidateW : candidateH * aspect;
    const minW = Math.max(MIN_IMAGE_SIZE, MIN_IMAGE_SIZE * aspect);
    const maxW = Math.min(pageW * 1.5, pageH * 1.5 * aspect);
    const nw = Math.max(minW, Math.min(maxW, rawW));
    const nh = nw / aspect;
    const nx = signX === 1 ? s.x : s.x + (s.w - nw);
    const ny = signY === 1 ? s.y : s.y + (s.h - nh);
    updateImageLive(doc, pageId, item.id, { x: nx, y: ny, w: nw, h: nh });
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

  const showBarBelow = item.y * renderScale < 46;
  const corners: { id: Corner; pos: string; cursor: string }[] = [
    { id: "nw", pos: "-left-4 -top-4", cursor: "cursor-nwse-resize" },
    { id: "ne", pos: "-right-4 -top-4", cursor: "cursor-nesw-resize" },
    { id: "sw", pos: "-left-4 -bottom-4", cursor: "cursor-nesw-resize" },
    { id: "se", pos: "-right-4 -bottom-4", cursor: "cursor-nwse-resize" },
  ];

  return (
    <div
      data-notebook-item="1"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (!active) {
          onActivate();
          return;
        }
        startDrag("move", e);
      }}
      onPointerMove={onDragMove}
      onPointerUp={onDragEnd}
      onPointerCancel={onDragEnd}
      style={{
        left: item.x * renderScale,
        top: item.y * renderScale,
        width: item.w * renderScale,
        height: item.h * renderScale,
        transform: item.rotation ? `rotate(${item.rotation}rad)` : undefined,
        transformOrigin: "center center",
      }}
      className={`pointer-events-auto absolute touch-none ${
        active ? "z-20 cursor-grab ring-2 ring-[#3e63dd] active:cursor-grabbing" : "z-10 cursor-pointer hover:ring-1 hover:ring-[#3e63dd]/60"
      }`}
    >
      {active && (
        <>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute left-0 z-30 flex items-center gap-0.5 rounded-lg border border-line bg-paper/95 p-0.5 shadow-md backdrop-blur ${
              showBarBelow ? "top-[calc(100%+6px)]" : "bottom-[calc(100%+6px)]"
            }`}
          >
            <button
              type="button"
              aria-label={t("Done")}
              title={t("Done")}
              onClick={(e) => {
                e.stopPropagation();
                onDone();
              }}
              className="grid h-9 w-9 place-items-center rounded-md text-ink hover:bg-ink/5"
            >
              <Check size={16} strokeWidth={2} />
            </button>
            <button
              type="button"
              aria-label={t("Delete image")}
              title={t("Delete image")}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="grid h-9 w-9 place-items-center rounded-md text-danger hover:bg-danger/10"
            >
              <Trash2 size={16} strokeWidth={2} />
            </button>
          </div>

          {corners.map((c) => (
            <div
              key={c.id}
              role="separator"
              aria-label={t("Resize image")}
              title={t("Resize image")}
              onPointerDown={(e) => startDrag(c.id, e)}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
              className={`absolute ${c.pos} z-30 grid h-8 w-8 touch-none ${c.cursor} place-items-center`}
            >
              <span className="h-3.5 w-3.5 rounded-full border-2 border-[#3e63dd] bg-paper shadow-sm" />
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/* ---------- text box node ---------- */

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
      updateTextLive(doc, pageId, item.id, { h: nextH });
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
      updateTextLive(doc, pageId, item.id, { x: nx, y: ny });
    } else if (d.mode === "resize-r") {
      const nw = Math.max(MIN_TEXT_WIDTH, Math.min(pageW - s.x, s.w + dxPt));
      updateTextLive(doc, pageId, item.id, { w: nw });
    } else {
      const maxDx = s.w - MIN_TEXT_WIDTH;
      const clampedDx = Math.max(-s.x, Math.min(maxDx, dxPt));
      updateTextLive(doc, pageId, item.id, { x: s.x + clampedDx, w: s.w - clampedDx });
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
              updateTextLive(doc, pageId, item.id, { text: e.target.value, h: nextH });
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

function updateTextLive(doc: NotebookDoc, pageId: string, itemId: string, patch: Partial<TextBoxItem>) {
  const list = doc.getItems(pageId);
  const next = list.map((x) => (x.id === itemId && x.kind === "text" ? { ...x, ...patch } : x));
  doc.setItemsLive(pageId, next);
}

function updateImageLive(doc: NotebookDoc, pageId: string, itemId: string, patch: Partial<ImageItem>) {
  const list = doc.getItems(pageId);
  const next = list.map((x) => (x.id === itemId && x.kind === "image" ? { ...x, ...patch } : x));
  doc.setItemsLive(pageId, next);
}
