"use client";

import { ChevronDown, ChevronUp, ClipboardPaste, Copy, CopyPlus, Eraser, GripVertical, Hand, Highlighter, Lasso, PenLine, Redo2, Ruler, Scissors, Shapes, Trash2, Type, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useT } from "@/lib/i18n/useT";
import { getNotebookClipboard, subscribeNotebookClipboard } from "@/lib/ink/clipboard";
import { closestTextSize, TEXT_FONT_PT, type TextBoxItem, type TextSize } from "@/lib/ink/items";
import {
  ERASER_SIZES,
  HIGHLIGHTER_COLORS,
  HIGHLIGHTER_SIZES,
  PEN_COLORS,
  PEN_SIZES,
  useSettings,
  type InkSettings,
  type InkToolId,
} from "@/store/useSettings";

interface Props {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoom: (f: number) => void;
  selection: { count: number } | null;
  onDeleteSelection: () => void;
  onRecolorSelection: (color: string) => void;
  onClearSelection: () => void;
  onCopySelection: () => void;
  onCutSelection: () => void;
  onPasteSelection: () => void;
  onDuplicateSelection: () => void;
  activeText: TextBoxItem | null;
  onStyleText: (patch: { color?: string; fontSize?: number }) => void;
  ruler: boolean;
  onRuler: () => void;
}

interface DragState {
  pointerId: number;
  sx: number;
  sy: number;
  dx0: number;
  dy0: number;
  minDx: number;
  maxDx: number;
  minDy: number;
  maxDy: number;
}

