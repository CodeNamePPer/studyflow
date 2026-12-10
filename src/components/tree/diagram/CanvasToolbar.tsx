"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Columns3,
  GitBranch,
  GitFork,
  Grid2x2,
  Hand,
  MousePointer2,
  MoveUpRight,
  Network,
  Pause,
  Play,
  Sparkles,
  Workflow,
} from "lucide-react";
import {
  DIAGRAM_TEMPLATES,
  type DiagramTemplateId,
} from "@/lib/diagram/templates";
import type { EdgePathType } from "@/lib/types";
import { useT } from "@/lib/i18n/useT";

export type CanvasMode = "select" | "pan" | "connect";

export interface CanvasToolbarProps {
  canvasMode: CanvasMode;
  onCanvasMode: (mode: CanvasMode) => void;
  spacePanning?: boolean;
  defaultPathType: EdgePathType;
  onDefaultPathType: (p: EdgePathType) => void;
  snapToGrid: boolean;
  onToggleSnap: () => void;
  flowPaused: boolean;
  onToggleFlowPaused: () => void;
  hasAnimatedEdges: boolean;
  onAutoLayout: (direction: "TB" | "LR") => void;
  onInsertTemplate: (id: DiagramTemplateId) => void;
}

const PATH_OPTIONS: readonly { id: EdgePathType; label: string }[] = [
  { id: "bezier", label: "Curved" },
  { id: "straight", label: "Straight" },
  { id: "smoothstep", label: "Elbow" },
];

function PathStyleIcon({ pathType }: { pathType: EdgePathType }) {
  return (
    <svg
      viewBox="0 0 18 14"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[14px] w-[16px] shrink-0"
    >
      {pathType === "bezier" && <path d="M2 11.5 C7.5 11.5, 10.5 2.5, 16 2.5" />}
      {pathType === "straight" && <line x1="2.5" y1="11.5" x2="15.5" y2="2.5" />}
      {(pathType === "smoothstep" || pathType === "step") && (
        <path d="M2 11.5 H7.5 Q9 11.5 9 10 V4 Q9 2.5 10.5 2.5 H16" />
      )}
    </svg>
  );
}

function TemplateIcon({ id }: { id: DiagramTemplateId }) {
  switch (id) {
    case "flowchart":
      return <Workflow size={15} strokeWidth={1.75} />;
    case "system-flow":
      return <Network size={15} strokeWidth={1.75} />;
    case "mindmap":
      return <GitBranch size={15} strokeWidth={1.75} />;
    case "swimlane":
      return <Columns3 size={15} strokeWidth={1.75} />;
  }
}

