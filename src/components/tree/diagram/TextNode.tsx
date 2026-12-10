"use client";

import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { getShapeSpec, resolveDiagramFill, resolveDiagramStroke } from "@/lib/diagram/palette";
import {
  resolveBoxShadow,
  resolveCornerRadii,
  resolveHexContrastColors,
  resolveOpacity,
  resolveStrokeWidth,
} from "@/lib/diagram/shape-style";
import { useT } from "@/lib/i18n/useT";
import { useUniverseStore } from "@/store/useUniverseStore";
import type { CanvasFlowNode } from "../nodes";

const TEXT_MIN_W = 80;
const TEXT_MIN_H = 32;

function textFontClass(size?: "sm" | "md" | "lg"): string {
  if (size === "sm") return "text-[12.5px] leading-snug font-normal";
  if (size === "lg") return "text-[18px] leading-snug font-semibold tracking-tight";
  return "text-[14.5px] leading-snug font-medium";
}

function alignClasses(align: "left" | "center" | "right"): { box: string; text: string } {
  if (align === "center") return { box: "items-center", text: "text-center" };
  if (align === "right") return { box: "items-end", text: "text-right" };
  return { box: "items-start", text: "text-left" };
}

export const TextNode = memo(function TextNode({ id, data, selected }: NodeProps<CanvasFlowNode>) {
  const t = useT();
  const { node, dimmed, fresh } = data;
  const meta = node.diagram ?? {};
  const spec = getShapeSpec("text");

  const minWidth = Math.max(TEXT_MIN_W, spec.minWidth);
  const minHeight = Math.max(TEXT_MIN_H, spec.minHeight);

  const [liveSize, setLiveSize] = useState<{ width: number; height: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(node.title);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cancelledRef = useRef(false);

  const width = Math.max(minWidth, Math.round(liveSize?.width ?? meta.width ?? spec.defaultWidth));
  const height = Math.max(minHeight, Math.round(liveSize?.height ?? meta.height ?? spec.defaultHeight));

  const hasFill = Boolean(meta.fill?.trim());
  const background = hasFill ? resolveDiagramFill(meta.fill) : "transparent";
  const contrastColors = hasFill ? resolveHexContrastColors(meta.fill) : null;
  const textColor = meta.stroke
    ? resolveDiagramStroke(meta.stroke)
    : contrastColors
      ? contrastColors.text
      : "var(--ink)";
  const filledBorderColor = hasFill
    ? meta.stroke
      ? resolveDiagramStroke(meta.stroke)
      : resolveDiagramStroke(meta.fill)
    : undefined;

  const strokeWidth = resolveStrokeWidth(meta);
  const hasExplicitStroke = hasFill && strokeWidth > 0;
  const radii = resolveCornerRadii(meta, "text", width, height);
  const borderRadius = `${radii.tl}px ${radii.tr}px ${radii.br}px ${radii.bl}px`;
  const opacity = resolveOpacity(meta);
  const boxShadow = resolveBoxShadow(meta.shadow);

  const align = meta.textAlign ?? "left";
  const { box: alignBox, text: alignText } = alignClasses(align);
  const fontCls = textFontClass(meta.fontSize);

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
            width: nextW,
            height: nextH,
          },
        });
      }
      setLiveSize(null);
    },
    [id],
  );

  return (
    <div
      style={{ width, height }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        startEditing();
      }}
      title={editing ? undefined : t("Double-click to edit")}
      className={`group relative transition-opacity duration-300 ${
        dimmed ? "opacity-25" : ""
      } ${fresh ? "anim-pop" : ""}`}
    >
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={minWidth}
        minHeight={minHeight}
        onResize={(_e, params) => setLiveSize({ width: params.width, height: params.height })}
        onResizeEnd={handleResizeEnd}
      />

      <Handle type="target" position={Position.Top} id="top" className="diagram-handle" />
      <Handle type="source" position={Position.Bottom} id="bottom" className="diagram-handle" />
      <Handle type="source" position={Position.Right} id="right" className="diagram-handle" />
      <Handle type="source" position={Position.Left} id="left" className="diagram-handle" />

      <div
        style={{
          background,
          borderRadius,
          opacity,
          boxShadow,
          ...(hasFill
            ? {
                borderWidth: strokeWidth,
                borderColor: hasExplicitStroke ? filledBorderColor : undefined,
                borderStyle: hasExplicitStroke ? (meta.strokeStyle ?? "solid") : "none",
              }
            : {}),
        }}
        className={`flex h-full w-full flex-col justify-center px-2 py-1 ${alignBox} ${
          hasFill
            ? boxShadow
              ? ""
              : "shadow-ink-sm"
            : `border border-dashed ${selected ? "border-transparent" : "border-transparent hover:border-line"}`
        }`}
      >
        {editing ? (
          <textarea
            ref={textareaRef}
            aria-label={t("Edit label")}
            placeholder={t("Type text...")}
            value={draft}
            rows={1}
            style={{ color: meta.stroke ? resolveDiagramStroke(meta.stroke) : "var(--ink)" }}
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
            className={`nodrag nopan h-full w-full resize-none rounded bg-paper/90 px-1 py-0.5 outline-none ring-1 ring-focus/60 ${fontCls} ${alignText}`}
          />
        ) : (
          <>
            <div
              style={
                node.title
                  ? { color: textColor }
                  : contrastColors
                    ? { color: contrastColors.muted }
                    : undefined
              }
              className={`w-full whitespace-pre-wrap break-words ${fontCls} ${alignText} ${
                node.title || contrastColors ? "" : "text-muted"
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