/** Floating, draggable and collapsible tool strip: tools, colour/size, undo / redo. */
export function Toolbar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onZoom,
  selection,
  onDeleteSelection,
  onRecolorSelection,
  onClearSelection,
  onCopySelection,
  onCutSelection,
  onPasteSelection,
  onDuplicateSelection,
  activeText,
  onStyleText,
  ruler,
  onRuler,
}: Props) {
  const t = useT();
  const hasClipboard = !!useSyncExternalStore(subscribeNotebookClipboard, getNotebookClipboard, () => null);
  const ink = useSettings((s) => s.ink);
  const fingerDraws = useSettings((s) => s.inkFingerDraws);
  const setSettings = useSettings((s) => s.set);
  const set = (patch: Partial<InkSettings>) => setSettings({ ink: { ...ink, ...patch } });

  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [pos, setPos] = useState({ dx: 0, dy: 0 });
  const [collapsed, setCollapsed] = useState(false);

  const startDrag = (e: React.PointerEvent) => {
    const el = boxRef.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pr = parent.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const baseLeft = er.left - pos.dx;
    const baseTop = er.top - pos.dy;
    const minDx = pr.left - baseLeft;
    const maxDx = Math.max(minDx, pr.right - (baseLeft + er.width));
    const minDy = pr.top - baseTop;
    const maxDy = Math.max(minDy, pr.bottom - (baseTop + er.height));
    dragRef.current = { pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, dx0: pos.dx, dy0: pos.dy, minDx, maxDx, minDy, maxDy };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = Math.max(d.minDx, Math.min(d.maxDx, d.dx0 + (e.clientX - d.sx)));
    const dy = Math.max(d.minDy, Math.min(d.maxDy, d.dy0 + (e.clientY - d.sy)));
    setPos({ dx, dy });
  };

  const endDrag = (e: React.PointerEvent) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const tools: { id: InkToolId; label: string; icon: ReactNode }[] = [
    { id: "pen", label: t("Pen"), icon: <PenLine size={18} strokeWidth={2} /> },
    { id: "highlighter", label: t("Highlighter"), icon: <Highlighter size={18} strokeWidth={2} /> },
    { id: "text", label: t("Text"), icon: <Type size={18} strokeWidth={2} /> },
    { id: "eraser", label: t("Eraser"), icon: <Eraser size={18} strokeWidth={2} /> },
    { id: "lasso", label: t("Lasso"), icon: <Lasso size={18} strokeWidth={2} /> },
  ];

  const activeTool = tools.find((x) => x.id === ink.tool) ?? tools[0];
  const activeColor =
    ink.tool === "highlighter"
      ? ink.highlighterColor
      : ink.tool === "pen"
        ? ink.penColor
        : ink.tool === "text"
          ? (activeText?.color ?? ink.textColor)
          : null;
  const shownTextColor = activeText?.color ?? ink.textColor;
  const shownTextSize: TextSize = activeText ? closestTextSize(activeText.fontSize) : ink.textSize;

  return (
    <div
      ref={boxRef}
      style={{ transform: `translate3d(${pos.dx}px, ${pos.dy}px, 0)` }}
      className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-[12px] border border-line bg-paper/95 p-1 shadow-[0_4px_16px_rgba(15,23,42,0.12)] backdrop-blur lg:gap-1"
    >
      <button
        type="button"
        aria-label={t("Move toolbar")}
        title={t("Move toolbar")}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => setPos({ dx: 0, dy: 0 })}
        className="grid h-8 w-6 shrink-0 touch-none cursor-grab place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink active:cursor-grabbing sm:h-9"
      >
        <GripVertical size={15} strokeWidth={2} />
      </button>

      {collapsed ? (
        <>
          <button
            type="button"
            aria-label={t("Expand toolbar")}
            title={t("Expand toolbar")}
            onClick={() => setCollapsed(false)}
            className="relative grid h-9 w-9 place-items-center rounded-md bg-ink text-paper"
          >
            {activeTool.icon}
            {activeColor && (
              <span
                aria-hidden
                className="absolute bottom-1 right-1 h-2 w-2 rounded-full ring-1 ring-paper"
                style={{ backgroundColor: activeColor }}
              />
            )}
          </button>
          <IconToggle label={t("Undo")} onClick={onUndo} disabled={!canUndo}>
            <Undo2 size={18} strokeWidth={2} />
          </IconToggle>
          <IconToggle label={t("Redo")} onClick={onRedo} disabled={!canRedo}>
            <Redo2 size={18} strokeWidth={2} />
          </IconToggle>
          <IconToggle label={t("Expand toolbar")} onClick={() => setCollapsed(false)}>
            <ChevronDown size={17} strokeWidth={2} />
          </IconToggle>
        </>
      ) : (
        <>
          <div role="radiogroup" aria-label={t("Tool")} className="flex items-center gap-0.5">
            {tools.map((x) => (
              <IconToggle key={x.id} label={x.label} pressed={ink.tool === x.id} onClick={() => set({ tool: x.id })} role="radio">
                {x.icon}
              </IconToggle>
            ))}
          </div>
          <Divider />

          {selection ? (
            <div className="flex flex-wrap items-center gap-0.5 px-1">
              <span className="tabular px-1 text-[13px] text-muted">{t("{n} selected", { n: selection.count })}</span>
              <IconToggle label={t("Copy")} onClick={onCopySelection}>
                <Copy size={17} strokeWidth={2} />
              </IconToggle>
              <IconToggle label={t("Cut")} onClick={onCutSelection}>
                <Scissors size={17} strokeWidth={2} />
              </IconToggle>
              <IconToggle label={t("Duplicate")} onClick={onDuplicateSelection}>
                <CopyPlus size={17} strokeWidth={2} />
              </IconToggle>
              {hasClipboard && (
                <IconToggle label={t("Paste")} onClick={onPasteSelection}>
                  <ClipboardPaste size={17} strokeWidth={2} />
                </IconToggle>
              )}
              <Divider />
              {PEN_COLORS.map((c) => (
                <Swatch key={c} color={c} label={t("Make it this colour")} onClick={() => onRecolorSelection(c)} />
              ))}
              <IconToggle label={t("Delete selection")} onClick={onDeleteSelection}>
                <Trash2 size={17} strokeWidth={2} className="text-danger" />
              </IconToggle>
              <IconToggle label={t("Deselect")} onClick={onClearSelection}>
                <X size={17} strokeWidth={2} />
              </IconToggle>
            </div>
          ) : ink.tool === "pen" ? (
            <Options
              colors={PEN_COLORS}
              color={ink.penColor}
              onColor={(penColor) => set({ penColor })}
              sizes={PEN_SIZES}
              size={ink.penSize}
              onSize={(penSize) => set({ penSize })}
              dot={(s) => 2 + s * 1.6}
              shapes={ink.shapes}
              onShapes={(shapes) => set({ shapes })}
            />
          ) : ink.tool === "highlighter" ? (
            <Options
              colors={HIGHLIGHTER_COLORS}
              color={ink.highlighterColor}
              onColor={(highlighterColor) => set({ highlighterColor })}
              sizes={HIGHLIGHTER_SIZES}
              size={ink.highlighterSize}
              onSize={(highlighterSize) => set({ highlighterSize })}
              dot={(s) => 4 + s / 2.5}
              shapes={ink.shapes}
              onShapes={(shapes) => set({ shapes })}
            />
          ) : ink.tool === "text" ? (
            <div className="flex items-center gap-1 px-1">
              <div role="radiogroup" aria-label={t("Colour")} className="flex items-center gap-0.5">
                {PEN_COLORS.map((c) => (
                  <Swatch
                    key={c}
                    color={c}
                    selected={c === shownTextColor}
                    label={t("Colour")}
                    onClick={() => {
                      set({ textColor: c });
                      onStyleText({ color: c });
                    }}
                  />
                ))}
              </div>
              <div role="radiogroup" aria-label={t("Text size")} className="flex rounded-md border border-line p-0.5 text-[13px]">
                {(["s", "m", "l"] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    role="radio"
                    aria-checked={shownTextSize === sz}
                    aria-label={sz === "s" ? t("Small") : sz === "m" ? t("Medium") : t("Large")}
                    title={sz === "s" ? t("Small") : sz === "m" ? t("Medium") : t("Large")}
                    onClick={() => {
                      set({ textSize: sz });
                      onStyleText({ fontSize: TEXT_FONT_PT[sz] });
                    }}
                    className={`grid h-8 w-8 place-items-center rounded font-semibold uppercase ${
                      shownTextSize === sz ? "bg-sunken text-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {sz.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          ) : ink.tool === "eraser" ? (
            <div className="flex items-center gap-1 px-1">
              <div role="radiogroup" aria-label={t("Eraser")} className="flex rounded-md border border-line p-0.5 text-[13px]">
                {(["stroke", "partial"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={ink.eraser === m}
                    onClick={() => set({ eraser: m })}
                    className={`h-8 rounded px-2.5 ${ink.eraser === m ? "bg-sunken font-medium" : "text-muted hover:text-ink"}`}
                  >
                    {m === "stroke" ? t("Whole line") : t("Part")}
                  </button>
                ))}
              </div>
              <SizeDots sizes={ERASER_SIZES} size={ink.eraserSize} onSize={(eraserSize) => set({ eraserSize })} dot={(s) => 4 + s / 2.2} />
            </div>
          ) : (
            <div className="flex items-center gap-1 px-1">
              <span className="px-1 text-[13px] text-muted">{t("Circle strokes to select them, then drag to move.")}</span>
              {hasClipboard && (
                <IconToggle label={t("Paste")} onClick={onPasteSelection}>
                  <ClipboardPaste size={17} strokeWidth={2} />
                </IconToggle>
              )}
            </div>
          )}

          <Divider />
          <IconToggle label={t("Undo")} onClick={onUndo} disabled={!canUndo}>
            <Undo2 size={18} strokeWidth={2} />
          </IconToggle>
          <IconToggle label={t("Redo")} onClick={onRedo} disabled={!canRedo}>
            <Redo2 size={18} strokeWidth={2} />
          </IconToggle>
          <Divider />
          <IconToggle label={t("Zoom out")} onClick={() => onZoom(1 / 1.25)}>
            <ZoomOut size={18} strokeWidth={2} />
          </IconToggle>
          <IconToggle label={t("Zoom in")} onClick={() => onZoom(1.25)}>
            <ZoomIn size={18} strokeWidth={2} />
          </IconToggle>
          <IconToggle label={ruler ? t("Hide ruler") : t("Show ruler")} pressed={ruler} onClick={onRuler}>
            <Ruler size={18} strokeWidth={2} />
          </IconToggle>
          <IconToggle
            label={fingerDraws ? t("Finger draws (tap to make fingers scroll)") : t("Finger scrolls (tap to draw with a finger)")}
            pressed={fingerDraws}
            onClick={() => setSettings({ inkFingerDraws: !fingerDraws })}
          >
            <Hand size={18} strokeWidth={2} />
          </IconToggle>
          <IconToggle label={t("Collapse toolbar")} onClick={() => setCollapsed(true)}>
            <ChevronUp size={17} strokeWidth={2} />
          </IconToggle>
        </>
      )}
    </div>
  );
}

function Options({
  colors,
  color,
  onColor,
  sizes,
  size,
  onSize,
  dot,
  shapes,
  onShapes,
}: {
  colors: string[];
  color: string;
  onColor: (c: string) => void;
  sizes: number[];
  size: number;
  onSize: (s: number) => void;
  dot: (s: number) => number;
  shapes: boolean;
  onShapes: (on: boolean) => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-0.5 px-0.5 lg:gap-1 lg:px-1">
      <div role="radiogroup" aria-label={t("Colour")} className="flex items-center">
        {colors.map((c) => (
          <Swatch key={c} color={c} selected={c === color} label={t("Colour")} onClick={() => onColor(c)} />
        ))}
      </div>
      <SizeDots sizes={sizes} size={size} onSize={onSize} dot={dot} color={color} />
      <IconToggle
        label={shapes ? t("Shape recognition on: draw and hold to snap to a shape") : t("Shape recognition off")}
        pressed={shapes}
        onClick={() => onShapes(!shapes)}
      >
        <Shapes size={18} strokeWidth={2} />
      </IconToggle>
    </div>
  );
}

function SizeDots({ sizes, size, onSize, dot, color = "#1f2937" }: { sizes: number[]; size: number; onSize: (s: number) => void; dot: (s: number) => number; color?: string }) {
  const t = useT();
  const names = [t("Thin"), t("Medium"), t("Thick")];
  return (
    <div role="radiogroup" aria-label={t("Size")} className="flex items-center">
      {sizes.map((s, i) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={s === size}
          aria-label={names[i] ?? String(s)}
          title={names[i]}
          onClick={() => onSize(s)}
          className={`grid h-8 w-8 place-items-center rounded-md sm:h-9 sm:w-8 ${s === size ? "bg-sunken" : "hover:bg-ink/5"}`}
        >
          <span className="rounded-full" style={{ width: dot(s), height: dot(s), background: color }} />
        </button>
      ))}
    </div>
  );
}

function Swatch({ color, selected, label, onClick }: { color: string; selected?: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role={selected === undefined ? undefined : "radio"}
      aria-checked={selected}
      aria-label={label}
      onClick={onClick}
      className="grid h-8 w-6 place-items-center rounded-md hover:bg-ink/5 sm:h-9 sm:w-[26px] lg:w-7"
    >
      <span className={`h-4 w-4 rounded-full sm:h-[18px] sm:w-[18px] ${selected ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "ring-1 ring-black/15"}`} style={{ background: color }} />
    </button>
  );
}

function IconToggle({
  label,
  pressed,
  onClick,
  disabled,
  role,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  disabled?: boolean;
  role?: "radio";
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      role={role}
      aria-checked={role ? !!pressed : undefined}
      aria-pressed={role ? undefined : pressed}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-8 w-8 place-items-center rounded-md transition-colors disabled:opacity-35 sm:h-9 sm:w-8 ${pressed ? "bg-ink text-paper" : "text-ink hover:bg-ink/5"}`}
    >
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden className="mx-0.5 hidden h-5 w-px bg-line sm:inline-block" />;
