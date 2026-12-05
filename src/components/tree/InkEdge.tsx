"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { FLOW_SPEED_SEC, resolveEdgeColor } from "@/lib/diagram/palette";
import { useT } from "@/lib/i18n/useT";
import type { EdgeMarkerType, EdgePathType, TaskEdge } from "@/lib/types";
import { useCanvasActions } from "./canvas-context";

export type EdgeState = "blocked" | "open" | "doing" | "done" | "group" | "diagram";

export interface InkEdgeData extends Record<string, unknown> {
  edge: TaskEdge;
  state: EdgeState;
  dimmed: boolean;
  flowPaused?: boolean;
  isEditing?: boolean;
}

export type InkFlowEdge = Edge<InkEdgeData, "ink">;

function sanitizeSvgId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function computeEdgePath(
  pathType: EdgePathType,
  props: Pick<
    EdgeProps<InkFlowEdge>,
    "sourceX" | "sourceY" | "sourcePosition" | "targetX" | "targetY" | "targetPosition"
  >,
): [string, number, number] {
  const { sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition } = props;
  switch (pathType) {
    case "straight": {
      const [path, labelX, labelY] = getStraightPath({ sourceX, sourceY, targetX, targetY });
      return [path, labelX, labelY];
    }
    case "smoothstep": {
      const [path, labelX, labelY] = getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        borderRadius: 12,
      });
      return [path, labelX, labelY];
    }
    case "step": {
      const [path, labelX, labelY] = getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        borderRadius: 0,
      });
      return [path, labelX, labelY];
    }
    case "bezier":
    default: {
      const [path, labelX, labelY] = getBezierPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
      });
      return [path, labelX, labelY];
    }
  }
}

