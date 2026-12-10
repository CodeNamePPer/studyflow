"use client";

import { useEffect, useState } from "react";
import { CheckSquare, PanelLeftClose, PanelLeftOpen, Shapes, X } from "lucide-react";
import {
  SHAPE_CATALOG,
  type ShapeCatalogItem,
  type ShapeCategory,
} from "@/lib/diagram/palette";
import { useIsDesktop } from "@/lib/hooks";
import { useT } from "@/lib/i18n/useT";

export const SHAPE_DRAG_MIME = "application/x-studyflow-shape";

export interface ShapeDockProps {
  activeShapeId?: ShapeCatalogItem["id"] | null;
  onSelectShape: (item: ShapeCatalogItem) => void;
  onInsertTask: () => void;
}

const DOCK_SECTIONS: readonly { id: ShapeCategory; label: string }[] = [
  { id: "flowchart", label: "Flowchart" },
  { id: "system", label: "System and data" },
  { id: "structure", label: "Structure" },
];

/** Crisp 18x14 architectural SVG mini-glyph for each diagram shape, frame, or text label. */
export function ShapeGlyph({
  id,
  className = "h-[14px] w-[18px]",
}: {
  id: ShapeCatalogItem["id"];
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 18"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {id === "rect" && <rect x="2.5" y="3" width="19" height="12" rx="1" />}
      {id === "rounded" && <rect x="2.5" y="3" width="19" height="12" rx="4" />}
      {id === "diamond" && <polygon points="12,1.5 22,9 12,16.5 2,9" />}
      {id === "stadium" && <rect x="2.5" y="3.5" width="19" height="11" rx="5.5" />}
      {id === "parallelogram" && <polygon points="5.5,3 22,3 18.5,15 2,15" />}
      {id === "document" && (
        <path d="M3 2.5 H21 V13.2 Q16.5 10.8 12 13.2 Q7.5 15.6 3 13.2 Z" />
      )}
      {id === "circle" && <circle cx="12" cy="9" r="6.5" />}
      {id === "cylinder" && (
        <>
          <ellipse cx="12" cy="4.5" rx="7.5" ry="2.4" />
          <path d="M4.5 4.5 V13.4 C4.5 14.8 7.9 15.9 12 15.9 C16.1 15.9 19.5 14.8 19.5 13.4 V4.5" />
        </>
      )}
      {id === "cloud" && (
        <path d="M7 14.6 H17.4 A3.4 3.4 0 0 0 18 7.9 A4.9 4.9 0 0 0 8.5 6.3 A3.6 3.6 0 0 0 7 14.6 Z" />
      )}
      {id === "hexagon" && <polygon points="6.5,2.5 17.5,2.5 22,9 17.5,15.5 6.5,15.5 2,9" />}
      {id === "sticky" && (
        <>
          <path d="M3.5 2.5 H20.5 V11.5 L16 15.5 H3.5 Z" />
          <path d="M16 15.5 V11.5 H20.5" />
        </>
      )}
      {id === "group" && (
        <>
          <rect x="2.5" y="2.5" width="19" height="13" rx="2.5" strokeDasharray="3 2" />
          <line x1="5.5" y1="6" x2="11" y2="6" />
        </>
      )}
      {id === "text" && <path d="M5 4 H19 M12 4 V14.5 M9 14.5 H15" />}
    </svg>
  );
}

function startShapeDrag(e: React.DragEvent, item: ShapeCatalogItem) {
  e.dataTransfer.setData(SHAPE_DRAG_MIME, JSON.stringify(item));
  e.dataTransfer.effectAllowed = "copy";
}

