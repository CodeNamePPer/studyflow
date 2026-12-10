"use client";

import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { getShapeSpec, resolveDiagramFill, resolveDiagramStroke } from "@/lib/diagram/palette";
import {
  buildRoundedRectPath,
  resolveCornerRadii,
  resolveHexContrastColors,
  resolveOpacity,
  resolveStrokeWidth,
  resolveSvgShadowFilter,
} from "@/lib/diagram/shape-style";
import { useT } from "@/lib/i18n/useT";
import type { CornerRadii, DiagramShapeType, StrokeStyle } from "@/lib/types";
import { useUniverseStore } from "@/store/useUniverseStore";
import type { CanvasFlowNode } from "../nodes";

function strokeDasharrayFor(style?: StrokeStyle): string | undefined {
  if (style === "dashed") return "6 4";
  if (style === "dotted") return "2 4";
  return undefined;
}

function shapeContentPadding(shapeType: DiagramShapeType): string {
  switch (shapeType) {
    case "diamond":
      return "px-[22%] py-[18%]";
    case "parallelogram":
      return "px-[18%] py-2";
    case "cylinder":
      return "px-3.5 pt-[24%] pb-3";
    case "cloud":
      return "px-[16%] pt-[22%] pb-[12%]";
    case "hexagon":
      return "px-[18%] py-2";
    case "document":
      return "px-3.5 pt-2.5 pb-[18%]";
    case "circle":
      return "px-[15%] py-[15%]";
    case "stadium":
      return "px-5 py-2";
    case "sticky":
      return "px-3.5 pt-3.5 pb-3 pr-5";
    default:
      return "px-3.5 py-2.5";
  }
}

function fontSizeClass(size?: "sm" | "md" | "lg"): string {
  if (size === "sm") return "text-[12.5px] leading-snug";
  if (size === "lg") return "text-[16px] leading-snug";
  return "text-[14px] leading-snug";
}

function alignClasses(align: "left" | "center" | "right"): { box: string; text: string } {
  if (align === "left") return { box: "items-start", text: "text-left" };
  if (align === "right") return { box: "items-end", text: "text-right" };
  return { box: "items-center", text: "text-center" };
}

