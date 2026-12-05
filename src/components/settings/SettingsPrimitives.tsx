"use client";

import { motion, useReducedMotion } from "motion/react";
import { Database, Palette, Plug, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import type { CardShape } from "@/lib/types";
import { useSettings, type CanvasBg } from "@/store/useSettings";
import type { SettingsTab } from "@/store/useUI";
import { useT } from "@/lib/i18n/useT";

const TAB_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export const SETTINGS_TABS: { id: SettingsTab; label: string; Icon: LucideIcon }[] = [
  { id: "look", label: "Appearance", Icon: Palette },
  { id: "tasks", label: "Tasks", Icon: SlidersHorizontal },
  { id: "connections", label: "Connections", Icon: Plug },
  { id: "data", label: "Data", Icon: Database },
];

/** Pinned underline tabs for the Settings modal subheader, with Left/Right keyboard navigation. */
export function SettingsTabs({
  activeTab,
  onSelect,
  hasActiveConnection = false,
}: {
  activeTab: SettingsTab;
  onSelect: (tab: SettingsTab) => void;
  hasActiveConnection?: boolean;
}) {
  const t = useT();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const prefersReduced = useReducedMotion();
  const motionOff = useSettings((s) => s.motion === "off");
  const noMotion = motionOff || prefersReduced;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = SETTINGS_TABS.findIndex((tab) => tab.id === activeTab);
    if (idx === -1) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % SETTINGS_TABS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = SETTINGS_TABS.length - 1;
    if (next === -1) return;
    e.preventDefault();
    onSelect(SETTINGS_TABS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={t("Settings sections")}
      onKeyDown={onKeyDown}
      className="sidebar-scroll flex items-center gap-1 overflow-x-auto px-4 sm:px-5"
    >
      {SETTINGS_TABS.map(({ id, label, Icon }, i) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`settings-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`settings-panel-${id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(id)}
            className={`relative flex shrink-0 items-center gap-1.5 px-2.5 py-2.5 text-[13.5px] transition-colors duration-150 focus-visible:outline-offset-[-2px] ${
              active ? "font-medium text-ink" : "text-muted hover:text-ink"
            }`}
          >
            <Icon size={15} strokeWidth={active ? 2.1 : 1.85} className="shrink-0" aria-hidden="true" />
            <span>{t(label)}</span>
            {id === "connections" && hasActiveConnection && (
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
            )}
            {active &&
              (noMotion ? (
                <span className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-ink" />
              ) : (
                <motion.span
                  layoutId="settings-tab-line"
                  className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-ink"
                  transition={{ duration: 0.22, ease: TAB_EASE }}
                />
              ))}
          </button>
        );
      })}
    </div>
  );
}

/** Quiet grouped card container matching TodayView and AccountView. */
export function SettingGroup({
  title,
  tone = "default",
  children,
}: {
  title?: string;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  return (
    <section>
      {title && (
        <h3 className={`mb-1.5 px-1 text-[12.5px] font-medium ${tone === "danger" ? "text-danger" : "text-muted"}`}>
          {title}
        </h3>
      )}
      <div
        className={`divide-y divide-line overflow-hidden rounded-[10px] border bg-paper ${
          tone === "danger" ? "border-danger/30" : "border-line"
        }`}
      >
        {children}
      </div>
    </section>
  );
}

/** Single row inside a SettingGroup. */
export function SettingRow({
  title,
  hint,
  layout = "inline",
  controlId,
  children,
}: {
  title: string;
  hint?: string;
  /** inline = horizontal on sm+ / stacked on mobile; switch = always side-by-side; stack = full-width control below */
  layout?: "inline" | "switch" | "stack";
  controlId?: string;
  children: ReactNode;
}) {
  const containerClass =
    layout === "switch"
      ? "flex items-center justify-between gap-4 px-4 py-3.5"
      : layout === "stack"
        ? "space-y-3 px-4 py-3.5"
        : "flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4";

  return (
    <div className={containerClass}>
      <div className="min-w-0 flex-1">
        {controlId ? (
          <label htmlFor={controlId} className="block cursor-pointer text-[14px] font-medium leading-snug text-ink">
            {title}
          </label>
        ) : (
          <p className="text-[14px] font-medium leading-snug text-ink">{title}</p>
        )}
        {hint && <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{hint}</p>}
      </div>
      <div className={layout === "stack" ? "" : "shrink-0"}>{children}</div>
    </div>
  );
}

/** Live miniature Plan canvas + task card preview reacting immediately to theme, highlighter, shape, and background. */
export function AppearancePreview({ canvasBg, shape }: { canvasBg: CanvasBg; shape: CardShape }) {
  const t = useT();
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-[10px] border border-line">
      <div className="canvas-bg flex items-center justify-center px-4 py-4" data-bg={canvasBg}>
        <div
          className={`shape-${shape} flex w-full max-w-[330px] items-center gap-3 border border-line bg-paper px-3.5 py-2.5 shadow-ink-sm transition-[border-radius] duration-150`}
        >
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium leading-snug text-ink">{t("Review lecture notes")}</p>
            <p className="mt-0.5 flex items-center gap-2 text-[11.5px] text-muted">
              <span className="highlight px-0.5 font-medium text-ink">{t("Today")}</span>
              <span className="tabular">09:30</span>
            </p>
          </div>
          <span className="h-4 w-4 shrink-0 rounded-full border border-line bg-paper" />
        </div>
      </div>
    </div>
  );
}
