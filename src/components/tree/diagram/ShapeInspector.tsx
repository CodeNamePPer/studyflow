"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Copy,
  Lock,
  Plus,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Segmented, inputBaseClass } from "@/components/ui/Pickers";
import {
  DIAGRAM_COLORS,
  EDGE_COLORS,
  SHAPE_CATALOG,
  getShapeSpec,
} from "@/lib/diagram/palette";
import {
  MAX_SHAPE_SIZE,
  SHADOW_OPTIONS,
  SHAPE_SIZE_PRESETS,
  STROKE_WIDTH_OPTIONS,
  computeAspectLockedSize,
  computePresetSize,
  isPresetFillColor,
  isPresetStrokeColor,
  normalizeHexColor,
  resolveCornerRadii,
  resolveOpacity,
  resolveStrokeWidth,
  supportsCornerRadius,
} from "@/lib/diagram/shape-style";
import { useIsDesktop } from "@/lib/hooks";
import { useT } from "@/lib/i18n/useT";
import type {
  CornerRadii,
  DiagramNodeMeta,
  DiagramShadow,
  DiagramShapeType,
  StrokeStyle,
  TaskNode,
} from "@/lib/types";
import { ShapeGlyph } from "./ShapeDock";

export interface ShapeInspectorProps {
  node: TaskNode;
  onUpdate: (patch: Partial<TaskNode>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const SHAPE_ITEMS = SHAPE_CATALOG.filter(
  (item): item is typeof item & { shapeType: DiagramShapeType } =>
    item.kind === "shape" && Boolean(item.shapeType),
);

const ALIGN_OPTIONS: readonly {
  id: "left" | "center" | "right";
  label: string;
}[] = [
  { id: "left", label: "Left" },
  { id: "center", label: "Center" },
  { id: "right", label: "Right" },
];

export type CornerGlyphKind = "all" | "split" | "tl" | "tr" | "bl" | "br";

/** Crisp 12x12 corner icon for uniform/individual corner radius controls. */
export function CornerGlyph({
  kind,
  className = "h-3 w-3",
}: {
  kind: CornerGlyphKind;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {kind === "all" && <rect x="2.25" y="2.25" width="9.5" height="9.5" rx="2.75" />}
      {kind === "split" && (
        <>
          <path d="M2.25 5.25 V4.25 A2 2 0 0 1 4.25 2.25 H5.25" />
          <path d="M8.75 2.25 H9.75 A2 2 0 0 1 11.75 4.25 V5.25" />
          <path d="M11.75 8.75 V9.75 A2 2 0 0 1 9.75 11.75 H8.75" />
          <path d="M5.25 11.75 H4.25 A2 2 0 0 1 2.25 9.75 V8.75" />
        </>
      )}
      {kind === "tl" && <path d="M2.5 11 V5.5 A3 3 0 0 1 5.5 2.5 H11" />}
      {kind === "tr" && <path d="M3 2.5 H8.5 A3 3 0 0 1 11.5 5.5 V11" />}
      {kind === "bl" && <path d="M2.5 3 V8.5 A3 3 0 0 0 5.5 11.5 H11" />}
      {kind === "br" && <path d="M3 11.5 H8.5 A3 3 0 0 0 11.5 8.5 V3" />}
    </svg>
  );
}

/** Compact tabular numeric input that clamps on commit and isolates keyboard shortcuts. */
export function NumericField({
  value,
  min,
  max,
  prefix,
  suffix,
  ariaLabel,
  onCommit,
  className = "",
}: {
  value: number;
  min: number;
  max: number;
  prefix?: ReactNode;
  suffix?: string;
  ariaLabel: string;
  onCommit: (next: number) => void;
  className?: string;
}) {
  const [text, setText] = useState(() => String(Math.round(value)));
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const displayed = focused ? text : String(Math.round(value));

  const commitRaw = (raw: string) => {
    const parsed = Number(raw.trim());
    if (!Number.isFinite(parsed)) {
      setText(String(Math.round(value)));
      return;
    }
    const clamped = Math.max(min, Math.min(max, Math.round(parsed)));
    setText(String(clamped));
    if (clamped !== Math.round(value)) {
      onCommit(clamped);
    }
  };

  return (
    <label
      className={`flex h-7 items-center gap-1 rounded-[7px] border border-line bg-sunken/70 px-2 text-xs text-ink transition-colors focus-within:border-focus focus-within:bg-paper focus-within:ring-2 focus-within:ring-focus/25 ${className}`}
    >
      {prefix && (
        <span
          aria-hidden="true"
          className="flex shrink-0 select-none items-center text-[11px] font-medium text-muted"
        >
          {prefix}
        </span>
      )}
      <input
        ref={inputRef}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={displayed}
        aria-label={ariaLabel}
        onFocus={(e) => {
          setFocused(true);
          setText(String(Math.round(value)));
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          const parsed = Number(next.trim());
          if (next.trim() !== "" && Number.isFinite(parsed)) {
            const rounded = Math.round(parsed);
            if (rounded >= min && rounded <= max && rounded !== Math.round(value)) {
              onCommit(rounded);
            }
          }
        }}
        onBlur={() => {
          setFocused(false);
          commitRaw(text);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commitRaw(text);
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setFocused(false);
            setText(String(Math.round(value)));
            e.currentTarget.blur();
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 1;
            const base = Number.isFinite(Number(text.trim()))
              ? Math.round(Number(text.trim()))
              : Math.round(value);
            const next = Math.max(
              min,
              Math.min(max, base + (e.key === "ArrowUp" ? step : -step)),
            );
            setText(String(next));
            if (next !== Math.round(value)) onCommit(next);
          }
        }}
        className="font-sans tabular min-w-0 flex-1 bg-transparent text-right text-[12px] font-medium text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {suffix && (
        <span aria-hidden="true" className="shrink-0 select-none text-[10.5px] text-muted">
          {suffix}
        </span>
      )}
    </label>
  );
}

