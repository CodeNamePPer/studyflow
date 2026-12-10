"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, CalendarDays, Filter, ListChecks, Maximize, Network, NotebookPen, PanelLeft, PanelLeftOpen, Plus, Search, Settings2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { TaskStatus, Universe } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/types";
import type { ViewId } from "@/store/useSettings";
import { useUI } from "@/store/useUI";
import { Icon } from "@/lib/icons";
import { useT, type T } from "@/lib/i18n/useT";

export type StatusFilter = "all" | TaskStatus;

const FILTERS: StatusFilter[] = ["all", "todo", "doing", "done"];
const filterLabel = (f: StatusFilter, t: T) => (f === "all" ? t("All tasks") : t(STATUS_LABEL[f]));

const VIEWS: { id: ViewId; label: string; Icon: typeof Network }[] = [
  { id: "tree", label: "Plan", Icon: Network },
  { id: "list", label: "List", Icon: ListChecks },
  { id: "calendar", label: "Calendar", Icon: CalendarDays },
];

export interface ToolbarProps {
  universe: Universe;
  progress: { done: number; total: number };
  view: ViewId;
  onView: (v: ViewId) => void;
  search: string;
  onSearch: (q: string) => void;
  onSearchSubmit: () => void;
  filter: StatusFilter;
  onFilter: (f: StatusFilter) => void;
  onAdd: () => void;
  onFit: () => void;
  onEditUniverse: () => void;
  onSettings: () => void;
}

function ViewTabs({ view, onView }: Pick<ToolbarProps, "view" | "onView">) {
  const t = useT();
  return (
    <div role="tablist" aria-label={t("View")} className="flex rounded-lg border border-line bg-paper p-0.5">
      {VIEWS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={view === id}
          title={t(label)}
          onClick={() => onView(id)}
          className="relative flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-sm font-medium sm:px-2.5"
        >
          {view === id && (
            <motion.span
              layoutId="view-pill"
              className="absolute inset-0 rounded-md bg-sunken"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
          <Icon size={16} strokeWidth={2} className={`relative ${view === id ? "" : "text-muted"}`} />
          <span className={`relative hidden md:inline ${view === id ? "" : "text-muted"}`}>{t(label)}</span>
        </button>
      ))}
    </div>
  );
}

function ProgressChip({ progress }: Pick<ToolbarProps, "progress">) {
  const t = useT();
  if (!progress.total) return null;
  const pct = Math.round((progress.done / progress.total) * 100);
  return (
    <div className="hidden items-center gap-2 xl:flex" title={t("{done} of {total} tasks done", { done: progress.done, total: progress.total })}>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-sunken">
        <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-semibold tabular-nums">
        {progress.done}/{progress.total}
      </span>
    </div>
  );
}

function SearchBox({
  search,
  onSearch,
  onSearchSubmit,
  autoFocus,
}: Pick<ToolbarProps, "search" | "onSearch" | "onSearchSubmit"> & { autoFocus?: boolean }) {
  const t = useT();
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearchSubmit();
      }}
      className="flex h-9 items-center gap-1.5 rounded-md border border-line bg-paper px-2.5"
    >
      <Search size={15} strokeWidth={2} className="shrink-0 text-muted" />
      <input
        autoFocus={autoFocus}
        aria-label={t("Search tasks")}
        placeholder={t("Find a task")}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        className="w-full min-w-0 bg-transparent text-sm font-medium outline-none lg:w-24 xl:w-36"
      />
      {search && (
        <button type="button" aria-label={t("Clear search")} onClick={() => onSearch("")}>
          <X size={16} strokeWidth={2} />
        </button>
      )}
    </form>
  );
}

