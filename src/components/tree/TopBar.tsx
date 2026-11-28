"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, CalendarDays, Filter, ListChecks, Maximize, Network, Plus, Search, Settings2, X } from "lucide-react";
import { useState } from "react";
import { MangaButton } from "@/components/ui/MangaButton";
import type { TaskStatus, Universe } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/types";
import type { ViewId } from "@/store/useSettings";
import { Icon } from "@/lib/icons";

export type StatusFilter = "all" | TaskStatus;

const FILTERS: StatusFilter[] = ["all", "todo", "doing", "done"];
const filterLabel = (f: StatusFilter) => (f === "all" ? "All tasks" : STATUS_LABEL[f]);

const VIEWS: { id: ViewId; label: string; Icon: typeof Network }[] = [
  { id: "tree", label: "Tree", Icon: Network },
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
  return (
    <div role="tablist" aria-label="View" className="flex rounded-lg border-[2.5px] border-ink bg-paper p-0.5">
      {VIEWS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={view === id}
          title={label}
          onClick={() => onView(id)}
          className="relative flex h-8 items-center gap-1.5 rounded-md px-2 text-sm font-bold sm:px-2.5"
        >
          {view === id && (
            <motion.span
              layoutId="view-pill"
              className="absolute inset-0 rounded-md bg-ink"
              transition={{ type: "spring", stiffness: 500, damping: 35 }}
            />
          )}
          <Icon size={16} strokeWidth={2.5} className={`relative ${view === id ? "text-paper" : ""}`} />
          <span className={`relative hidden md:inline ${view === id ? "text-paper" : ""}`}>{label}</span>
        </button>
      ))}
    </div>
  );
}

function ProgressChip({ progress }: Pick<ToolbarProps, "progress">) {
  if (!progress.total) return null;
  const pct = Math.round((progress.done / progress.total) * 100);
  return (
    <div className="hidden items-center gap-2 xl:flex" title={`${progress.done} of ${progress.total} tasks done`}>
      <div className="h-3 w-24 overflow-hidden rounded-full border-2 border-ink bg-paper">
        <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-extrabold tabular-nums">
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
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearchSubmit();
      }}
      className="flex h-10 items-center gap-2 rounded-md border-[2.5px] border-ink bg-paper px-2.5"
    >
      <Search size={16} strokeWidth={2.5} />
      <input
        autoFocus={autoFocus}
        aria-label="Search tasks"
        placeholder="Find a task"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        className="w-full min-w-0 bg-transparent text-sm font-medium outline-none lg:w-36"
      />
      {search && (
        <button type="button" aria-label="Clear search" onClick={() => onSearch("")}>
          <X size={16} strokeWidth={2.5} />
        </button>
      )}
    </form>
  );
}

function FilterSelect({ filter, onFilter }: Pick<ToolbarProps, "filter" | "onFilter">) {
  return (
    <label className="flex h-10 items-center gap-1.5 rounded-md border-[2.5px] border-ink bg-paper pl-2.5 pr-1">
      <Filter size={16} strokeWidth={2.5} />
      <span className="sr-only">Show</span>
      <select
        value={filter}
        onChange={(e) => onFilter(e.target.value as StatusFilter)}
        className="h-full bg-transparent pr-1 text-sm font-bold outline-none"
      >
        {FILTERS.map((f) => (
          <option key={f} value={f}>
            {filterLabel(f)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TopBar(props: ToolbarProps) {
  const { universe, view, onAdd, onFit, onEditUniverse, onSettings, progress } = props;
  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center gap-2 border-b-[3px] border-ink bg-paper px-2 text-ink sm:gap-3 sm:px-4">
      <Link href="/" aria-label="Back to all universes" className="grid h-10 w-10 shrink-0 place-items-center rounded-md hover:bg-ink/5">
        <ArrowLeft size={22} strokeWidth={3} />
      </Link>
      <button
        type="button"
        onClick={onEditUniverse}
        title="Edit universe"
        className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-ink/5"
      >
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-md border-[2.5px] border-ink text-lg"
          style={{ background: universe.color }}
        >
          <Icon name={universe.icon} size={18} className="text-ink" />
        </span>
        <h1 className="hidden truncate font-sfx text-2xl leading-none tracking-wide sm:block sm:text-[28px]">{universe.name}</h1>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <ViewTabs {...props} />
        <div className="hidden items-center gap-2 lg:flex">
          {view !== "calendar" && <SearchBox {...props} />}
          {view !== "calendar" && <FilterSelect {...props} />}
          {view === "tree" && (
            <MangaButton size="icon" onClick={onFit} aria-label="Fit whole tree on screen" title="Fit to screen">
              <Maximize size={18} strokeWidth={2.5} />
            </MangaButton>
          )}
          <MangaButton variant="primary" onClick={onAdd}>
            <Plus size={18} strokeWidth={3} />
            Add task
          </MangaButton>
        </div>
        <ProgressChip progress={progress} />
        <MangaButton size="icon" variant="ghost" onClick={onSettings} aria-label="Settings" title="Settings">
          <Settings2 size={20} strokeWidth={2.5} />
        </MangaButton>
      </div>
    </header>
  );
}

/** Phone & tablet: the tools move to a thumb-reachable bar at the bottom. */
export function BottomBar(props: ToolbarProps) {
  const [tool, setTool] = useState<"none" | "search" | "filter">("none");
  const showFinders = props.view !== "calendar";
  return (
    <div className="pb-safe absolute inset-x-0 bottom-0 z-20 border-t-[3px] border-ink bg-paper px-3 pt-2 text-ink lg:hidden">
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
              className={`rounded-full border-2 border-ink px-3 py-1 text-xs font-bold ${
                props.filter === f ? "bg-ink text-paper" : "bg-paper"
              }`}
            >
              {filterLabel(f)}
            </button>
          ))}
        </div>
      )}
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
        {showFinders && (
          <>
            <MangaButton
              size="icon"
              aria-label="Search tasks"
              variant={tool === "search" ? "done" : "paper"}
              onClick={() => setTool(tool === "search" ? "none" : "search")}
            >
              <Search size={18} strokeWidth={2.5} />
            </MangaButton>
            <MangaButton
              size="icon"
              aria-label="Filter by status"
              variant={tool === "filter" || props.filter !== "all" ? "done" : "paper"}
              onClick={() => setTool(tool === "filter" ? "none" : "filter")}
            >
              <Filter size={18} strokeWidth={2.5} />
            </MangaButton>
          </>
        )}
        {props.view === "tree" && (
          <MangaButton size="icon" aria-label="Fit whole tree on screen" onClick={props.onFit}>
            <Maximize size={18} strokeWidth={2.5} />
          </MangaButton>
        )}
        <MangaButton variant="primary" className="flex-1 justify-center" onClick={props.onAdd}>
          <Plus size={18} strokeWidth={3} /> Add task
        </MangaButton>
      </div>
    </div>
  );
}