function EdgeMarkerDef({
  id,
  type,
  color,
  orient,
}: {
  id: string;
  type: Exclude<EdgeMarkerType, "none">;
  color: string;
  orient: "auto" | "auto-start-reverse";
}) {
  return (
    <marker
      id={id}
      viewBox="0 0 12 12"
      refX={9.5}
      refY={6}
      markerWidth={11}
      markerHeight={11}
      markerUnits="userSpaceOnUse"
      orient={orient}
    >
      {type === "arrowclosed" ? (
        <path d="M 1.5 2.4 L 10.2 6 L 1.5 9.6 L 3.3 6 Z" fill={color} />
      ) : (
        <path
          d="M 2.2 2.4 L 9.8 6 L 2.2 9.6"
          fill="none"
          stroke={color}
          strokeWidth={1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </marker>
  );
}

function EdgeLabelEditor({
  initialValue,
  onCommit,
  onCancel,
}: {
  initialValue: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const settledRef = useRef(false);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);

  const commit = () => {
    if (settledRef.current) return;
    settledRef.current = true;
    onCommit(draft.trim());
  };

  const cancel = () => {
    if (settledRef.current) return;
    settledRef.current = true;
    onCancel();
  };

  const widthCh = Math.min(22, Math.max(10, draft.length + 2));

  return (
    <div
      className="edge-label-pill is-selected overflow-visible px-2 py-0.5"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="text"
        value={draft}
        maxLength={80}
        placeholder={t("Edge label…")}
        aria-label={t("Edge label")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
        style={{ width: `${widthCh}ch` }}
        className="min-w-[76px] max-w-[168px] bg-transparent text-center text-xs font-medium text-ink outline-none placeholder:text-muted/70"
      />
    </div>
  );
}

/**
 * Architectural Ink-on-Paper connector supporting 4 routing styles, custom SVG arrowheads,
 * GPU-friendly pure-CSS data-flow animations (packets, stream, pulse), and inline editable labels.
 */
export const InkEdge = memo(function InkEdge(props: EdgeProps<InkFlowEdge>) {
  const { setEditingEdgeId, updateEdge, selectEdge } = useCanvasActions();

  const edge = props.data?.edge;
  const state: EdgeState = props.data?.state ?? (edge?.kind === "diagram" ? "diagram" : "open");
  const dimmed = props.data?.dimmed ?? false;
  const flowPaused = props.data?.flowPaused === true;
  const isEditing = props.data?.isEditing === true;
  const selected = Boolean(props.selected);

  const pathType: EdgePathType = edge?.pathType ?? "bezier";
  const [edgePath, labelX, labelY] = computeEdgePath(pathType, props);

  const safeId = sanitizeSvgId(props.id);
  const baseColor = resolveEdgeColor(edge?.color, state);
  const activeColor = selected ? "var(--focus)" : baseColor;

  const strokeWidth = state === "group" ? 1.25 : selected ? 2.25 : 1.75;
  const strokeDasharray =
    edge?.strokeStyle === "dashed"
      ? "6 5"
      : edge?.strokeStyle === "dotted"
        ? "2 4"
        : edge?.strokeStyle === "solid"
          ? undefined
          : state === "blocked"
            ? "5 5"
            : state === "group"
              ? "2 4"
              : undefined;

  const markerEndType: EdgeMarkerType = edge?.markerEnd ?? (edge?.kind === "diagram" ? "arrowclosed" : "none");
  const markerStartType: EdgeMarkerType = edge?.markerStart ?? "none";

  const endMarkerId = markerEndType !== "none" ? `ink-arrow-end-${safeId}` : undefined;
  const startMarkerId = markerStartType !== "none" ? `ink-arrow-start-${safeId}` : undefined;

  // Data-flow animation configuration (pure CSS stroke-dashoffset — zero SMIL overhead)
  const flow = edge?.flowAnimation;
  const flowEnabled = flow?.enabled === true;
  const flowStyle = flow?.style ?? "dots";
  const flowDirection = flow?.direction ?? "forward";
  const flowSpeed = flow?.speed ?? "normal";
  const dur = FLOW_SPEED_SEC[flowSpeed];
  const packetDur = (dur * 0.55).toFixed(2);
  const pulseDur = (dur * 0.85).toFixed(2);

  // Neutral edges get StudyFlow's highlighter-bead packet; colored/selected edges use their stroke + paper halo
  const rawColor = (edge?.color ?? "").trim().toLowerCase();
  const isNeutralEdge = !selected && (!rawColor || rawColor === "ink") && state !== "done";
  const packetFill = isNeutralEdge ? "var(--accent)" : activeColor;
  const packetStroke = isNeutralEdge ? "var(--ink)" : "var(--paper)";

  const label = edge?.label ?? "";
  const showLabel = isEditing || label.trim().length > 0;
  const staticIndicatorClass = flowPaused ? undefined : "diagram-flow-static-indicator";

  const renderCssPackets = (reverse: boolean, key: string) => {
    const cls = `diagram-flow-anim ${reverse ? "edge-flow-packets-reverse" : "edge-flow-packets-forward"}`;
    const style: CSSProperties = { animationDuration: `${packetDur}s` };
    return (
      <g key={key} className="diagram-flow-packet" pointerEvents="none">
        <path
          d={edgePath}
          fill="none"
          stroke={packetStroke}
          strokeWidth={7.4}
          strokeDasharray="0.1 25.9"
          strokeLinecap="round"
          className={cls}
          style={style}
        />
        <path
          d={edgePath}
          fill="none"
          stroke={packetFill}
          strokeWidth={4.8}
          strokeDasharray="0.1 25.9"
          strokeLinecap="round"
          className={cls}
          style={style}
        />
      </g>
    );
  };

  const renderCssPulse = (reverse: boolean, key: string) => {
    const cls = `diagram-flow-anim ${reverse ? "edge-flow-pulse-reverse" : "edge-flow-pulse-forward"}`;
    const style: CSSProperties = { animationDuration: `${pulseDur}s` };
    return (
      <g key={key} className="diagram-flow-packet" pointerEvents="none">
        <path
          d={edgePath}
          fill="none"
          stroke={packetStroke}
          strokeWidth={5.6}
          strokeDasharray="12 44"
          strokeLinecap="round"
          className={cls}
          style={style}
        />
        <path
          d={edgePath}
          fill="none"
          stroke={packetFill}
          strokeWidth={3.4}
          strokeDasharray="12 44"
          strokeLinecap="round"
          className={cls}
          style={style}
        />
      </g>
    );
  };

  return (
    <>
      <g
        style={{ opacity: dimmed ? 0.25 : 1 }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          selectEdge(props.id);
          setEditingEdgeId(props.id);
        }}
      >
        {(startMarkerId || endMarkerId) && (
          <defs>
            {startMarkerId && markerStartType !== "none" && (
              <EdgeMarkerDef
                id={startMarkerId}
                type={markerStartType}
                color={activeColor}
                orient="auto-start-reverse"
              />
            )}
            {endMarkerId && markerEndType !== "none" && (
              <EdgeMarkerDef id={endMarkerId} type={markerEndType} color={activeColor} orient="auto" />
            )}
          </defs>
        )}

        <BaseEdge
          id={props.id}
          path={edgePath}
          className="ink-edge-path diagram-edge-path"
          interactionWidth={20}
          markerStart={startMarkerId ? `url(#${startMarkerId})` : undefined}
          markerEnd={endMarkerId ? `url(#${endMarkerId})` : undefined}
          style={{
            stroke: activeColor,
            strokeWidth,
            strokeDasharray,
            strokeLinecap: "round",
            strokeLinejoin: "round",
          }}
        />

        {flowEnabled && (
          <>
            {flowStyle === "dots" && (
              <g pointerEvents="none">
                {!flowPaused && (
                  <>
                    {flowDirection === "both" ? (
                      <>
                        {renderCssPackets(false, "pkt-fwd")}
                        {renderCssPackets(true, "pkt-rev")}
                      </>
                    ) : (
                      renderCssPackets(flowDirection === "reverse", "pkt-one")
                    )}
                  </>
                )}
                {!showLabel && (
                  <circle
                    cx={labelX}
                    cy={labelY}
                    r={3.2}
                    fill={packetFill}
                    stroke={packetStroke}
                    strokeWidth={1.3}
                    className={staticIndicatorClass}
                  />
                )}
              </g>
            )}

            {flowStyle === "dash" && (
              <g pointerEvents="none">
                <path
                  d={edgePath}
                  fill="none"
                  stroke={isNeutralEdge ? "var(--ink)" : activeColor}
                  strokeWidth={Math.max(strokeWidth, 2)}
                  strokeOpacity={0.9}
                  strokeDasharray="6 6"
                  strokeLinecap="round"
                  className={
                    flowPaused
                      ? undefined
                      : `diagram-flow-anim ${flowDirection === "reverse" ? "edge-flow-dash-reverse" : "edge-flow-dash-forward"}`
                  }
                  style={flowPaused ? undefined : { animationDuration: `${dur}s` }}
                />
                {!flowPaused && flowDirection === "both" && renderCssPackets(true, "dash-rev")}
              </g>
            )}

            {flowStyle === "pulse" && (
              <g pointerEvents="none">
                {!flowPaused && (
                  <>
                    {flowDirection === "both" ? (
                      <>
                        {renderCssPulse(false, "pls-fwd")}
                        {renderCssPulse(true, "pls-rev")}
                      </>
                    ) : (
                      renderCssPulse(flowDirection === "reverse", "pls-one")
                    )}
                  </>
                )}
                {!showLabel && (
                  <rect
                    x={labelX - 6}
                    y={labelY - 2}
                    width={12}
                    height={4}
                    rx={2}
                    fill={packetFill}
                    stroke={packetStroke}
                    strokeWidth={1.2}
                    className={staticIndicatorClass}
                  />
                )}
              </g>
            )}
          </>
        )}
      </g>

      {showLabel && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
              opacity: dimmed ? 0.25 : 1,
            }}
            className="nodrag nopan"
          >
            {isEditing ? (
              <EdgeLabelEditor
                initialValue={label}
                onCommit={(next) => {
                  updateEdge(props.id, { label: next });
                  setEditingEdgeId(null);
                }}
                onCancel={() => setEditingEdgeId(null)}
              />
            ) : (
              <button
                type="button"
                title={label}
                onClick={(e) => {
                  e.stopPropagation();
                  selectEdge(props.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  selectEdge(props.id);
                  setEditingEdgeId(props.id);
                }}
                className={`edge-label-pill cursor-pointer ${selected ? "is-selected" : ""}`}
              >
                <span className="truncate">{label}</span>
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export const edgeTypes = { ink: InkEdge };
