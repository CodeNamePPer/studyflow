"use client";

import {
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Position,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import { X } from "lucide-react";
import { useRef, useState } from "react";
import {
  findNodeAtPoint,
  getHandlePoint,
  normalizeDrawRect,
  pickBestHandlePair,
  pickBestHandleSide,
  type Point,
  type Rect,
  type RectCandidate,
} from "@/lib/diagram/geometry";
import { resolveDiagramFill, resolveDiagramStroke, type ShapeCatalogItem } from "@/lib/diagram/palette";
import { useT } from "@/lib/i18n/useT";
import type { EdgePathType, HandleSide } from "@/lib/types";

export interface CanvasInteractionOverlayProps {
  placingShape: ShapeCatalogItem | null;
  connectMode: boolean;
  snapToGrid: boolean;
  defaultPathType: EdgePathType;
  getNodeCandidates: () => RectCandidate[];
  onFinishDrawShape: (item: ShapeCatalogItem, rect: Rect) => void;
  onFreeConnect: (sourceId: string, targetId: string, sourceHandle: HandleSide, targetHandle: HandleSide) => void;
  onCancelMode: () => void;
}

const CLICK_THRESHOLD_PX = 10;

function toPosition(side: HandleSide): Position {
  switch (side) {
    case "top":
      return Position.Top;
    case "right":
      return Position.Right;
    case "bottom":
      return Position.Bottom;
    case "left":
      return Position.Left;
  }
}

function buildPreviewPath(
  pathType: EdgePathType,
  src: Point,
  srcSide: HandleSide,
  tgt: Point,
  tgtSide: HandleSide,
): string {
  switch (pathType) {
    case "straight":
      return getStraightPath({ sourceX: src.x, sourceY: src.y, targetX: tgt.x, targetY: tgt.y })[0];
    case "smoothstep":
      return getSmoothStepPath({
        sourceX: src.x,
        sourceY: src.y,
        sourcePosition: toPosition(srcSide),
        targetX: tgt.x,
        targetY: tgt.y,
        targetPosition: toPosition(tgtSide),
        borderRadius: 12,
      })[0];
    case "step":
      return getSmoothStepPath({
        sourceX: src.x,
        sourceY: src.y,
        sourcePosition: toPosition(srcSide),
        targetX: tgt.x,
        targetY: tgt.y,
        targetPosition: toPosition(tgtSide),
        borderRadius: 0,
      })[0];
    case "bezier":
    default:
      return getBezierPath({
        sourceX: src.x,
        sourceY: src.y,
        sourcePosition: toPosition(srcSide),
        targetX: tgt.x,
        targetY: tgt.y,
        targetPosition: toPosition(tgtSide),
      })[0];
  }
}

function GhostShapePreview({
  item,
  width,
  height,
}: {
  item: ShapeCatalogItem;
  width: number;
  height: number;
}) {
  const w = Math.max(12, width);
  const h = Math.max(12, height);
  const p = 1.5;
  const fillToken = item.defaultFill || "";
  const fill =
    item.kind === "group"
      ? "color-mix(in srgb, var(--focus) 6%, transparent)"
      : item.kind === "text"
        ? "color-mix(in srgb, var(--focus) 5%, transparent)"
        : fillToken
          ? resolveDiagramFill(fillToken)
          : "color-mix(in srgb, var(--focus) 8%, var(--paper))";
  const stroke = fillToken ? resolveDiagramStroke(fillToken) : "var(--focus)";
  const common = {
    fill,
    stroke,
    strokeWidth: 1.75,
    strokeDasharray: item.kind === "group" || item.kind === "text" ? "6 4" : "5 3",
    strokeLinejoin: "round" as const,
  };

  if (item.shapeType === "cloud") {
    return (
      <svg viewBox="0 0 200 120" preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <path
          d="M 44 114 L 158 114 C 182 114 196 98 194 80 C 193 64 179 52 162 52 C 162 28 142 10 118 10 C 96 10 80 22 74 38 C 66 31 55 29 45 34 C 31 40 24 54 27 67 C 13 71 6 82 8 95 C 10 107 23 114 44 114 Z"
          vectorEffect="non-scaling-stroke"
          {...common}
        />
      </svg>
    );
  }

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-full w-full overflow-visible">
      {item.shapeType === "diamond" ? (
        <polygon points={`${w / 2},${p} ${w - p},${h / 2} ${w / 2},${h - p} ${p},${h / 2}`} {...common} />
      ) : item.shapeType === "stadium" ? (
        <rect
          x={p}
          y={p}
          width={w - p * 2}
          height={h - p * 2}
          rx={Math.min(w - p * 2, h - p * 2) / 2}
          {...common}
        />
      ) : item.shapeType === "parallelogram" ? (
        (() => {
          const skew = Math.min(28, Math.max(10, Math.round(w * 0.14)));
          return (
            <polygon
              points={`${p + skew},${p} ${w - p},${p} ${w - p - skew},${h - p} ${p},${h - p}`}
              {...common}
            />
          );
        })()
      ) : item.shapeType === "circle" ? (
        <ellipse cx={w / 2} cy={h / 2} rx={(w - p * 2) / 2} ry={(h - p * 2) / 2} {...common} />
      ) : item.shapeType === "hexagon" ? (
        (() => {
          const inset = Math.min(26, Math.max(10, Math.round(w * 0.16)));
          return (
            <polygon
              points={`${p + inset},${p} ${w - p - inset},${p} ${w - p},${h / 2} ${w - p - inset},${h - p} ${p + inset},${h - p} ${p},${h / 2}`}
              {...common}
            />
          );
        })()
      ) : item.shapeType === "cylinder" ? (
        (() => {
          const rx = (w - p * 2) / 2;
          const ry = Math.max(7, Math.min(18, Math.round(h * 0.15)));
          const topCy = p + ry;
          const botCy = h - p - ry;
          return (
            <>
              <path
                d={`M ${p} ${topCy} A ${rx} ${ry} 0 0 1 ${w - p} ${topCy} L ${w - p} ${botCy} A ${rx} ${ry} 0 0 1 ${p} ${botCy} Z`}
                {...common}
              />
              <path d={`M ${p} ${topCy} A ${rx} ${ry} 0 0 0 ${w - p} ${topCy}`} fill="none" stroke={stroke} strokeWidth={1.5} />
            </>
          );
        })()
      ) : (
        <rect
          x={p}
          y={p}
          width={w - p * 2}
          height={h - p * 2}
          rx={item.shapeType === "rounded" || item.kind === "group" ? 10 : 3}
          {...common}
        />
      )}
    </svg>
  );
}