export function CanvasToolbar({
  canvasMode,
  onCanvasMode,
  spacePanning = false,
  defaultPathType,
  onDefaultPathType,
  snapToGrid,
  onToggleSnap,
  flowPaused,
  onToggleFlowPaused,
  hasAnimatedEdges,
  onAutoLayout,
  onInsertTemplate,
}: CanvasToolbarProps) {
  const t = useT();
  const [openMenu, setOpenMenu] = useState<"layout" | "templates" | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const effectiveMode: CanvasMode = spacePanning ? "pan" : canvasMode;
  const activePath = defaultPathType === "step" ? "smoothstep" : defaultPathType;
  const flowLive = hasAnimatedEdges && !flowPaused;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-2 sm:px-3">
    <div
      ref={rootRef}
      role="toolbar"
      aria-label={t("Diagram toolbar")}
      className="pointer-events-auto relative flex w-fit max-w-full items-center gap-0.5 rounded-[10px] border border-line bg-paper px-1 py-1 shadow-ink sm:gap-1 sm:px-1.5"
    >
      {/* 0. Interaction mode: Select / Pan / Connect */}
      <div
        role="radiogroup"
        aria-label={t("Canvas tool")}
        className="inline-flex shrink-0 items-center gap-0.5 rounded-[7px] border border-line/75 bg-sunken p-0.5"
      >
        <button
          type="button"
          role="radio"
          aria-checked={effectiveMode === "select"}
          aria-label={t("Select tool")}
          title={t("Select / Box-select (V)")}
          onClick={() => onCanvasMode("select")}
          className={`grid h-7 w-7 place-items-center rounded-[5px] transition-colors duration-150 ${
            effectiveMode === "select"
              ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
              : "text-muted hover:text-ink"
          }`}
        >
          <MousePointer2 size={14} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={effectiveMode === "pan"}
          data-space-panning={spacePanning ? "true" : undefined}
          aria-label={t("Pan canvas")}
          title={t("Pan canvas (H) or hold Space")}
          onClick={() => onCanvasMode("pan")}
          className={`grid h-7 w-7 place-items-center rounded-[5px] transition-colors duration-150 ${
            spacePanning
              ? "bg-paper text-focus shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-focus/35"
              : effectiveMode === "pan"
                ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                : "text-muted hover:text-ink"
          }`}
        >
          <Hand size={14} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={effectiveMode === "connect"}
          aria-label={t("Connect boxes")}
          title={t("Connect boxes (C)")}
          onClick={() => onCanvasMode(canvasMode === "connect" ? "select" : "connect")}
          className={`inline-flex h-7 w-7 items-center justify-center gap-1 whitespace-nowrap rounded-[5px] text-xs font-medium transition-colors duration-150 sm:w-auto sm:px-2 ${
            effectiveMode === "connect"
              ? "bg-paper text-focus shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-focus/30"
              : "text-muted hover:text-ink"
          }`}
        >
          <MoveUpRight size={14} strokeWidth={2} />
          <span className="hidden sm:inline">{t("Connect")}</span>
        </button>
      </div>

      <div className="mx-0 h-5 w-px shrink-0 bg-line sm:mx-0.5" role="separator" />

      {/* 1. Default line style */}
      <div
        role="radiogroup"
        aria-label={t("Default line style")}
        className="inline-flex shrink-0 items-center rounded-[7px] border border-line/75 bg-sunken p-0.5"
      >
        {PATH_OPTIONS.map((opt) => {
          const active = activePath === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={t(opt.label)}
              title={t(opt.label)}
              onClick={() => onDefaultPathType(opt.id)}
              className={`grid h-7 w-7 place-items-center rounded-[5px] transition-colors duration-150 ${
                active
                  ? "bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.12]"
                  : "text-muted hover:text-ink"
              }`}
            >
              <PathStyleIcon pathType={opt.id} />
            </button>
          );
        })}
      </div>

      <div className="mx-0 h-5 w-px shrink-0 bg-line sm:mx-0.5" role="separator" />

      {/* 2. Snap to grid */}
      <button
        type="button"
        aria-pressed={snapToGrid}
        aria-label={t("Snap to grid")}
        title={snapToGrid ? t("Snap to grid on") : t("Snap to grid off")}
        onClick={onToggleSnap}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-[7px] transition-colors duration-150 sm:h-8 sm:w-8 ${
          snapToGrid
            ? "bg-sunken text-ink ring-1 ring-inset ring-ink/15"
            : "text-muted hover:bg-sunken/70 hover:text-ink"
        }`}
      >
        <Grid2x2 size={15} strokeWidth={1.8} />
      </button>

      {/* 3. Animation flow play / pause */}
      <button
        type="button"
        aria-pressed={!flowPaused}
        aria-label={flowPaused ? t("Resume flow animation") : t("Pause flow animation")}
        title={flowPaused ? t("Resume flow animation") : t("Pause flow animation")}
        onClick={onToggleFlowPaused}
        className={`relative inline-flex h-7 min-w-7 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] px-1.5 text-xs font-medium transition-colors duration-150 sm:h-8 sm:gap-1.5 sm:px-2 ${
          flowLive
            ? "bg-sunken/85 text-ink ring-1 ring-inset ring-line"
            : "text-muted hover:bg-sunken/70 hover:text-ink"
        }`}
      >
        {flowPaused ? <Play size={14} strokeWidth={2} /> : <Pause size={14} strokeWidth={2} />}
        <span className="hidden md:inline">{flowPaused ? t("Paused") : t("Flow")}</span>
        {flowLive && (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-success"
          />
        )}
      </button>

      <div className="mx-0 h-5 w-px shrink-0 bg-line sm:mx-0.5" role="separator" />

      {/* 4. Auto-layout popover */}
      <div className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={openMenu === "layout"}
          aria-label={t("Auto-layout")}
          title={t("Auto-layout")}
          onClick={() => setOpenMenu((m) => (m === "layout" ? null : "layout"))}
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] text-xs font-medium transition-colors duration-150 sm:h-8 sm:w-8 lg:w-auto lg:px-2 ${
            openMenu === "layout"
              ? "bg-sunken text-ink ring-1 ring-inset ring-ink/15"
              : "text-muted hover:bg-sunken/70 hover:text-ink"
          }`}
        >
          <GitFork size={15} strokeWidth={1.8} />
          <span className="hidden lg:inline">{t("Arrange")}</span>
        </button>

        {openMenu === "layout" && (
          <div
            role="menu"
            aria-label={t("Auto-layout")}
            className="absolute right-0 top-full z-30 mt-2 w-52 max-w-[calc(100vw-2rem)] rounded-[10px] border border-line bg-paper p-1 shadow-ink-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onAutoLayout("TB");
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition-colors hover:bg-sunken"
            >
              <ArrowDown size={15} className="shrink-0 text-muted" />
              <span>{t("Arrange top to bottom")}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onAutoLayout("LR");
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition-colors hover:bg-sunken"
            >
              <ArrowRight size={15} className="shrink-0 text-muted" />
              <span>{t("Arrange left to right")}</span>
            </button>
          </div>
        )}
      </div>

      {/* 5. Diagram templates popover */}
      <div className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={openMenu === "templates"}
          aria-label={t("Templates")}
          title={t("Templates")}
          onClick={() => setOpenMenu((m) => (m === "templates" ? null : "templates"))}
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] text-xs font-medium transition-colors duration-150 sm:h-8 sm:w-8 md:w-auto md:px-2 ${
            openMenu === "templates"
              ? "bg-sunken text-ink ring-1 ring-inset ring-ink/15"
              : "text-ink/90 hover:bg-sunken/70 hover:text-ink"
          }`}
        >
          <Sparkles size={15} strokeWidth={1.8} />
          <span className="hidden md:inline">{t("Templates")}</span>
        </button>

        {openMenu === "templates" && (
          <div
            role="menu"
            aria-label={t("Starter diagrams")}
            className="absolute right-0 top-full z-30 mt-2 w-[276px] max-w-[calc(100vw-2rem)] rounded-[10px] border border-line bg-paper p-1.5 shadow-ink-lg"
          >
            <p className="px-2 pb-1 pt-0.5 text-xs font-medium text-muted">
              {t("Starter diagrams")}
            </p>
            <div className="space-y-0.5">
              {DIAGRAM_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onInsertTemplate(tpl.id);
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-[7px] px-2.5 py-2 text-left transition-colors hover:bg-sunken"
                >
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[6px] border border-line bg-sunken/60 text-ink/85">
                    <TemplateIcon id={tpl.id} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium leading-snug text-ink">
                      {t(tpl.title)}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">
                      {t(tpl.description)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
