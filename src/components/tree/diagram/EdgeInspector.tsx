"use client";

import { ArrowRight, Check, Unlink, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { EDGE_COLORS } from "@/lib/diagram/palette";
import { useT } from "@/lib/i18n/useT";
import type {
  EdgeFlowAnimation,
  EdgeFlowDirection,
  EdgeFlowSpeed,
  EdgeFlowStyle,
  EdgeMarkerType,
  EdgePathType,
  StrokeStyle,
  TaskEdge,
} from "@/lib/types";
import { Segmented, Switch, inputBaseClass } from "@/components/ui/Pickers";
import type { EdgePatch } from "../canvas-context";

export interface EdgeInspectorProps {
  edge: TaskEdge;
  sourceTitle: string;
  targetTitle: string;
  /** Optional: controls whether the Flow / Diagram link kind pill can be toggled. */
  canToggleKind?: boolean;
  onUpdate: (patch: EdgePatch) => void;
  onDelete: () => void;
  onClose: () => void;
}

type ArrowPreset = "none" | "end" | "both" | "start";

const DEFAULT_FLOW: EdgeFlowAnimation = {
  enabled: false,
  style: "dots",
  direction: "forward",
  speed: "normal",
};

function PathTypeIcon({ type }: { type: EdgePathType }) {
  switch (type) {
    case "straight":
      return (
        <svg viewBox="0 0 28 16" width={28} height={16} fill="none" aria-hidden="true">
          <path d="M3 13 L25 3" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
        </svg>
      );
    case "smoothstep":
      return (
        <svg viewBox="0 0 28 16" width={28} height={16} fill="none" aria-hidden="true">
          <path
            d="M3 13 H10 Q14 13 14 9 V7 Q14 3 18 3 H25"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </svg>
      );
    case "step":
      return (
        <svg viewBox="0 0 28 16" width={28} height={16} fill="none" aria-hidden="true">
          <path
            d="M3 13 H14 V3 H25"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "bezier":
    default:
      return (
        <svg viewBox="0 0 28 16" width={28} height={16} fill="none" aria-hidden="true">
          <path d="M3 13 C12 13, 16 3, 25 3" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
        </svg>
      );
  }
}

function ArrowPresetIcon({ preset }: { preset: ArrowPreset }) {
  return (
    <svg viewBox="0 0 26 12" width={26} height={12} fill="none" aria-hidden="true">
      <line x1={5} y1={6} x2={21} y2={6} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
      {(preset === "start" || preset === "both") && (
        <path
          d="M9 2.8 L4.4 6 L9 9.2"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {(preset === "end" || preset === "both") && (
        <path
          d="M17 2.8 L21.6 6 L17 9.2"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/**
 * Quiet, contextual floating inspector shown when a canvas connector is selected.
 * Desktop: floating 300px card anchored top-right. Mobile: docked bottom sheet.
 */
export function EdgeInspector({
  edge,
  sourceTitle,
  targetTitle,
  canToggleKind,
  onUpdate,
  onDelete,
  onClose,
}: EdgeInspectorProps) {
  const t = useT();
  const labelInputId = useId();
  const flowSwitchId = useId();

  const [labelDraft, setLabelDraft] = useState(edge.label ?? "");
  const [prevEdgeKey, setPrevEdgeKey] = useState(`${edge.id}:${edge.label ?? ""}`);
  const edgeKey = `${edge.id}:${edge.label ?? ""}`;
  if (prevEdgeKey !== edgeKey) {
    setPrevEdgeKey(edgeKey);
    setLabelDraft(edge.label ?? "");
  }

  useEffect(() => {
    if (labelDraft === (edge.label ?? "")) return;
    const timer = setTimeout(() => onUpdate({ label: labelDraft }), 250);
    return () => clearTimeout(timer);
  }, [labelDraft, edge.label, onUpdate]);

  const pathType: EdgePathType = edge.pathType ?? "bezier";
  const strokeStyle: StrokeStyle = edge.strokeStyle ?? (edge.kind === "group" ? "dotted" : "solid");
  const activeColor = (edge.color ?? "").trim().toLowerCase();

  const markerStart: EdgeMarkerType = edge.markerStart ?? "none";
  const markerEnd: EdgeMarkerType = edge.markerEnd ?? (edge.kind === "diagram" ? "arrowclosed" : "none");
  const arrowStyle: Exclude<EdgeMarkerType, "none"> =
    markerEnd === "arrow" || markerStart === "arrow" ? "arrow" : "arrowclosed";
  const arrowPreset: ArrowPreset =
    markerStart !== "none" && markerEnd !== "none"
      ? "both"
      : markerEnd !== "none"
        ? "end"
        : markerStart !== "none"
          ? "start"
          : "none";

  const flow: EdgeFlowAnimation = edge.flowAnimation ?? DEFAULT_FLOW;
  const flowEnabled = flow.enabled === true;

  const isGroup = edge.kind === "group";
  const isDiagram = edge.kind === "diagram";
  const allowKindToggle = !isGroup && canToggleKind !== false;

  const edgeColorLabel = (id: string) => {
    switch (id) {
      case "ink":
        return t("Ink");
      case "focus":
        return t("Blue");
      case "emerald":
        return t("Emerald");
      case "amber":
        return t("Amber");
      case "violet":
        return t("Violet");
      case "crimson":
        return t("Crimson");
      default:
        return t("Default");
    }
  };

  const applyArrowPreset = (preset: ArrowPreset) => {
    switch (preset) {
      case "none":
        onUpdate({ markerStart: "none", markerEnd: "none" });
        break;
      case "end":
        onUpdate({ markerStart: "none", markerEnd: arrowStyle });
        break;
      case "both":
        onUpdate({ markerStart: arrowStyle, markerEnd: arrowStyle });
        break;
      case "start":
        onUpdate({ markerStart: arrowStyle, markerEnd: "none" });
        break;
    }
  };

  const patchFlow = (partial: Partial<EdgeFlowAnimation>) => {
    onUpdate({
      flowAnimation: {
        ...DEFAULT_FLOW,
        ...edge.flowAnimation,
        ...partial,
      },
    });
  };

  const toggleKind = () => {
    if (!allowKindToggle) return;
    if (isDiagram) {
      onUpdate({ kind: "flow" });
    } else {
      onUpdate({
        kind: "diagram",
        ...(edge.markerEnd === undefined ? { markerEnd: "arrowclosed" } : {}),
      });
    }
  };

  const pathOptions: { id: EdgePathType; label: string }[] = [
    { id: "bezier", label: t("Curved") },
    { id: "straight", label: t("Straight") },
    { id: "smoothstep", label: t("Elbow") },
    { id: "step", label: t("Sharp") },
  ];

  const strokeOptions: { id: StrokeStyle; label: string }[] = [
    { id: "solid", label: t("Solid") },
    { id: "dashed", label: t("Dashed") },
    { id: "dotted", label: t("Dotted") },
  ];

  const arrowOptions: { id: ArrowPreset; label: string }[] = [
    { id: "none", label: t("None") },
    { id: "end", label: t("End") },
    { id: "both", label: t("Both") },
    { id: "start", label: t("Start") },
  ];

  const flowStyleOptions: { id: EdgeFlowStyle; label: string }[] = [
    { id: "dots", label: t("Packets") },
    { id: "dash", label: t("Stream") },
    { id: "pulse", label: t("Pulse") },
  ];

  const flowDirectionOptions: { id: EdgeFlowDirection; label: string }[] = [
    { id: "forward", label: t("Forward") },
    { id: "reverse", label: t("Reverse") },
    { id: "both", label: t("Both ways") },
  ];

  const flowSpeedOptions: { id: EdgeFlowSpeed; label: string }[] = [
    { id: "slow", label: t("Slow") },
    { id: "normal", label: t("Normal") },
    { id: "fast", label: t("Fast") },
  ];

  return (
    <aside
      aria-label={t("Edge inspector")}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="sidebar-scroll anim-pop fixed inset-x-0 bottom-0 z-40 max-h-[72dvh] overflow-y-auto rounded-t-[14px] border-t border-line bg-paper shadow-[var(--shadow-ink-lg)] pb-safe lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-3 lg:top-3 lg:z-30 lg:max-h-[calc(100%-11.5rem)] lg:w-[300px] lg:rounded-[10px] lg:border lg:pb-0"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-line/80 px-3.5 py-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold leading-snug text-ink">
            <span className="truncate" title={sourceTitle}>
              {sourceTitle}
            </span>
            <ArrowRight size={13} className="shrink-0 text-muted" aria-hidden="true" />
            <span className="truncate" title={targetTitle}>
              {targetTitle}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {allowKindToggle ? (
              <button
                type="button"
                onClick={toggleKind}
                title={t("Switch link type")}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-sunken/70 px-2 py-0.5 text-[11px] font-medium text-muted transition-colors hover:border-ink/30 hover:text-ink"
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${isDiagram ? "bg-focus" : "bg-ink/60"}`}
                />
                <span>{isDiagram ? t("Diagram") : t("Flow")}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-sunken/70 px-2 py-0.5 text-[11px] font-medium text-muted">
                <span>{isGroup ? t("Group") : isDiagram ? t("Diagram") : t("Flow")}</span>
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close")}
          title={t("Close")}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>

      {/* Controls body */}
      <div className="space-y-3.5 px-3.5 py-3">
        {/* Edge label */}
        <div className="space-y-1.5">
          <label htmlFor={labelInputId} className="block text-xs font-medium text-muted">
            {t("Edge label")}
          </label>
          <div className="relative">
            <input
              id={labelInputId}
              type="text"
              maxLength={80}
              value={labelDraft}
              placeholder={t("Add a label…")}
              onChange={(e) => setLabelDraft(e.target.value)}
              onBlur={() => {
                if (labelDraft !== (edge.label ?? "")) onUpdate({ label: labelDraft });
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  if (labelDraft !== (edge.label ?? "")) onUpdate({ label: labelDraft });
                  e.currentTarget.blur();
                } else if (e.key === "Escape") {
                  setLabelDraft(edge.label ?? "");
                  e.currentTarget.blur();
                }
              }}
              className={`${inputBaseClass} w-full py-1.5 pr-7 text-[13px] placeholder:font-normal placeholder:text-muted/70`}
            />
            {labelDraft.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setLabelDraft("");
                  onUpdate({ label: "" });
                }}
                aria-label={t("Clear label")}
                title={t("Clear label")}
                className="absolute right-1.5 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-muted transition-colors hover:bg-sunken hover:text-ink"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Path routing */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted">{t("Path")}</span>
          <div role="radiogroup" aria-label={t("Path")} className="grid grid-cols-4 gap-1.5">
            {pathOptions.map((opt) => {
              const active = pathType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={opt.label}
                  onClick={() => onUpdate({ pathType: opt.id })}
                  className={`flex flex-col items-center gap-1 rounded-[8px] border px-1.5 py-1.5 text-[11px] font-medium transition-colors duration-150 ${
                    active
                      ? "border-ink bg-sunken/70 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
                      : "border-line/85 bg-paper text-muted hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  <PathTypeIcon type={opt.id} />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stroke style */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted">{t("Stroke")}</span>
          <Segmented
            size="sm"
            label={t("Stroke")}
            value={strokeStyle}
            onChange={(next) => onUpdate({ strokeStyle: next })}
            options={strokeOptions}
          />
        </div>

        {/* Arrowheads */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted">{t("Arrows")}</span>
          <div role="radiogroup" aria-label={t("Arrows")} className="grid grid-cols-4 gap-1.5">
            {arrowOptions.map((opt) => {
              const active = arrowPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={opt.label}
                  onClick={() => applyArrowPreset(opt.id)}
                  className={`flex flex-col items-center gap-1 rounded-[8px] border px-1.5 py-1.5 text-[11px] font-medium transition-colors duration-150 ${
                    active
                      ? "border-ink bg-sunken/70 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
                      : "border-line/85 bg-paper text-muted hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  <ArrowPresetIcon preset={opt.id} />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Color swatches */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted">{t("Color")}</span>
          <div role="radiogroup" aria-label={t("Color")} className="flex flex-wrap items-center gap-2">
            {EDGE_COLORS.map((token) => {
              const active = activeColor === token.id;
              const labelText = edgeColorLabel(token.id);
              return (
                <button
                  key={token.id || "default"}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={labelText}
                  title={labelText}
                  onClick={() => onUpdate({ color: token.id })}
                  style={{ background: token.swatch }}
                  className={`relative grid h-6 w-6 place-items-center rounded-full border border-line/80 transition ${
                    active ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "hover:scale-105 hover:opacity-90"
                  }`}
                >
                  {active && <Check size={12} strokeWidth={3} className="text-paper" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Animation Flow */}
        <div className="border-t border-line/80 pt-3">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={flowSwitchId} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-full transition-colors ${
                  flowEnabled ? "bg-accent ring-1 ring-ink/75" : "bg-muted/35"
                }`}
              />
              <span className="truncate text-[13px] font-medium text-ink">{t("Animation flow")}</span>
            </label>
            <Switch
              id={flowSwitchId}
              checked={flowEnabled}
              onChange={(checked) => patchFlow({ enabled: checked })}
            />
          </div>

          {flowEnabled && (
            <div className="anim-pop mt-2.5 space-y-2.5 rounded-[8px] border border-line/75 bg-sunken/45 p-2.5">
              <div className="space-y-1">
                <span className="block text-[11.5px] font-medium text-muted">{t("Style")}</span>
                <Segmented
                  size="sm"
                  label={t("Style")}
                  value={flow.style}
                  onChange={(style) => patchFlow({ style })}
                  options={flowStyleOptions}
                />
              </div>

              <div className="space-y-1">
                <span className="block text-[11.5px] font-medium text-muted">{t("Direction")}</span>
                <Segmented
                  size="sm"
                  label={t("Direction")}
                  value={flow.direction}
                  onChange={(direction) => patchFlow({ direction })}
                  options={flowDirectionOptions}
                />
              </div>

              <div className="space-y-1">
                <span className="block text-[11.5px] font-medium text-muted">{t("Speed")}</span>
                <Segmented
                  size="sm"
                  label={t("Speed")}
                  value={flow.speed}
                  onChange={(speed) => patchFlow({ speed })}
                  options={flowSpeedOptions}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-line/80 px-3.5 py-2.5">
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-xs font-medium text-danger transition-colors hover:bg-danger/10"
        >
          <Unlink size={14} aria-hidden="true" />
          <span>{t("Remove link")}</span>
        </button>
      </div>
    </aside>
  );
}