/**
 * Interactive drafting layer mounted only during Draw-to-Place Shape mode or Free-Connect mode.
 * Keeps React Flow canvas undisturbed during normal Select mode.
 */
export function CanvasInteractionOverlay({
  placingShape,
  connectMode,
  snapToGrid,
  defaultPathType,
  getNodeCandidates,
  onFinishDrawShape,
  onFreeConnect,
  onCancelMode,
}: CanvasInteractionOverlayProps) {
  const t = useT();
  const rf = useReactFlow();
  const viewport = useViewport();

  const [drawState, setDrawState] = useState<{
    startFlow: Point;
    startClient: Point;
    rect: Rect;
    dragged: boolean;
  } | null>(null);

  const [connectDraft, setConnectDraft] = useState<{
    source: RectCandidate;
    cursorFlow: Point;
    hoverTarget: RectCandidate | null;
  } | null>(null);

  const [hoverSource, setHoverSource] = useState<RectCandidate | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const flowToLocal = (p: Point): Point => ({
    x: p.x * viewport.zoom + viewport.x,
    y: p.y * viewport.zoom + viewport.y,
  });

  const rectToLocal = (r: Rect): Rect => ({
    x: r.x * viewport.zoom + viewport.x,
    y: r.y * viewport.zoom + viewport.y,
    width: Math.max(0, r.width * viewport.zoom),
    height: Math.max(0, r.height * viewport.zoom),
  });

  const active = Boolean(placingShape || connectMode);
  if (!active) return null;

  const snap = snapToGrid ? 16 : 0;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const flowPos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });

    if (placingShape) {
      const rect = normalizeDrawRect(flowPos, flowPos, { snap });
      setDrawState({
        startFlow: flowPos,
        startClient: { x: e.clientX, y: e.clientY },
        rect,
        dragged: false,
      });
      return;
    }

    if (connectMode) {
      const hit = findNodeAtPoint(getNodeCandidates(), flowPos, { padding: 14 });
      if (!hit) return;
      setHoverSource(null);
      setConnectDraft({
        source: hit,
        cursorFlow: flowPos,
        hoverTarget: null,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const flowPos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });

    if (placingShape && drawState && pointerIdRef.current === e.pointerId) {
      const dist = Math.hypot(e.clientX - drawState.startClient.x, e.clientY - drawState.startClient.y);
      const rect = normalizeDrawRect(drawState.startFlow, flowPos, {
        snap,
        lockSquare: e.shiftKey,
      });
      setDrawState({
        ...drawState,
        rect,
        dragged: drawState.dragged || dist >= CLICK_THRESHOLD_PX,
      });
      return;
    }

    if (connectMode) {
      if (connectDraft && pointerIdRef.current === e.pointerId) {
        const target = findNodeAtPoint(getNodeCandidates(), flowPos, {
          excludeId: connectDraft.source.id,
          padding: 18,
        });
        setConnectDraft({
          ...connectDraft,
          cursorFlow: flowPos,
          hoverTarget: target,
        });
      } else {
        const src = findNodeAtPoint(getNodeCandidates(), flowPos, { padding: 12 });
        setHoverSource((prev) => (prev?.id === src?.id ? prev : src));
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (placingShape && drawState) {
      const item = placingShape;
      let finalRect: Rect;
      if (!drawState.dragged || (drawState.rect.width < 20 && drawState.rect.height < 20)) {
        const cx = snap ? Math.round((drawState.startFlow.x - item.defaultWidth / 2) / snap) * snap : Math.round(drawState.startFlow.x - item.defaultWidth / 2);
        const cy = snap ? Math.round((drawState.startFlow.y - item.defaultHeight / 2) / snap) * snap : Math.round(drawState.startFlow.y - item.defaultHeight / 2);
        finalRect = {
          x: cx,
          y: cy,
          width: item.defaultWidth,
          height: item.defaultHeight,
        };
      } else {
        finalRect = {
          x: drawState.rect.x,
          y: drawState.rect.y,
          width: Math.max(item.minWidth, drawState.rect.width),
          height: Math.max(item.minHeight, drawState.rect.height),
        };
      }
      setDrawState(null);
      onFinishDrawShape(item, finalRect);
      return;
    }

    if (connectMode && connectDraft) {
      const flowPos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const target =
        connectDraft.hoverTarget ??
        findNodeAtPoint(getNodeCandidates(), flowPos, {
          excludeId: connectDraft.source.id,
          padding: 18,
        });
      const source = connectDraft.source;
      setConnectDraft(null);
      if (target) {
        const { sourceHandle, targetHandle } = pickBestHandlePair(source.rect, target.rect, {
          dropPoint: flowPos,
        });
        onFreeConnect(source.id, target.id, sourceHandle, targetHandle);
      }
    }
  };

  // Compute local overlay geometry
  const localDrawRect = drawState && drawState.dragged ? rectToLocal(drawState.rect) : null;
  const localHoverSource = connectMode && !connectDraft && hoverSource ? rectToLocal(hoverSource.rect) : null;
  const localConnectSource = connectDraft ? rectToLocal(connectDraft.source.rect) : null;
  const localConnectTarget = connectDraft?.hoverTarget ? rectToLocal(connectDraft.hoverTarget.rect) : null;

  let connectLine: { path: string; startPt: Point; endPt: Point } | null = null;
  if (connectDraft) {
    if (connectDraft.hoverTarget) {
      const { sourceHandle, targetHandle } = pickBestHandlePair(
        connectDraft.source.rect,
        connectDraft.hoverTarget.rect,
        { dropPoint: connectDraft.cursorFlow },
      );
      const startPt = flowToLocal(getHandlePoint(connectDraft.source.rect, sourceHandle));
      const endPt = flowToLocal(getHandlePoint(connectDraft.hoverTarget.rect, targetHandle));
      connectLine = {
        path: buildPreviewPath(defaultPathType, startPt, sourceHandle, endPt, targetHandle),
        startPt,
        endPt,
      };
    } else {
      const sourceHandle = pickBestHandleSide(connectDraft.source.rect, connectDraft.cursorFlow);
      const oppSide: HandleSide =
        sourceHandle === "left"
          ? "right"
          : sourceHandle === "right"
            ? "left"
            : sourceHandle === "top"
              ? "bottom"
              : "top";
      const startPt = flowToLocal(getHandlePoint(connectDraft.source.rect, sourceHandle));
      const endPt = flowToLocal(connectDraft.cursorFlow);
      connectLine = {
        path: buildPreviewPath(defaultPathType, startPt, sourceHandle, endPt, oppSide),
        startPt,
        endPt,
      };
    }
  }

  return (
    <>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerIdRef.current = null;
          setDrawState(null);
          setConnectDraft(null);
        }}
        className="absolute inset-0 z-10 touch-none cursor-crosshair select-none"
      >
        {/* Live rubber-band shape preview */}
        {placingShape && localDrawRect && drawState && (
          <div
            style={{
              left: localDrawRect.x,
              top: localDrawRect.y,
              width: Math.max(8, localDrawRect.width),
              height: Math.max(8, localDrawRect.height),
            }}
            className="pointer-events-none absolute"
          >
            <GhostShapePreview
              item={placingShape}
              width={localDrawRect.width}
              height={localDrawRect.height}
            />
            <span className="tabular absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-ink shadow-ink-sm">
              {Math.max(placingShape.minWidth, drawState.rect.width)} × {Math.max(placingShape.minHeight, drawState.rect.height)}
            </span>
          </div>
        )}

        {/* Free-connect box highlights & live snapping connector */}
        {localHoverSource && (
          <div
            style={{
              left: localHoverSource.x - 3,
              top: localHoverSource.y - 3,
              width: localHoverSource.width + 6,
              height: localHoverSource.height + 6,
            }}
            className="pointer-events-none absolute rounded-[11px] border-2 border-dashed border-focus/70 bg-focus/[0.04]"
          />
        )}

        {localConnectSource && (
          <div
            style={{
              left: localConnectSource.x - 3,
              top: localConnectSource.y - 3,
              width: localConnectSource.width + 6,
              height: localConnectSource.height + 6,
            }}
            className="pointer-events-none absolute rounded-[11px] border-2 border-focus bg-focus/[0.05]"
          />
        )}

        {localConnectTarget && (
          <div
            style={{
              left: localConnectTarget.x - 3,
              top: localConnectTarget.y - 3,
              width: localConnectTarget.width + 6,
              height: localConnectTarget.height + 6,
            }}
            className="pointer-events-none absolute rounded-[11px] border-2 border-focus bg-focus/[0.08]"
          />
        )}

        {connectLine && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <marker
                id="free-connect-arrow"
                viewBox="0 0 12 12"
                refX={9.5}
                refY={6}
                markerWidth={11}
                markerHeight={11}
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M 1.5 2.4 L 10.2 6 L 1.5 9.6 L 3.3 6 Z" fill="var(--focus)" />
              </marker>
            </defs>
            <path
              d={connectLine.path}
              fill="none"
              stroke="var(--focus)"
              strokeWidth={2}
              strokeDasharray={connectDraft?.hoverTarget ? undefined : "5 4"}
              strokeLinecap="round"
              markerEnd="url(#free-connect-arrow)"
            />
            <circle cx={connectLine.startPt.x} cy={connectLine.startPt.y} r={4} fill="var(--focus)" stroke="var(--paper)" strokeWidth={1.5} />
            {connectDraft?.hoverTarget && (
              <circle cx={connectLine.endPt.x} cy={connectLine.endPt.y} r={4.5} fill="var(--focus)" stroke="var(--paper)" strokeWidth={1.5} />
            )}
          </svg>
        )}
      </div>

      {/* Quiet floating mode hint pill below CanvasToolbar */}
      <div className="pointer-events-auto absolute left-1/2 top-[3.75rem] z-20 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-focus/40 bg-paper px-3 py-1 text-xs font-medium text-ink shadow-ink">
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-focus" />
        <span className="truncate">
          {placingShape
            ? t("Drag on canvas to size {shape} · click for default", { shape: t(placingShape.label) })
            : t("Drag from any box to another box to connect")}
        </span>
        <button
          type="button"
          onClick={onCancelMode}
          aria-label={t("Cancel")}
          title={t("Cancel")}
          className="ml-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <X size={12} />
        </button>
      </div>
    </>
  );
}