/** Circular custom hex color picker swatch aligned with preset color rows. */
export function CustomColorSwatch({
  active,
  hexValue,
  fallbackHex,
  ariaLabel,
  title,
  onChange,
}: {
  active: boolean;
  hexValue: string | null;
  fallbackHex: string;
  ariaLabel: string;
  title: string;
  onChange: (hex: string) => void;
}) {
  const inputVal = hexValue ?? fallbackHex;
  return (
    <label
      title={title}
      className={`relative grid h-[26px] w-[26px] cursor-pointer place-items-center overflow-hidden rounded-full border border-line transition focus-within:ring-2 focus-within:ring-focus focus-within:ring-offset-2 focus-within:ring-offset-paper ${
        active
          ? "ring-2 ring-ink ring-offset-2 ring-offset-paper"
          : "hover:opacity-90"
      }`}
      style={{
        background: active
          ? inputVal
          : "conic-gradient(from 0deg, #e5484d, #e2a336, #2e9e6b, #0284c7, #7c3aed, #d9425a, #e5484d)",
      }}
    >
      <span className="sr-only">{ariaLabel}</span>
      {active ? (
        <Check
          size={12}
          strokeWidth={3}
          aria-hidden="true"
          className="pointer-events-none text-white mix-blend-difference"
        />
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none grid h-4 w-4 place-items-center rounded-full bg-paper text-ink"
        >
          <Plus size={10.5} strokeWidth={2.4} />
        </span>
      )}
      <input
        type="color"
        value={inputVal}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

export function ShapeInspector({
  node,
  onUpdate,
  onDuplicate,
  onDelete,
  onClose,
}: ShapeInspectorProps) {
  const t = useT();
  const isDesktop = useIsDesktop();
  const diagram = useMemo<DiagramNodeMeta>(() => node.diagram ?? {}, [node.diagram]);

  const [titleDraft, setTitleDraft] = useState(node.title);
  const [subtitleDraft, setSubtitleDraft] = useState(diagram.subtitle ?? "");
  const [lockAspect, setLockAspect] = useState(false);

  const syncKey = `${node.id}:${node.title}:${diagram.subtitle ?? ""}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setTitleDraft(node.title);
    setSubtitleDraft(diagram.subtitle ?? "");
  }

  useEffect(() => {
    if (titleDraft === node.title) return;
    const timer = setTimeout(() => onUpdate({ title: titleDraft }), 250);
    return () => clearTimeout(timer);
  }, [titleDraft, node.title, onUpdate]);

  useEffect(() => {
    if (subtitleDraft === (diagram.subtitle ?? "")) return;
    const timer = setTimeout(
      () => onUpdate({ diagram: { ...diagram, subtitle: subtitleDraft } }),
      250,
    );
    return () => clearTimeout(timer);
  }, [subtitleDraft, diagram, onUpdate]);

  if (node.kind !== "shape" && node.kind !== "group" && node.kind !== "text") {
    return null;
  }

  const isShape = node.kind === "shape";
  const isText = node.kind === "text";

  const activeShape: DiagramShapeType = diagram.shapeType ?? "rect";
  const spec = getShapeSpec(isShape ? activeShape : node.kind);
  const currentW = Math.round(diagram.width ?? spec.defaultWidth);
  const currentH = Math.round(diagram.height ?? spec.defaultHeight);

  const activeFill = (diagram.fill ?? "").trim();
  const activeStroke = (diagram.stroke ?? "").trim();
  const activeStrokeStyle: StrokeStyle = diagram.strokeStyle ?? "solid";
  const activeStrokeWidth = resolveStrokeWidth(diagram);
  const activeOpacity = resolveOpacity(diagram);
  const opacityPct = Math.round(activeOpacity * 100);
  const activeShadow: DiagramShadow = diagram.shadow ?? "none";
  const activeAlign = diagram.textAlign ?? (node.kind === "group" ? "left" : "center");
  const activeFontSize = diagram.fontSize ?? "md";

  const showCornerRadius = supportsCornerRadius(node.kind, isShape ? activeShape : undefined);
  const resolvedRadii = resolveCornerRadii(diagram, node.kind, currentW, currentH);
  const isIndependentCorners = Boolean(diagram.cornerRadii);
  const maxCorner = Math.max(0, Math.floor(Math.min(currentW, currentH) / 2));
  const sliderMaxCorner = Math.min(64, maxCorner);

  const isCustomFill = Boolean(activeFill) && !isPresetFillColor(activeFill);
  const isCustomStroke = Boolean(activeStroke) && !isPresetStrokeColor(activeStroke);

  const patchDiagram = (patch: Partial<DiagramNodeMeta>) => {
    onUpdate({
      diagram: {
        ...diagram,
        ...patch,
      },
    });
  };

  const handleSizeCommit = (axis: "width" | "height", nextVal: number) => {
    if (lockAspect) {
      const next = computeAspectLockedSize(
        axis,
        nextVal,
        currentW,
        currentH,
        spec.minWidth,
        spec.minHeight,
        MAX_SHAPE_SIZE,
        MAX_SHAPE_SIZE,
      );
      patchDiagram({ width: next.width, height: next.height });
    } else {
      patchDiagram(axis === "width" ? { width: nextVal } : { height: nextVal });
    }
  };

  const handleCornerChange = (corner: keyof CornerRadii, nextVal: number) => {
    patchDiagram({
      cornerRadii: {
        ...resolvedRadii,
        [corner]: nextVal,
      },
      borderRadius: undefined,
    });
  };

  const panelBody = (
    <>
      {/* Header: editable title + close */}
      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
        <input
          type="text"
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={() => {
            if (titleDraft !== node.title) onUpdate({ title: titleDraft });
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              if (titleDraft !== node.title) onUpdate({ title: titleDraft });
              e.currentTarget.blur();
            } else if (e.key === "Escape") {
              setTitleDraft(node.title);
              e.currentTarget.blur();
            }
          }}
          placeholder={t("Label")}
          aria-label={t("Title")}
          className={`${inputBaseClass} min-w-0 flex-1 py-1.5 text-sm`}
        />
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label={t("Close")}
          title={t("Close")}
          className="h-8 w-8 text-muted hover:text-ink"
        >
          <X size={16} />
        </Button>
      </div>

      {/* Scrollable controls */}
      <div className="sidebar-scroll flex-1 space-y-4 overflow-y-auto px-3.5 py-3.5">
        {/* Subtitle (shape only) */}
        {isShape && (
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-muted" htmlFor="shape-subtitle">
              {t("Subtitle")}
            </label>
            <input
              id="shape-subtitle"
              type="text"
              value={subtitleDraft}
              onChange={(e) => setSubtitleDraft(e.target.value)}
              onBlur={() => {
                if (subtitleDraft !== (diagram.subtitle ?? "")) patchDiagram({ subtitle: subtitleDraft });
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  if (subtitleDraft !== (diagram.subtitle ?? "")) patchDiagram({ subtitle: subtitleDraft });
                  e.currentTarget.blur();
                } else if (e.key === "Escape") {
                  setSubtitleDraft(diagram.subtitle ?? "");
                  e.currentTarget.blur();
                }
              }}
              placeholder={t("Optional subtitle")}
              className={`${inputBaseClass} w-full py-1.5 text-[13px]`}
            />
          </div>
        )}

        {/* Shape type switcher (shape only, 4-column visual grid) */}
        {isShape && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">{t("Shape")}</p>
            <div
              role="radiogroup"
              aria-label={t("Shape")}
              className="grid grid-cols-4 gap-1.5"
            >
              {SHAPE_ITEMS.map((item) => {
                const selected = activeShape === item.shapeType;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={t(item.label)}
                    title={t(item.label)}
                    onClick={() => patchDiagram({ shapeType: item.shapeType })}
                    className={`flex h-9 items-center justify-center rounded-[7px] border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                      selected
                        ? "border-ink bg-sunken text-ink shadow-[0_1px_2px_rgb(0_0_0/0.05)]"
                        : "border-line/80 bg-paper text-muted hover:border-ink/30 hover:text-ink"
                    }`}
                  >
                    <ShapeGlyph id={item.id} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Geometry: Size + Presets + Corner Radius */}
        <div className="space-y-3 border-t border-line/70 pt-3.5">
          {/* Size: W / Lock / H + Presets */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">{t("Size")}</p>
            <div className="flex items-center gap-1.5">
              <NumericField
                value={currentW}
                min={spec.minWidth}
                max={MAX_SHAPE_SIZE}
                prefix="W"
                ariaLabel={t("Width")}
                onCommit={(v) => handleSizeCommit("width", v)}
                className="min-w-0 flex-1"
              />
              <button
                type="button"
                aria-pressed={lockAspect}
                aria-label={lockAspect ? t("Unlock aspect ratio") : t("Lock aspect ratio")}
                title={lockAspect ? t("Unlock aspect ratio") : t("Lock aspect ratio")}
                onClick={() => setLockAspect((v) => !v)}
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-[7px] border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                  lockAspect
                    ? "border-focus/45 bg-focus/10 text-focus"
                    : "border-line bg-paper text-muted hover:bg-sunken hover:text-ink"
                }`}
              >
                {lockAspect ? <Lock size={13} strokeWidth={2} /> : <Unlock size={13} strokeWidth={1.8} />}
              </button>
              <NumericField
                value={currentH}
                min={spec.minHeight}
                max={MAX_SHAPE_SIZE}
                prefix="H"
                ariaLabel={t("Height")}
                onCommit={(v) => handleSizeCommit("height", v)}
                className="min-w-0 flex-1"
              />
            </div>

            <div
              role="group"
              aria-label={t("Size presets")}
              className="grid grid-cols-4 gap-0.5 rounded-[8px] border border-line/80 bg-sunken p-0.5"
            >
              {SHAPE_SIZE_PRESETS.map((preset) => {
                const target = computePresetSize(spec, preset.id, currentW, currentH);
                const active = currentW === target.width && currentH === target.height;
                const displayLabel = preset.id === "square" ? t("Square") : preset.shortLabel;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    aria-label={t(preset.label)}
                    title={t(preset.label)}
                    onClick={() => patchDiagram({ width: target.width, height: target.height })}
                    className={`h-6 truncate rounded-[6px] px-1.5 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                      active
                        ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {displayLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Corner radius (for supported shapes/frames/text) */}
          {showCornerRadius && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">{t("Corner radius")}</span>
                <div
                  role="radiogroup"
                  aria-label={t("Corner radius")}
                  className="inline-flex items-center gap-0.5 rounded-[7px] border border-line/80 bg-sunken p-0.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isIndependentCorners}
                    aria-label={t("All corners")}
                    title={t("All corners")}
                    onClick={() =>
                      patchDiagram({
                        borderRadius: resolvedRadii.tl,
                        cornerRadii: undefined,
                      })
                    }
                    className={`grid h-6 w-6 place-items-center rounded-[5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                      !isIndependentCorners
                        ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <CornerGlyph kind="all" />
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isIndependentCorners}
                    aria-label={t("Individual corners")}
                    title={t("Individual corners")}
                    onClick={() =>
                      patchDiagram({
                        cornerRadii: { ...resolvedRadii },
                        borderRadius: undefined,
                      })
                    }
                    className={`grid h-6 w-6 place-items-center rounded-[5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                      isIndependentCorners
                        ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <CornerGlyph kind="split" />
                  </button>
                </div>
              </div>

              {!isIndependentCorners ? (
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={sliderMaxCorner}
                    step={1}
                    value={Math.min(resolvedRadii.tl, sliderMaxCorner)}
                    aria-label={t("Corner radius")}
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      patchDiagram({
                        borderRadius: Number(e.target.value),
                        cornerRadii: undefined,
                      })
                    }
                    className="h-1.5 min-w-0 flex-1 cursor-pointer accent-ink"
                  />
                  <NumericField
                    value={resolvedRadii.tl}
                    min={0}
                    max={maxCorner}
                    suffix="px"
                    ariaLabel={t("Corner radius")}
                    onCommit={(v) => patchDiagram({ borderRadius: v, cornerRadii: undefined })}
                    className="w-[68px] shrink-0"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  <NumericField
                    value={resolvedRadii.tl}
                    min={0}
                    max={maxCorner}
                    prefix={<CornerGlyph kind="tl" />}
                    suffix="px"
                    ariaLabel={t("Top left")}
                    onCommit={(v) => handleCornerChange("tl", v)}
                  />
                  <NumericField
                    value={resolvedRadii.tr}
                    min={0}
                    max={maxCorner}
                    prefix={<CornerGlyph kind="tr" />}
                    suffix="px"
                    ariaLabel={t("Top right")}
                    onCommit={(v) => handleCornerChange("tr", v)}
                  />
                  <NumericField
                    value={resolvedRadii.bl}
                    min={0}
                    max={maxCorner}
                    prefix={<CornerGlyph kind="bl" />}
                    suffix="px"
                    ariaLabel={t("Bottom left")}
                    onCommit={(v) => handleCornerChange("bl", v)}
                  />
                  <NumericField
                    value={resolvedRadii.br}
                    min={0}
                    max={maxCorner}
                    prefix={<CornerGlyph kind="br" />}
                    suffix="px"
                    ariaLabel={t("Bottom right")}
                    onCommit={(v) => handleCornerChange("br", v)}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Appearance: Fill, Stroke, Stroke Width, Stroke Style, Opacity, Shadow */}
        <div className="space-y-3.5 border-t border-line/70 pt-3.5">
          {/* Fill color */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">{t("Fill")}</p>
            <div
              role="radiogroup"
              aria-label={t("Fill")}
              className="flex flex-wrap items-center gap-1.5"
            >
              {DIAGRAM_COLORS.map((token) => {
                const selected = activeFill.toLowerCase() === token.id;
                return (
                  <button
                    key={token.id || "paper"}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={t(token.label)}
                    title={t(token.label)}
                    onClick={() => patchDiagram({ fill: token.id })}
                    style={{ background: token.swatch }}
                    className={`relative grid h-[26px] w-[26px] place-items-center rounded-full border border-line transition ${
                      selected
                        ? "ring-2 ring-ink ring-offset-2 ring-offset-paper"
                        : "hover:opacity-85"
                    }`}
                  >
                    {selected && (
                      <Check
                        size={12}
                        strokeWidth={3}
                        className={token.id === "" ? "text-ink" : "text-white"}
                      />
                    )}
                  </button>
                );
              })}
              <CustomColorSwatch
                active={isCustomFill}
                hexValue={isCustomFill ? normalizeHexColor(activeFill) : null}
                fallbackHex="#3d5afe"
                ariaLabel={t("Custom color")}
                title={t("Pick any color")}
                onChange={(hex) => patchDiagram({ fill: hex })}
              />
            </div>
          </div>

          {/* Stroke color + stroke width + stroke style */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">
                {isText ? t("Text color") : t("Stroke")}
              </p>
              <div
                role="radiogroup"
                aria-label={isText ? t("Text color") : t("Stroke")}
                className="flex flex-wrap items-center gap-1.5"
              >
                {EDGE_COLORS.map((token) => {
                  const selected = activeStroke.toLowerCase() === token.id;
                  return (
                    <button
                      key={token.id || "default"}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={t(token.label)}
                      title={t(token.label)}
                      onClick={() => patchDiagram({ stroke: token.id })}
                      style={{ background: token.swatch }}
                      className={`relative grid h-[26px] w-[26px] place-items-center rounded-full border border-line transition ${
                        selected
                          ? "ring-2 ring-ink ring-offset-2 ring-offset-paper"
                          : "hover:opacity-85"
                      }`}
                    >
                      {selected && (
                        <Check
                          size={12}
                          strokeWidth={3}
                          className="text-paper"
                        />
                      )}
                    </button>
                  );
                })}
                <CustomColorSwatch
                  active={isCustomStroke}
                  hexValue={isCustomStroke ? normalizeHexColor(activeStroke) : null}
                  fallbackHex="#1d1e22"
                  ariaLabel={t("Custom color")}
                  title={t("Pick any color")}
                  onChange={(hex) => patchDiagram({ stroke: hex })}
                />
              </div>
            </div>

            {!isText && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted">{t("Stroke width")}</p>
                <div
                  role="radiogroup"
                  aria-label={t("Stroke width")}
                  className="grid grid-cols-4 gap-0.5 rounded-[8px] border border-line/80 bg-sunken p-0.5"
                >
                  {STROKE_WIDTH_OPTIONS.map((opt) => {
                    const active = Math.abs(activeStrokeWidth - opt.value) < 0.01;
                    const label =
                      opt.value === 0
                        ? t("No border")
                        : opt.value === 1
                          ? t("Hairline")
                          : t(opt.label);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => patchDiagram({ strokeWidth: opt.value })}
                        className={`rounded-[6px] px-1.5 py-1 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                          active
                            ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                            : "text-muted hover:text-ink"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!isText && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted">{t("Stroke style")}</p>
                <Segmented<StrokeStyle>
                  size="sm"
                  label={t("Stroke style")}
                  value={activeStrokeStyle}
                  onChange={(strokeStyle) => patchDiagram({ strokeStyle })}
                  options={[
                    { id: "solid", label: t("Solid") },
                    { id: "dashed", label: t("Dashed") },
                    { id: "dotted", label: t("Dotted") },
                  ]}
                />
              </div>
            )}
          </div>

          {/* Opacity */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">{t("Opacity")}</span>
              <span className="font-sans tabular text-xs font-medium text-ink">{opacityPct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={opacityPct}
              aria-label={t("Opacity")}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) => patchDiagram({ opacity: Number(e.target.value) / 100 })}
              className="h-1.5 w-full cursor-pointer accent-ink"
            />
          </div>

          {/* Shadow */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">{t("Shadow")}</p>
            <div
              role="radiogroup"
              aria-label={t("Shadow")}
              className="grid grid-cols-3 gap-0.5 rounded-[8px] border border-line/80 bg-sunken p-0.5"
            >
              {SHADOW_OPTIONS.map((opt) => {
                const active = activeShadow === opt.value;
                const label = opt.value === "none" ? t("No shadow") : t(opt.label);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => patchDiagram({ shadow: opt.value })}
                    className={`rounded-[6px] px-2 py-1 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                      active
                        ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Typography: alignment + font size */}
        <div className="space-y-2.5 border-t border-line/70 pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{t("Alignment")}</span>
            <div
              role="radiogroup"
              aria-label={t("Alignment")}
              className="inline-flex items-center rounded-[8px] border border-line/80 bg-sunken p-0.5"
            >
              {ALIGN_OPTIONS.map((opt) => {
                const active = activeAlign === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={t(opt.label)}
                    title={t(opt.label)}
                    onClick={() => patchDiagram({ textAlign: opt.id })}
                    className={`grid h-7 w-8 place-items-center rounded-[6px] transition-colors duration-150 ${
                      active
                        ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {opt.id === "left" && <AlignLeft size={14} />}
                    {opt.id === "center" && <AlignCenter size={14} />}
                    {opt.id === "right" && <AlignRight size={14} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{t("Text size")}</span>
            <Segmented<"sm" | "md" | "lg">
              size="sm"
              label={t("Text size")}
              value={activeFontSize}
              onChange={(fontSize) => patchDiagram({ fontSize })}
              options={[
                { id: "sm", label: t("Small") },
                { id: "md", label: t("Medium") },
                { id: "lg", label: t("Large") },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div className="pb-safe flex items-center justify-between gap-2 border-t border-line bg-paper px-3.5 pt-2.5 lg:pb-2.5">
        <Button variant="paper" size="sm" onClick={onDuplicate}>
          <Copy size={14} />
          <span>{t("Duplicate")}</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="text-danger hover:bg-danger/10"
        >
          <Trash2 size={14} />
          <span>{t("Delete")}</span>
        </Button>
      </div>
    </>
  );

  if (!isDesktop) {
    return (
      <div className="fixed inset-0 z-40 flex flex-col justify-end">
        <button
          type="button"
          aria-label={t("Close inspector")}
          onClick={onClose}
          className="absolute inset-0 bg-ink/25 backdrop-blur-[1px]"
        />
        <aside
          role="dialog"
          aria-label={t("Shape inspector")}
          className="relative z-10 flex max-h-[78dvh] flex-col overflow-hidden rounded-t-[14px] border-t border-line bg-paper shadow-ink-lg"
        >
          <div className="flex justify-center pt-2">
            <span aria-hidden="true" className="h-1 w-9 rounded-full bg-line" />
          </div>
          {panelBody}
        </aside>
      </div>
    );
  }

  return (
    <aside
      aria-label={t("Shape inspector")}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="absolute right-3 top-3 z-30 flex max-h-[calc(100%-11.5rem)] w-[296px] flex-col overflow-hidden rounded-[10px] border border-line bg-paper shadow-ink-lg"
    >
      {panelBody}
    </aside>
  );
}