function FilterSelect({ filter, onFilter }: Pick<ToolbarProps, "filter" | "onFilter">) {
  const t = useT();
  return (
    <label title={t("Filter by status")} className="flex h-9 max-w-[116px] items-center gap-1.5 rounded-md border border-line bg-paper pl-2 pr-1 xl:max-w-none">
      <Filter size={15} strokeWidth={2} className="shrink-0 text-muted" />
      <span className="sr-only">{t("Show")}</span>
      <select
        value={filter}
        onChange={(e) => onFilter(e.target.value as StatusFilter)}
        className="h-full min-w-0 bg-transparent pr-1 text-sm font-medium outline-none"
      >
        {FILTERS.map((f) => (
          <option key={f} value={f}>
            {filterLabel(f, t)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TopBar(props: ToolbarProps) {
  const t = useT();
  const { universe, view, onAdd, onFit, onEditUniverse, onSettings, progress } = props;
  const sidebarMode = useUI((s) => s.sidebarMode);
  const setSidebarMode = useUI((s) => s.setSidebarMode);
  const setMobileSidebar = useUI((s) => s.setMobileSidebar);
  return (
    <header className="pt-safe relative z-20 shrink-0 border-b border-line bg-paper text-ink">
      <div className="flex h-14 items-center gap-1.5 px-2 sm:gap-3 sm:px-4">
      <button
        type="button"
        onClick={() => setMobileSidebar(true)}
        aria-label={t("Open sidebar")}
        title={t("Open sidebar")}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink lg:hidden"
      >
        <PanelLeft size={19} strokeWidth={2} />
      </button>
      {sidebarMode === "closed" && (
        <button
          type="button"
          onClick={() => setSidebarMode("open")}
          aria-label={t("Open sidebar")}
          title={t("Open sidebar")}
          className="hidden h-9 w-9 shrink-0 place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink lg:grid"
        >
          <PanelLeftOpen size={19} strokeWidth={2} />
        </button>
      )}
      <Link href="/projects" aria-label={t("Back to projects")} className="grid h-9 w-9 shrink-0 place-items-center rounded-md hover:bg-ink/5 lg:hidden">
        <ArrowLeft size={20} strokeWidth={2} />
      </Link>
      <button
        type="button"
        onClick={onEditUniverse}
        title={t("Edit project")}
        className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-ink/5"
      >
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: universe.color }} />
        <Icon name={universe.icon} size={18} className="shrink-0 text-muted" />
        <h1 className="truncate text-base font-semibold sm:text-lg">{universe.name}</h1>
      </button>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 xl:gap-2">
        <Link
          href={`/notes?space=${universe.id}`}
          title={t("Notes")}
          aria-label={t("Notes of {name}", { name: universe.name })}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-ink/5 hover:text-ink"
        >
          <NotebookPen size={17} strokeWidth={2} />
          <span className="hidden whitespace-nowrap xl:inline">{t("Notes")}</span>
        </Link>
        <ViewTabs {...props} />
        <div className="hidden items-center gap-1.5 lg:flex xl:gap-2">
          {view !== "calendar" && <SearchBox {...props} />}
          {view !== "calendar" && <FilterSelect {...props} />}
          {view === "tree" && (
            <Button size="icon" onClick={onFit} aria-label={t("Fit whole tree on screen")} title={t("Fit to screen")}>
              <Maximize size={18} strokeWidth={2} />
            </Button>
          )}
          <Button variant="primary" onClick={onAdd} className="whitespace-nowrap px-2.5 xl:px-3.5">
            <Plus size={18} strokeWidth={2} />
            {t("Add task")}
          </Button>
        </div>
        <ProgressChip progress={progress} />
        <Button size="icon" variant="ghost" onClick={onSettings} aria-label={t("Settings")} title={t("Settings")} className="lg:hidden">
          <Settings2 size={20} strokeWidth={2} />
        </Button>
      </div>
      </div>
    </header>
  );
}

/** Phone & tablet: the tools move to a thumb-reachable bar at the bottom. */
export function BottomBar(props: ToolbarProps) {
  const t = useT();
  const [tool, setTool] = useState<"none" | "search" | "filter">("none");
  const showFinders = props.view !== "calendar";
  return (
    <div className="pb-safe absolute inset-x-0 bottom-0 z-20 border-t border-line bg-paper px-3 pt-2 text-ink lg:hidden">
      {showFinders && tool === "search" && (
        <div className="mb-2">
          <SearchBox {...props} autoFocus />
        </div>
      )}
      {showFinders && tool === "filter" && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => props.onFilter(f)}
              className={`rounded-full border border-line px-3 py-1 text-xs font-medium ${
                props.filter === f ? "bg-ink text-paper" : "bg-paper"
              }`}
            >
              {filterLabel(f, t)}
            </button>
          ))}
        </div>
      )}
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
        {showFinders && (
          <>
            <Button
              size="icon"
              aria-label={t("Search tasks")}
              variant={tool === "search" ? "done" : "paper"}
              onClick={() => setTool(tool === "search" ? "none" : "search")}
            >
              <Search size={18} strokeWidth={2} />
            </Button>
            <Button
              size="icon"
              aria-label={t("Filter by status")}
              variant={tool === "filter" || props.filter !== "all" ? "done" : "paper"}
              onClick={() => setTool(tool === "filter" ? "none" : "filter")}
            >
              <Filter size={18} strokeWidth={2} />
            </Button>
          </>
        )}
        {props.view === "tree" && (
          <Button size="icon" aria-label={t("Fit whole tree on screen")} onClick={props.onFit}>
            <Maximize size={18} strokeWidth={2} />
          </Button>
        )}
        <Button variant="primary" className="flex-1 justify-center" onClick={props.onAdd}>
          <Plus size={18} strokeWidth={2} /> {t("Add task")}
        </Button>
      </div>
    </div>
  );
}
