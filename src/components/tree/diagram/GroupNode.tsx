"use client";

import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { getShapeSpec, resolveDiagramFill, resolveDiagramStroke } from "@/lib/diagram/palette";
import {
  resolveBoxShadow,
  resolveCornerRadii,
  resolveOpacity,
  resolveStrokeWidth,
} from "@/lib/diagram/shape-style";
import { useT } from "@/lib/i18n/useT";
import { useUniverseStore } from "@/store/useUniverseStore";
import type { CanvasFlowNode } from "../nodes";

const GROUP_MIN_W = 220;
const GROUP_MIN_H = 140;

export const GroupNode = memo(function GroupNode({ id, data, selected }: NodeProps<CanvasFlowNode>) {
  const t = useT();
  const { node, dimmed, fresh } = data;
  const meta = node.diagram ?? {};
  const spec = getShapeSpec("group");

  const minWidth = Math.max(GROUP_MIN_W, spec.minWidth);
  const minHeight = Math.max(GROUP_MIN_H, spec.minHeight);

  const [liveSize, setLiveSize] = useState<{ width: number; height: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(node.title);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  const width = Math.max(minWidth, Math.round(liveSize?.width ?? meta.width ?? spec.defaultWidth));
  const height = Math.max(minHeight, Math.round(liveSize?.height ?? meta.height ?? spec.defaultHeight));

  const background = meta.fill
    ? `color-mix(in srgb, ${resolveDiagramFill(meta.fill)} 62%, transparent)`
    : "color-mix(in srgb, var(--sunken) 65%, transparent)";

  const borderColor = meta.stroke
    ? resolveDiagramStroke(meta.stroke)
    : meta.fill
      ? resolveDiagramStroke(meta.fill)
      : "color-mix(in srgb, var(--ink) 20%, var(--line))";

  const strokeWidth = resolveStrokeWidth(meta);
  const borderStyle = strokeWidth > 0 ? (meta.strokeStyle ?? "dashed") : "none";
  const radii = resolveCornerRadii(meta, "group", width, height);
  const borderRadius = `${radii.tl}px ${radii.tr}px ${radii.br}px ${radii.bl}px`;
  const opacity = resolveOpacity(meta);
  const boxShadow = resolveBoxShadow(meta.shadow);
  const accentColor = meta.fill ? resolveDiagramStroke(meta.fill) : undefined;

  useEffect(() => {
    if (!editing) return;
    const el = inputRef.current;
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
          borderColor,
          borderStyle,
          borderWidth: strokeWidth,
          borderRadius,
          opacity,
          boxShadow,
        }}
        className="h-full w-full"
      >
        <div className="pointer-events-none flex items-center gap-2 p-2.5">
          <div
            onDoubleClick={(e) => {
              e.stopPropagation();
              startEditing();
            }}
            title={editing ? undefined : t("Double-click to edit")}
            className="pointer-events-auto inline-flex max-w-[calc(100%-16px)] items-center gap-1.5 rounded-md border border-line bg-paper px-2.5 py-1 text-xs font-semibold text-ink shadow-ink-sm"
          >
            {accentColor ? (
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: accentColor }}
              />
            ) : null}

            {editing ? (
              <input
                ref={inputRef}
                type="text"
                aria-label={t("Edit section name")}
                value={draft}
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
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    commitEdit();
                  }
                }}
                className="nodrag nopan w-36 min-w-0 bg-transparent text-xs font-semibold text-ink outline-none"
              />
            ) : (
              <span className={`truncate ${node.title ? "text-ink" : "text-muted"}`}>
                {node.title || t("Section")}
              </span>
            )}
          </div>

          {meta.subtitle?.trim() && !editing ? (
            <span className="truncate text-[11.5px] font-medium text-muted">
              {meta.subtitle}
            </span>
          ) : null}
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