function ShapeSvg({
  shapeType,
  width,
  height,
  fill,
  stroke,
  strokeStyle,
  strokeWidth,
  radii,
  shadowFilter,
}: {
  shapeType: DiagramShapeType;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  strokeStyle?: StrokeStyle;
  strokeWidth: number;
  radii: CornerRadii;
  shadowFilter?: string;
}) {
  const w = Math.max(24, width);
  const h = Math.max(24, height);
  const hasStroke = strokeWidth > 0;
  const p = hasStroke ? Math.max(1, strokeWidth / 2) : 0;
  const effectiveStroke = hasStroke ? stroke : "none";
  const effectiveStrokeWidth = hasStroke ? strokeWidth : 0;
  const dash = hasStroke ? strokeDasharrayFor(strokeStyle) : undefined;
  const linecap = strokeStyle === "dotted" ? "round" : "butt";

  const common = {
    fill,
    stroke: effectiveStroke,
    strokeWidth: effectiveStrokeWidth,
    strokeDasharray: dash,
    strokeLinecap: linecap as "round" | "butt",
    strokeLinejoin: "round" as const,
  };

  const svgStyle = shadowFilter ? { filter: shadowFilter } : undefined;

  if (shapeType === "cloud") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 200 120"
        preserveAspectRatio="none"
        style={svgStyle}
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <path
          d="M 44 114 L 158 114 C 182 114 196 98 194 80 C 193 64 179 52 162 52 C 162 28 142 10 118 10 C 96 10 80 22 74 38 C 66 31 55 29 45 34 C 31 40 24 54 27 67 C 13 71 6 82 8 95 C 10 107 23 114 44 114 Z"
          vectorEffect="non-scaling-stroke"
          {...common}
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${w} ${h}`}
      style={svgStyle}
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    >
      {(shapeType === "rect" || shapeType === "rounded") && (
        <path d={buildRoundedRectPath(p, p, w - p * 2, h - p * 2, radii)} {...common} />
      )}

      {shapeType === "stadium" && (() => {
        const r = Math.min(w - p * 2, h - p * 2) / 2;
        return <rect x={p} y={p} width={w - p * 2} height={h - p * 2} rx={r} ry={r} {...common} />;
      })()}

      {shapeType === "diamond" && (
        <polygon
          points={`${w / 2},${p} ${w - p},${h / 2} ${w / 2},${h - p} ${p},${h / 2}`}
          {...common}
        />
      )}

      {shapeType === "parallelogram" && (() => {
        const skew = Math.min(28, Math.max(12, Math.round(w * 0.14)));
        return (
          <polygon
            points={`${p + skew},${p} ${w - p},${p} ${w - p - skew},${h - p} ${p},${h - p}`}
            {...common}
          />
        );
      })()}

      {shapeType === "cylinder" && (() => {
        const rx = (w - p * 2) / 2;
        const ry = Math.max(8, Math.min(18, Math.round(h * 0.15)));
        const topCy = p + ry;
        const botCy = h - p - ry;
        const bodyPath = `M ${p} ${topCy} A ${rx} ${ry} 0 0 1 ${w - p} ${topCy} L ${w - p} ${botCy} A ${rx} ${ry} 0 0 1 ${p} ${botCy} Z`;
        const rimPath = `M ${p} ${topCy} A ${rx} ${ry} 0 0 0 ${w - p} ${topCy}`;
        return (
          <>
            <path d={bodyPath} {...common} />
            <ellipse
              cx={w / 2}
              cy={topCy}
              rx={rx}
              ry={ry}
              fill="color-mix(in srgb, var(--ink) 4.5%, transparent)"
              stroke="none"
            />
            {hasStroke && (
              <path
                d={rimPath}
                fill="none"
                stroke={effectiveStroke}
                strokeWidth={effectiveStrokeWidth}
                strokeDasharray={dash}
                strokeLinecap={linecap}
              />
            )}
          </>
        );
      })()}

      {shapeType === "circle" && (
        <ellipse cx={w / 2} cy={h / 2} rx={(w - p * 2) / 2} ry={(h - p * 2) / 2} {...common} />
      )}

      {shapeType === "hexagon" && (() => {
        const inset = Math.min(26, Math.max(12, Math.round(w * 0.16)));
        return (
          <polygon
            points={`${p + inset},${p} ${w - p - inset},${p} ${w - p},${h / 2} ${w - p - inset},${h - p} ${p + inset},${h - p} ${p},${h / 2}`}
            {...common}
          />
        );
      })()}

      {shapeType === "document" && (() => {
        const innerW = Math.max(4, w - p * 2);
        const wave = Math.min(14, Math.max(8, Math.round(h * 0.15)));
        const maxTopH = Math.max(0, h - p * 2 - wave - 2);
        let rTL = Math.min(radii.tl, maxTopH);
        let rTR = Math.min(radii.tr, maxTopH);
        if (rTL + rTR > innerW && rTL + rTR > 0) {
          const k = innerW / (rTL + rTR);
          rTL *= k;
          rTR *= k;
        }
        const d = [
          `M ${p + rTL} ${p}`,
          `L ${w - p - rTR} ${p}`,
          rTR > 0 ? `A ${rTR} ${rTR} 0 0 1 ${w - p} ${p + rTR}` : `L ${w - p} ${p}`,
          `L ${w - p} ${h - p - wave}`,
          `C ${w * 0.72} ${h - p - wave * 1.65}, ${w * 0.34} ${h - p + wave * 0.75}, ${p} ${h - p - wave * 0.45}`,
          `L ${p} ${p + rTL}`,
          rTL > 0 ? `A ${rTL} ${rTL} 0 0 1 ${p + rTL} ${p}` : `L ${p} ${p}`,
          "Z",
        ].join(" ");
        return <path d={d} {...common} />;
      })()}

      {shapeType === "sticky" && (() => {
        const fold = Math.min(20, Math.max(12, Math.round(Math.min(w, h) * 0.2)));
        const innerW = Math.max(4, w - p * 2);
        const innerH = Math.max(4, h - p * 2);
        let rTL = Math.min(radii.tl, Math.max(0, innerW - fold - 1), innerH);
        let rBR = Math.min(radii.br, innerW, Math.max(0, innerH - fold - 1));
        let rBL = Math.min(radii.bl, innerW, innerH);
        if (rTL + rBL > innerH && rTL + rBL > 0) {
          const k = innerH / (rTL + rBL);
          rTL *= k;
          rBL *= k;
        }
        if (rBL + rBR > innerW && rBL + rBR > 0) {
          const k = innerW / (rBL + rBR);
          rBL *= k;
          rBR *= k;
        }
        const bodyD = [
          `M ${p + rTL} ${p}`,
          `L ${w - p - fold} ${p}`,
          `L ${w - p} ${p + fold}`,
          `L ${w - p} ${h - p - rBR}`,
          rBR > 0 ? `A ${rBR} ${rBR} 0 0 1 ${w - p - rBR} ${h - p}` : `L ${w - p} ${h - p}`,
          `L ${p + rBL} ${h - p}`,
          rBL > 0 ? `A ${rBL} ${rBL} 0 0 1 ${p} ${h - p - rBL}` : `L ${p} ${h - p}`,
          `L ${p} ${p + rTL}`,
          rTL > 0 ? `A ${rTL} ${rTL} 0 0 1 ${p + rTL} ${p}` : `L ${p} ${p}`,
          "Z",
        ].join(" ");
        const creaseD = `M ${w - p - fold} ${p} L ${w - p - fold} ${p + fold - 2} Q ${w - p - fold} ${p + fold} ${w - p - fold + 2} ${p + fold} L ${w - p} ${p + fold} Z`;
        return (
          <>
            <path d={bodyD} {...common} />
            <path
              d={creaseD}
              fill="color-mix(in srgb, var(--ink) 7%, transparent)"
              stroke={effectiveStroke}
              strokeWidth={effectiveStrokeWidth}
              strokeDasharray={dash}
              strokeLinecap={linecap}
              strokeLinejoin="round"
            />
          </>
        );
      })()}
    </svg>
  );
}

export const ShapeNode = memo(function ShapeNode({ id, data, selected }: NodeProps<CanvasFlowNode>) {
  const t = useT();
  const { node, dimmed, fresh } = data;
  const meta = node.diagram ?? {};
  const shapeType: DiagramShapeType = meta.shapeType ?? "rect";
  const spec = getShapeSpec(shapeType);

  const [liveSize, setLiveSize] = useState<{ width: number; height: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(node.title);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cancelledRef = useRef(false);

  const width = Math.max(spec.minWidth, Math.round(liveSize?.width ?? meta.width ?? spec.defaultWidth));
  const height = Math.max(spec.minHeight, Math.round(liveSize?.height ?? meta.height ?? spec.defaultHeight));

  const fillToken = meta.fill || spec.defaultFill || "";
  const fill = resolveDiagramFill(fillToken);
  const contrastColors = resolveHexContrastColors(fillToken);
  const stroke =
    meta.stroke
      ? resolveDiagramStroke(meta.stroke)
      : fillToken
        ? resolveDiagramStroke(fillToken)
        : "color-mix(in srgb, var(--ink) 22%, var(--line))";

  const strokeWidth = resolveStrokeWidth(meta);
  const opacity = resolveOpacity(meta);
  const shadowFilter = resolveSvgShadowFilter(meta.shadow);
  const inset = strokeWidth > 0 ? Math.max(1, strokeWidth / 2) : 0;
  const radii = resolveCornerRadii(
    meta,
    "shape",
    Math.max(4, Math.max(24, width) - inset * 2),
    Math.max(4, Math.max(24, height) - inset * 2),
  );

  const align = meta.textAlign ?? (shapeType === "sticky" ? "left" : "center");
  const { box: alignBox, text: alignText } = alignClasses(align);
  const sizeCls = fontSizeClass(meta.fontSize);

  useEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [editing]);

  const startEditing = useCallback(() => {
    cancelledRef.current = false;
    setDraft(node.title);
    setEditing(true);
  }, [node.title]);

  const commitEdit = useCallback(() => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    const trimmed = draft.trim();
    setEditing(false);
    if (trimmed !== node.title) {
      void useUniverseStore.getState().updateNode(id, { title: trimmed });
    }
  }, [draft, id, node.title]);

  const cancelEdit = useCallback(() => {
    cancelledRef.current = true;
    setDraft(node.title);
    setEditing(false);
  }, [node.title]);

  const handleResizeEnd = useCallback(
    (_event: unknown, params: { x: number; y: number; width: number; height: number }) => {
      const nextW = Math.round(params.width);
      const nextH = Math.round(params.height);
      const nextX = Math.round(params.x);
      const nextY = Math.round(params.y);
      const current = useUniverseStore.getState().nodes[id];
      if (current) {
        void useUniverseStore.getState().updateNode(id, {
          position: { x: nextX, y: nextY },
          diagram: {
            ...(current.diagram ?? {}),
            shapeType: current.diagram?.shapeType ?? shapeType,
            width: nextW,
            height: nextH,
          },
        });
      }
      setLiveSize(null);
    },
    [id, shapeType],
  );

  return (
    <div
      style={{ width, height }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        startEditing();
      }}
      title={editing ? undefined : t("Double-click to edit")}
      className={`group relative select-none text-ink transition-opacity duration-300 ${
        dimmed ? "opacity-25" : ""
      } ${fresh ? "anim-pop" : ""}`}
    >
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={spec.minWidth}
        minHeight={spec.minHeight}
        onResize={(_e, params) => setLiveSize({ width: params.width, height: params.height })}
        onResizeEnd={handleResizeEnd}
      />

      <Handle type="target" position={Position.Top} id="top" className="diagram-handle" />
      <Handle type="source" position={Position.Bottom} id="bottom" className="diagram-handle" />
      <Handle type="source" position={Position.Right} id="right" className="diagram-handle" />
      <Handle type="source" position={Position.Left} id="left" className="diagram-handle" />

      <div className="relative h-full w-full" style={{ opacity }}>
        <ShapeSvg
          shapeType={shapeType}
          width={width}
          height={height}
          fill={fill}
          stroke={stroke}
          strokeStyle={meta.strokeStyle}
          strokeWidth={strokeWidth}
          radii={radii}
          shadowFilter={shadowFilter}
        />

        <div
          className={`relative z-[1] flex h-full w-full flex-col justify-center overflow-hidden ${alignBox} ${shapeContentPadding(shapeType)}`}
        >
          {editing ? (
            <textarea
              ref={textareaRef}
              aria-label={t("Edit label")}
              value={draft}
              rows={2}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitEdit}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  cancelEdit();
                } else if (e.key === "Enter" && (!e.shiftKey || e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  commitEdit();
                }
              }}
              className={`nodrag nopan w-full resize-none rounded border border-focus/60 bg-paper/90 px-1.5 py-0.5 font-medium text-ink outline-none ${sizeCls} ${alignText}`}
            />
          ) : (
            <>
              <div
                style={
                  contrastColors
                    ? { color: node.title ? contrastColors.text : contrastColors.muted }
                    : undefined
                }
                className={`w-full whitespace-pre-wrap break-words font-medium ${sizeCls} ${alignText} ${
                  contrastColors ? "" : node.title ? "text-ink" : "text-muted"
                }`}
              >
                {node.title || t("Untitled")}
              </div>
              {meta.subtitle?.trim() ? (
                <div
                  style={contrastColors ? { color: contrastColors.muted } : undefined}
                  className={`mt-0.5 line-clamp-2 w-full text-[11.5px] leading-snug ${alignText} ${
                    contrastColors ? "" : "text-muted"
                  }`}
                >
                  {meta.subtitle}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {liveSize && (
        <span
          aria-live="off"
          data-resize-badge="true"
          className="tabular pointer-events-none absolute -bottom-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-ink shadow-ink-sm"
        >
          {width} × {height}
        </span>
      )}
    </div>
  );
});
