"use client";

import { Eraser, Hand, Highlighter, Lasso, PenLine, Redo2, Trash2, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n/useT";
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
}

/** Floating tool strip: tools, their colour and size, undo / redo. */
export function Toolbar({ canUndo, canRedo, onUndo, onRedo, onZoom, selection, onDeleteSelection, onRecolorSelection, onClearSelection }: Props) {
  const t = useT();
  const ink = useSettings((s) => s.ink);
  const fingerDraws = useSettings((s) => s.inkFingerDraws);
  const setSettings = useSettings((s) => s.set);
  const set = (patch: Partial<InkSettings>) => setSettings({ ink: { ...ink, ...patch } });

  const tools: { id: InkToolId; label: string; icon: ReactNode }[] = [
    { id: "pen", label: t("Pen"), icon: <PenLine size={18} strokeWidth={2} /> },
    { id: "highlighter", label: t("Highlighter"), icon: <Highlighter size={18} strokeWidth={2} /> },
    { id: "eraser", label: t("Eraser"), icon: <Eraser size={18} strokeWidth={2} /> },
    { id: "lasso", label: t("Lasso"), icon: <Lasso size={18} strokeWidth={2} /> },
  ];

  return (
    <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-[12px] border border-line bg-paper/95 p-1 shadow-[0_4px_16px_rgba(15,23,42,0.12)] backdrop-blur">
      <div role="radiogroup" aria-label={t("Tool")} className="flex items-center gap-0.5">
        {tools.map((x) => (
          <IconToggle key={x.id} label={x.label} pressed={ink.tool === x.id} onClick={() => set({ tool: x.id })} role="radio">
            {x.icon}
          </IconToggle>
        ))}
      </div>
      <Divider />

      {selection ? (
        <div className="flex items-center gap-1 px-1">
          <span className="tabular px-1 text-[13px] text-muted">{t("{n} selected", { n: selection.count })}</span>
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
        />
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
        <span className="px-2 text-[13px] text-muted">{t("Circle strokes to select them, then drag to move.")}</span>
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
      <IconToggle
        label={fingerDraws ? t("Finger draws (tap to make fingers scroll)") : t("Finger scrolls (tap to draw with a finger)")}
        pressed={fingerDraws}
        onClick={() => setSettings({ inkFingerDraws: !fingerDraws })}
      >
        <Hand size={18} strokeWidth={2} />
      </IconToggle>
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
}: {
  colors: string[];
  color: string;
  onColor: (c: string) => void;
  sizes: number[];
  size: number;
  onSize: (s: number) => void;
  dot: (s: number) => number;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-1 px-1">
      <div role="radiogroup" aria-label={t("Colour")} className="flex items-center gap-0.5">
        {colors.map((c) => (
          <Swatch key={c} color={c} selected={c === color} label={t("Colour")} onClick={() => onColor(c)} />
        ))}
      </div>
      <SizeDots sizes={sizes} size={size} onSize={onSize} dot={dot} color={color} />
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
          className={`grid h-9 w-9 place-items-center rounded-md ${s === size ? "bg-sunken" : "hover:bg-ink/5"}`}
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
      className="grid h-9 w-8 place-items-center rounded-md hover:bg-ink/5"
    >
      <span className={`h-5 w-5 rounded-full ${selected ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "ring-1 ring-black/10"}`} style={{ background: color }} />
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
      className={`grid h-9 w-9 place-items-center rounded-md transition-colors disabled:opacity-35 ${pressed ? "bg-ink text-paper" : "text-ink hover:bg-ink/5"}`}
    >
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden className="mx-0.5 h-6 w-px bg-line" />;
