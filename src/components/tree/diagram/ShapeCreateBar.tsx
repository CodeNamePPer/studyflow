"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Lock, Plus, SlidersHorizontal, Unlock, X } from "lucide-react";
import {
  DIAGRAM_COLORS,
  EDGE_COLORS,
  type ShapeCatalogItem,
} from "@/lib/diagram/palette";
import {
  DEFAULT_STROKE_WIDTH,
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
  type ShapeCreateDraft,
} from "@/lib/diagram/shape-style";
import { useT } from "@/lib/i18n/useT";
import type { CornerRadii, DiagramNodeMeta, DiagramShadow } from "@/lib/types";
import { ShapeGlyph } from "./ShapeDock";
import { CornerGlyph, CustomColorSwatch, NumericField } from "./ShapeInspector";

export interface ShapeCreateBarProps {
  item: ShapeCatalogItem;
  draft: ShapeCreateDraft;
  onChange: (next: ShapeCreateDraft) => void;
  onPlaceCenter: () => void;
  onCancel: () => void;
}

export function ShapeCreateBar({
  item,
  draft,
  onChange,
  onPlaceCenter,
  onCancel,
}: ShapeCreateBarProps) {
  const t = useT();
  const [styleOpen, setStyleOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!styleOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setStyleOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setStyleOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [styleOpen]);

  const isText = item.kind === "text";
  const showCornerRadius = supportsCornerRadius(item.kind, item.shapeType);
  const currentW = Math.round(draft.width);
  const currentH = Math.round(draft.height);

  const metaLike: DiagramNodeMeta = {
    shapeType: item.shapeType,
    borderRadius: draft.borderRadius,
    cornerRadii: draft.cornerRadii,
    strokeWidth: draft.strokeWidth,
    opacity: draft.opacity,
    shadow: draft.shadow,
    fill: draft.fill,
    stroke: draft.stroke,
  };

  const resolvedRadii = resolveCornerRadii(metaLike, item.kind, currentW, currentH);
  const isIndependentCorners = Boolean(draft.cornerRadii);
  const maxCorner = Math.max(0, Math.floor(Math.min(currentW, currentH) / 2));
  const sliderMaxCorner = Math.min(64, maxCorner);

  const activeFill = (draft.fill ?? "").trim();
  const activeStroke = (draft.stroke ?? "").trim();
  const isCustomFill = Boolean(activeFill) && !isPresetFillColor(activeFill);
  const isCustomStroke = Boolean(activeStroke) && !isPresetStrokeColor(activeStroke);

  const activeStrokeWidth = resolveStrokeWidth(metaLike);
  const activeOpacity = resolveOpacity(metaLike);
  const opacityPct = Math.round(activeOpacity * 100);
  const activeShadow: DiagramShadow = draft.shadow ?? "none";

  const hasCustomStyle =
    Boolean(draft.cornerRadii) ||
    activeFill !== (item.defaultFill ?? "") ||
    activeStroke !== "" ||
    Math.abs(activeStrokeWidth - DEFAULT_STROKE_WIDTH) > 0.01 ||
    opacityPct !== 100 ||
    activeShadow !== "none";

  const patchDraft = (patch: Partial<ShapeCreateDraft>) => {
    onChange({ ...draft, ...patch });
  };

  const handleSizeCommit = (axis: "width" | "height", nextVal: number) => {
    if (draft.lockAspect) {
      const next = computeAspectLockedSize(
        axis,
        nextVal,
        currentW,
        currentH,
        item.minWidth,
        item.minHeight,
        MAX_SHAPE_SIZE,
        MAX_SHAPE_SIZE,
      );
      patchDraft({ width: next.width, height: next.height });
    } else {
      patchDraft(axis === "width" ? { width: nextVal } : { height: nextVal });
    }
  };

  const handleCornerChange = (corner: keyof CornerRadii, nextVal: number) => {
    patchDraft({
      cornerRadii: {
        ...resolvedRadii,
        [corner]: nextVal,
      },
      borderRadius: undefined,
    });
  };

  const stopCanvasPointer = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-30 flex justify-center px-2 sm:px-3 lg:bottom-3">
    <div
      ref={rootRef}
      role="region"
      aria-label={t("Shape options")}
      onPointerDown={stopCanvasPointer}
      onPointerMove={stopCanvasPointer}
      onPointerUp={stopCanvasPointer}
      onMouseDown={stopCanvasPointer}
      onClick={stopCanvasPointer}
      onDoubleClick={stopCanvasPointer}
      className="anim-pop motion-reduce:animate-none pointer-events-auto relative flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-[12px] border border-line bg-paper px-1.5 py-1.5 shadow-ink-lg sm:flex-nowrap sm:gap-1.5 sm:px-2"
    >
      {/* Active shape badge */}
      <div className="flex shrink-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] border border-line/70 bg-sunken/80 text-focus"
        >
          <ShapeGlyph id={item.id} />
        </span>
        <span className="hidden max-w-[96px] truncate text-xs font-semibold text-ink md:inline">
          {t(item.label)}
        </span>
      </div>

      <div className="h-5 w-px shrink-0 bg-line" role="separator" />

      {/* W × H + Lock aspect */}
      <div className="flex shrink-0 items-center gap-1">
        <NumericField
          value={currentW}
          min={item.minWidth}
          max={MAX_SHAPE_SIZE}
          prefix="W"
          ariaLabel={t("Width")}
          onCommit={(v) => handleSizeCommit("width", v)}
          className="w-[52px] px-1.5 sm:w-[66px] sm:px-2"
        />
        <button
          type="button"
          aria-pressed={draft.lockAspect}
          aria-label={draft.lockAspect ? t("Unlock aspect ratio") : t("Lock aspect ratio")}
          title={draft.lockAspect ? t("Unlock aspect ratio") : t("Lock aspect ratio")}
          onClick={() => patchDraft({ lockAspect: !draft.lockAspect })}
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-[7px] border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
            draft.lockAspect
              ? "border-focus/45 bg-focus/10 text-focus"
              : "border-line bg-paper text-muted hover:bg-sunken hover:text-ink"
          }`}
        >
          {draft.lockAspect ? <Lock size={12.5} strokeWidth={2} /> : <Unlock size={12.5} strokeWidth={1.8} />}
        </button>
        <NumericField
          value={currentH}
          min={item.minHeight}
          max={MAX_SHAPE_SIZE}
          prefix="H"
          ariaLabel={t("Height")}
          onCommit={(v) => handleSizeCommit("height", v)}
          className="w-[52px] px-1.5 sm:w-[66px] sm:px-2"
        />
      </div>

      {/* Quick corner radius input (sm+) */}
      {showCornerRadius && (
        <>
          <div className="hidden h-5 w-px shrink-0 bg-line sm:block" role="separator" />
          <NumericField
            value={resolvedRadii.tl}
            min={0}
            max={maxCorner}
            prefix={<CornerGlyph kind={isIndependentCorners ? "split" : "all"} />}
            ariaLabel={t("Corner radius")}
            onCommit={(v) => patchDraft({ borderRadius: v, cornerRadii: undefined })}
            className="hidden w-[62px] shrink-0 sm:flex"
          />
        </>
      )}

      {/* Upward Style popover trigger */}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={styleOpen}
        aria-label={t("Style")}
        title={t("More style options")}
        onClick={() => setStyleOpen((v) => !v)}
        className={`relative inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1.5 rounded-[7px] text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus sm:w-auto sm:px-2 ${
          styleOpen
            ? "bg-sunken text-ink ring-1 ring-inset ring-ink/15"
            : "text-muted hover:bg-sunken/75 hover:text-ink"
        }`}
      >
        <SlidersHorizontal size={14} strokeWidth={1.9} />
        <span className="hidden sm:inline">{t("Style")}</span>
        {hasCustomStyle && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 h-1.5 w-1.5 shrink-0 rounded-full bg-focus sm:static"
          />
        )}
      </button>

      {styleOpen && (
        <div
          role="dialog"
          aria-label={t("More style options")}
          className="sidebar-scroll anim-pop motion-reduce:animate-none absolute bottom-full left-1/2 z-40 mb-2 max-h-[min(60dvh,460px)] w-[308px] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 space-y-3.5 overflow-y-auto rounded-[12px] border border-line bg-paper p-3.5 shadow-ink-lg"
        >
            {/* Size presets */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">{t("Size presets")}</p>
              <div
                role="group"
                aria-label={t("Size presets")}
                className="grid grid-cols-4 gap-0.5 rounded-[8px] border border-line/80 bg-sunken p-0.5"
              >
                {SHAPE_SIZE_PRESETS.map((preset) => {
                  const target = computePresetSize(item, preset.id, currentW, currentH);
                  const active = currentW === target.width && currentH === target.height;
                  const displayLabel = preset.id === "square" ? t("Square") : preset.shortLabel;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={t(preset.label)}
                      title={t(preset.label)}
                      onClick={() => patchDraft({ width: target.width, height: target.height })}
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

            {/* Corner radius (uniform or 4-corner) */}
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
                        patchDraft({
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
                        patchDraft({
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
                        patchDraft({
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
                      onCommit={(v) => patchDraft({ borderRadius: v, cornerRadii: undefined })}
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
                      onClick={() => patchDraft({ fill: token.id })}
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
                  onChange={(hex) => patchDraft({ fill: hex })}
                />
              </div>
            </div>

            {/* Stroke color */}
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
                      onClick={() => patchDraft({ stroke: token.id })}
                      style={{ background: token.swatch }}
                      className={`relative grid h-[26px] w-[26px] place-items-center rounded-full border border-line transition ${
                        selected
                          ? "ring-2 ring-ink ring-offset-2 ring-offset-paper"
                          : "hover:opacity-85"
                      }`}
                    >
                      {selected && (
                        <Check size={12} strokeWidth={3} className="text-paper" />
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
                  onChange={(hex) => patchDraft({ stroke: hex })}
                />
              </div>
            </div>

            {/* Stroke width */}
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
                        onClick={() => patchDraft({ strokeWidth: opt.value })}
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
                onChange={(e) => patchDraft({ opacity: Number(e.target.value) / 100 })}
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
                      onClick={() => patchDraft({ shadow: opt.value })}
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
      )}

      <div className="h-5 w-px shrink-0 bg-line" role="separator" />

      {/* Primary Place button */}
      <button
        type="button"
        onClick={onPlaceCenter}
        aria-label={t("Place at center")}
        title={t("Place at center")}
        className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-[7px] bg-ink px-2.5 text-xs font-medium text-paper transition-colors duration-150 hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Plus size={13.5} strokeWidth={2.3} />
        <span>{t("Place")}</span>
      </button>

      {/* Cancel button */}
      <button
        type="button"
        onClick={onCancel}
        aria-label={t("Cancel")}
        title={t("Cancel")}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-muted transition-colors duration-150 hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
      >
        <X size={14} strokeWidth={2} />
      </button>
    </div>
    </div>
  );
}
