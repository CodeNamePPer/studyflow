"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Copy,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Segmented, inputBaseClass } from "@/components/ui/Pickers";
import {
  DIAGRAM_COLORS,
  EDGE_COLORS,
  SHAPE_CATALOG,
} from "@/lib/diagram/palette";
import { useIsDesktop } from "@/lib/hooks";
import { useT } from "@/lib/i18n/useT";
import type {
  DiagramNodeMeta,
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
  const activeFill = (diagram.fill ?? "").trim();
  const activeStroke = (diagram.stroke ?? "").trim();
  const activeStrokeStyle: StrokeStyle = diagram.strokeStyle ?? "solid";
  const activeAlign = diagram.textAlign ?? (node.kind === "group" ? "left" : "center");
  const activeFontSize = diagram.fontSize ?? "md";

  const patchDiagram = (patch: Partial<DiagramNodeMeta>) => {
    onUpdate({
      diagram: {
        ...diagram,
        ...patch,
      },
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
                    className={`flex h-9 items-center justify-center rounded-[7px] border transition-colors duration-150 ${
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

        {/* Fill color */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted">{t("Fill")}</p>
          <div
            role="radiogroup"
            aria-label={t("Fill")}
            className="flex flex-wrap items-center gap-2"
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
                  className={`relative grid h-7 w-7 place-items-center rounded-full border border-line transition ${
                    selected
                      ? "ring-2 ring-ink ring-offset-2 ring-offset-paper"
                      : "hover:opacity-85"
                  }`}
                >
                  {selected && (
                    <Check
                      size={13}
                      strokeWidth={3}
                      className={token.id === "" ? "text-ink" : "text-white"}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Stroke color + stroke style */}
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">
              {isText ? t("Text color") : t("Stroke")}
            </p>
            <div
              role="radiogroup"
              aria-label={isText ? t("Text color") : t("Stroke")}
              className="flex flex-wrap items-center gap-2"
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
                    className={`relative grid h-7 w-7 place-items-center rounded-full border border-line transition ${
                      selected
                        ? "ring-2 ring-ink ring-offset-2 ring-offset-paper"
                        : "hover:opacity-85"
                    }`}
                  >
                    {selected && (
                      <Check
                        size={13}
                        strokeWidth={3}
                        className="text-paper"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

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

        {/* Typography: alignment + font size */}
        <div className="space-y-2.5">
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
                        ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.06]"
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
      <div className="flex items-center justify-between gap-2 border-t border-line bg-paper px-3.5 py-2.5">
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