export function ShapeDock({ activeShapeId, onSelectShape, onInsertTask }: ShapeDockProps) {
  const t = useT();
  const isDesktop = useIsDesktop();
  const [expanded, setExpanded] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  if (!isDesktop) {
    return (
      <>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-expanded={sheetOpen}
          aria-label={t("Open shape palette")}
          className="absolute bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-3 z-20 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-paper px-3.5 text-sm font-medium text-ink shadow-ink transition-colors active:bg-sunken"
        >
          <Shapes size={16} strokeWidth={1.8} />
          <span>{t("Shapes")}</span>
        </button>

        {sheetOpen && (
          <div className="fixed inset-0 z-40 flex flex-col justify-end">
            <button
              type="button"
              aria-label={t("Close shape palette")}
              onClick={() => setSheetOpen(false)}
              className="absolute inset-0 bg-ink/25 backdrop-blur-[1px]"
            />
            <div
              role="dialog"
              aria-label={t("Shapes")}
              className="relative z-10 flex max-h-[76dvh] flex-col overflow-hidden rounded-t-[14px] border-t border-line bg-paper shadow-ink-lg"
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold text-ink">{t("Insert on canvas")}</h2>
                  <p className="text-xs text-muted">{t("Tap any item to add it at the center")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label={t("Close")}
                  className="grid h-11 w-11 place-items-center rounded-[8px] text-muted transition-colors hover:bg-sunken hover:text-ink"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="sidebar-scroll flex-1 space-y-4 overflow-y-auto px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-3">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted">{t("Tasks")}</p>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertTask();
                      setSheetOpen(false);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[8px] border border-line bg-paper px-3 py-2.5 text-left text-sm font-medium text-ink transition-colors active:bg-sunken"
                  >
                    <CheckSquare size={16} strokeWidth={1.8} className="text-muted" />
                    <span>{t("Task card")}</span>
                  </button>
                </div>

                {DOCK_SECTIONS.map((section) => {
                  const items = SHAPE_CATALOG.filter((item) => item.category === section.id);
                  return (
                    <div key={section.id} className="space-y-2">
                      <p className="text-xs font-medium text-muted">{t(section.label)}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {items.map((item) => {
                          const isActive = activeShapeId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() => {
                                onSelectShape(item);
                                setSheetOpen(false);
                              }}
                              className={`flex min-h-[56px] flex-col items-center justify-center gap-1.5 rounded-[8px] border px-2 py-2.5 text-center text-xs font-medium text-ink transition-colors active:bg-sunken ${
                                isActive
                                  ? "border-focus bg-sunken ring-1 ring-inset ring-focus/30"
                                  : "border-line/85 bg-paper"
                              }`}
                            >
                              <ShapeGlyph id={item.id} className="h-[16px] w-[20px] text-ink/85" />
                              <span className="line-clamp-1">{t(item.label)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <aside
      aria-label={t("Shape palette")}
      className={`absolute left-3 top-3 z-20 flex max-h-[calc(100%-9.5rem)] flex-col overflow-hidden rounded-[10px] border border-line bg-paper shadow-ink transition-[width] duration-150 ${
        expanded ? "w-[228px]" : "w-[48px]"
      }`}
    >
      {/* Header / Expand toggle */}
      <div
        className={`flex items-center border-b border-line/80 ${
          expanded ? "justify-between px-3 py-2" : "justify-center p-1"
        }`}
      >
        {expanded && (
          <span className="text-[13px] font-semibold tracking-tight text-ink">
            {t("Shapes")}
          </span>
        )}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? t("Collapse shape palette") : t("Expand shape palette")}
          title={expanded ? t("Collapse shape palette") : t("Expand shape palette")}
          className="grid h-9 w-9 place-items-center rounded-[7px] text-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          {expanded ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
        </button>
      </div>

      {!expanded ? (
        <div className="sidebar-scroll flex flex-col items-center gap-0.5 overflow-y-auto p-1">
          <button
            type="button"
            onClick={onInsertTask}
            aria-label={t("Task card")}
            title={t("Task card")}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[7px] text-ink/80 transition-colors hover:bg-sunken hover:text-ink"
          >
            <CheckSquare size={16} strokeWidth={1.75} />
          </button>

          <div className="my-1 h-px w-6 shrink-0 bg-line" role="separator" />

          {SHAPE_CATALOG.map((item, idx) => {
            const prevCategory = idx > 0 ? SHAPE_CATALOG[idx - 1].category : item.category;
            const isActive = activeShapeId === item.id;
            return (
              <div key={item.id} className="flex w-full flex-col items-center">
                {idx > 0 && prevCategory !== item.category && (
                  <div className="my-1 h-px w-6 shrink-0 bg-line/80" role="separator" />
                )}
                <button
                  type="button"
                  draggable
                  aria-pressed={isActive}
                  onDragStart={(e) => startShapeDrag(e, item)}
                  onClick={() => onSelectShape(item)}
                  aria-label={t(item.label)}
                  title={t(item.label)}
                  className={`grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-[7px] transition-colors ${
                    isActive
                      ? "bg-sunken text-focus ring-1 ring-inset ring-focus/40"
                      : "text-ink/80 hover:bg-sunken hover:text-ink"
                  }`}
                >
                  <ShapeGlyph id={item.id} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="sidebar-scroll flex-1 space-y-3.5 overflow-y-auto p-2.5">
          {/* Tasks group */}
          <div className="space-y-1.5">
            <p className="px-0.5 text-[11.5px] font-medium text-muted">{t("Tasks")}</p>
            <button
              type="button"
              onClick={onInsertTask}
              className="flex w-full items-center gap-2 rounded-[7px] border border-line/85 bg-paper px-2.5 py-2 text-left text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30 hover:bg-sunken/70"
            >
              <CheckSquare size={15} strokeWidth={1.8} className="shrink-0 text-muted" />
              <span>{t("Task card")}</span>
            </button>
          </div>

          {DOCK_SECTIONS.map((section) => {
            const items = SHAPE_CATALOG.filter((item) => item.category === section.id);
            return (
              <div key={section.id} className="space-y-1.5">
                <p className="px-0.5 text-[11.5px] font-medium text-muted">{t(section.label)}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {items.map((item) => {
                    const isActive = activeShapeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        draggable
                        aria-pressed={isActive}
                        onDragStart={(e) => startShapeDrag(e, item)}
                        onClick={() => onSelectShape(item)}
                        title={t(item.label)}
                        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[7px] border px-2 py-2 text-center text-[11.5px] font-medium transition-colors ${
                          isActive
                            ? "border-focus bg-sunken text-ink ring-1 ring-inset ring-focus/30"
                            : "border-line/80 bg-paper text-ink/90 hover:border-ink/30 hover:bg-sunken/70 hover:text-ink"
                        }`}
                      >
                        <ShapeGlyph id={item.id} />
                        <span className="line-clamp-1 w-full leading-tight">{t(item.label)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <p className="border-t border-line/80 pt-2 text-center text-[11px] text-muted">
            {t("Pick a shape, then drag to draw")}
          </p>
        </div>
      )}
    </aside>
  );
}
