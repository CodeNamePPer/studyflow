"use client";

import { Eraser, Highlighter, Lasso, PenLine, Redo2, Type, Undo2, X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useT } from "@/lib/i18n/useT";
import { TEXT_FONT_PT } from "@/lib/ink/items";
import {
  ERASER_SIZES,
  HIGHLIGHTER_COLORS,
  HIGHLIGHTER_SIZES,
  PEN_COLORS,
  PEN_SIZES,
  useSettings,
  type InkSettings,
} from "@/store/useSettings";

export interface WheelAnchor {
  x: number;
  y: number;
  vw: number;
  vh: number;
}

interface Props {
  anchor: WheelAnchor | null;
  onClose: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onStyleText?: (patch: { color?: string; fontSize?: number }) => void;
}

const SIZE = 264;
const HALF = SIZE / 2;
const RING_R = 96;

/**
 * Apple Pencil Pro-style radial tool wheel: pops up right at the pointer when holding
 * the nib still (~360 ms) or pressing a barrel/right button, giving quick tool, colour, size and undo/redo picks.
 */
export function ToolWheel({ anchor, onClose, canUndo, canRedo, onUndo, onRedo, onStyleText }: Props) {
  const t = useT();
  const ink = useSettings((s) => s.ink);
  const setSettings = useSettings((s) => s.set);
  const set = (patch: Partial<InkSettings>) => setSettings({ ink: { ...ink, ...patch } });

  useEffect(() => {
    if (!anchor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anchor, onClose]);

  if (!anchor) return null;

  const pad = Math.min(HALF + 8, Math.floor(Math.min(anchor.vw, anchor.vh) / 2));
  const cx = Math.max(pad, Math.min(anchor.vw - pad, anchor.x));
  const cy = Math.max(pad, Math.min(anchor.vh - pad, anchor.y));

  const step = 360 / 7;
  const ringActions: {
    id: string;
    deg: number;
    label: string;
    active?: boolean;
    disabled?: boolean;
    icon: ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: "pen",
      deg: -90,
      label: t("Pen"),
      active: ink.tool === "pen",
      icon: <PenLine size={18} strokeWidth={2} />,
      onClick: () => set({ tool: "pen" }),
    },
    {
      id: "highlighter",
      deg: -90 + step,
      label: t("Highlighter"),
      active: ink.tool === "highlighter",
      icon: <Highlighter size={18} strokeWidth={2} />,
      onClick: () => set({ tool: "highlighter" }),
    },
    {
      id: "text",
      deg: -90 + step * 2,
      label: t("Text"),
      active: ink.tool === "text",
      icon: <Type size={18} strokeWidth={2} />,
      onClick: () => set({ tool: "text" }),
    },
    {
      id: "eraser",
      deg: -90 + step * 3,
      label: t("Eraser"),
      active: ink.tool === "eraser",
      icon: <Eraser size={18} strokeWidth={2} />,
      onClick: () => {
        if (ink.tool === "eraser") set({ eraser: ink.eraser === "stroke" ? "partial" : "stroke" });
        else set({ tool: "eraser" });
      },
    },
    {
      id: "lasso",
      deg: -90 + step * 4,
      label: t("Lasso"),
      active: ink.tool === "lasso",
      icon: <Lasso size={18} strokeWidth={2} />,
      onClick: () => set({ tool: "lasso" }),
    },
    {
      id: "redo",
      deg: -90 + step * 5,
      label: t("Redo"),
      disabled: !canRedo,
      icon: <Redo2 size={18} strokeWidth={2} />,
      onClick: onRedo,
    },
    {
      id: "undo",
      deg: -90 + step * 6,
      label: t("Undo"),
      disabled: !canUndo,
      icon: <Undo2 size={18} strokeWidth={2} />,
      onClick: onUndo,
    },
  ];

  const colors =
    ink.tool === "highlighter"
      ? HIGHLIGHTER_COLORS
      : ink.tool === "pen" || ink.tool === "text"
        ? PEN_COLORS
        : null;
  const activeColor =
    ink.tool === "highlighter" ? ink.highlighterColor : ink.tool === "text" ? ink.textColor : ink.penColor;
  const sizes = ink.tool === "highlighter" ? HIGHLIGHTER_SIZES : ink.tool === "eraser" ? ERASER_SIZES : ink.tool === "pen" ? PEN_SIZES : null;
  const activeSize = ink.tool === "highlighter" ? ink.highlighterSize : ink.tool === "eraser" ? ink.eraserSize : ink.penSize;
  const dotSize = (s: number) =>
    ink.tool === "highlighter" ? 4 + s / 3 : ink.tool === "eraser" ? 4 + s / 2.6 : 2 + s * 1.4;
  const sizeNames = [t("Thin"), t("Medium"), t("Thick")];

  return (
    <div
      className="absolute inset-0 z-30"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={t("Quick tool wheel")}
        style={{ left: cx - HALF, top: cy - HALF, width: SIZE, height: SIZE }}
        className="anim-pop absolute rounded-full border border-line bg-paper/95 shadow-[0_14px_38px_rgba(15,23,42,0.22)] backdrop-blur-md"
      >
        {ringActions.map((a) => {
          const rad = (a.deg * Math.PI) / 180;
          const x = Math.round(HALF + RING_R * Math.cos(rad) - 22);
          const y = Math.round(HALF + RING_R * Math.sin(rad) - 22);
          return (
            <button
              key={a.id}
              type="button"
              aria-label={a.label}
              title={a.label}
              disabled={a.disabled}
              onClick={a.onClick}
              style={{ left: x, top: y }}
              className={`absolute grid h-11 w-11 place-items-center rounded-full transition-colors disabled:opacity-30 ${
                a.active ? "bg-ink text-paper shadow-sm" : "bg-sunken/80 text-ink hover:bg-sunken"
              }`}
            >
              {a.icon}
            </button>
          );
        })}

        <div
          style={{ left: HALF - 64, top: HALF - 64, width: 128, height: 128 }}
          className="absolute flex flex-col items-center justify-center gap-1.5 rounded-full border border-line bg-sunken/70 p-2"
        >
          {colors && (
            <div role="radiogroup" aria-label={t("Colour")} className="flex max-w-[100px] flex-wrap items-center justify-center gap-1">
              {colors.map((c) => {
                const selected = c === activeColor;
                return (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={t("Colour")}
                    onClick={() => {
                      if (ink.tool === "highlighter") set({ highlighterColor: c });
                      else if (ink.tool === "text") {
                        set({ textColor: c });
                        onStyleText?.({ color: c });
                      } else set({ penColor: c });
                    }}
                    className={`h-5 w-5 rounded-full transition-transform ${
                      selected ? "scale-110 ring-2 ring-ink ring-offset-1 ring-offset-paper" : "ring-1 ring-black/20 hover:scale-105"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                );
              })}
            </div>
          )}

          {ink.tool === "text" && (
            <div role="radiogroup" aria-label={t("Text size")} className="flex rounded-full border border-line bg-paper p-0.5 text-[11px]">
              {(["s", "m", "l"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  role="radio"
                  aria-checked={ink.textSize === sz}
                  aria-label={sz === "s" ? t("Small") : sz === "m" ? t("Medium") : t("Large")}
                  onClick={() => {
                    set({ textSize: sz });
                    onStyleText?.({ fontSize: TEXT_FONT_PT[sz] });
                  }}
                  className={`rounded-full px-2 py-0.5 font-semibold uppercase ${ink.textSize === sz ? "bg-ink text-paper" : "text-muted"}`}
                >
                  {sz.toUpperCase()}
                </button>
              ))}
            </div>
          )}

          {ink.tool === "eraser" && (
            <div role="radiogroup" aria-label={t("Eraser")} className="flex rounded-full border border-line bg-paper p-0.5 text-[11px]">
              {(["stroke", "partial"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={ink.eraser === m}
                  onClick={() => set({ eraser: m })}
                  className={`rounded-full px-2 py-0.5 ${ink.eraser === m ? "bg-ink font-medium text-paper" : "text-muted"}`}
                >
                  {m === "stroke" ? t("Whole line") : t("Part")}
                </button>
              ))}
            </div>
          )}

          {sizes && (
            <div role="radiogroup" aria-label={t("Size")} className="flex items-center gap-1">
              {sizes.map((s, i) => {
                const selected = s === activeSize;
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={sizeNames[i] ?? String(s)}
                    title={sizeNames[i]}
                    onClick={() =>
                      set(ink.tool === "highlighter" ? { highlighterSize: s } : ink.tool === "eraser" ? { eraserSize: s } : { penSize: s })
                    }
                    className={`grid h-6 w-6 place-items-center rounded-full ${selected ? "bg-paper ring-1 ring-ink" : "hover:bg-paper/70"}`}
                  >
                    <span
                      className="rounded-full ring-1 ring-black/15"
                      style={{ width: dotSize(s), height: dotSize(s), background: ink.tool === "eraser" ? "#1f2937" : activeColor }}
                    />
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            aria-label={t("Close")}
            title={t("Close")}
            onClick={onClose}
            className="grid h-6 w-6 place-items-center rounded-full bg-paper text-muted shadow-sm hover:text-ink"
          >
            <X size={13} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
