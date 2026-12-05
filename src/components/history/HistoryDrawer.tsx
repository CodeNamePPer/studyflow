"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, History, RotateCcw, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { filterHistoryEntries, type HistoryAction, type HistoryEntry, type HistoryFilter } from "@/lib/history";
import { useIsDesktop, useNow } from "@/lib/hooks";
import { useT } from "@/lib/i18n/useT";
import { addDays, toDateStr } from "@/lib/time";
import { useSettings } from "@/store/useSettings";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { dayGroupLabel, dayKeyFromIso, SESSION_GAP_MS } from "./format";
import { entityTypesForGroup, HistoryFilters, type EntityGroupId } from "./HistoryFilters";
import { HistoryTimelineItem } from "./HistoryTimelineItem";
import { RevertConfirmModal } from "./RevertConfirmModal";

const PAGE_SIZE = 40;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface TimelineDayGroup {
  dayKey: string;
  entries: { entry: HistoryEntry; sessionBreakBefore: boolean }[];
}

function SkeletonList() {
  return (
    <div className="space-y-4 px-4 py-4" aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex gap-3">
          <div className="flex w-4 shrink-0 flex-col items-center pt-1.5">
            <span className="h-2 w-2 rounded-full bg-ink/15" />
            {i < 3 && <span className="mt-1.5 w-px flex-1 bg-line" />}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="h-4 w-3/5 animate-pulse rounded bg-ink/8" />
              <div className="h-3 w-12 animate-pulse rounded bg-ink/8" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-4 w-14 animate-pulse rounded-full bg-ink/8" />
              <div className="h-4 w-12 animate-pulse rounded-full bg-ink/8" />
            </div>
            <div className="h-11 w-full animate-pulse rounded-[6px] bg-ink/8" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Slide-over History & Rollback drawer (desktop/tablet) / bottom sheet (mobile).
 * Mounted once inside AppShell.tsx.
 */
export function HistoryDrawer() {
  const t = useT();
  const isMobile = !useIsDesktop();
  const nowMs = useNow();
  const studentMode = useSettings((s) => s.studentMode);

  const open = useUI((s) => s.historyOpen);
  const scope = useUI((s) => s.historyEntityFilter);
  const closeHistory = useUI((s) => s.closeHistory);
  const clearScope = useUI((s) => s.clearHistoryEntityFilter);

  const history = useUniverseStore((s) => s.history);
  const historyLoading = useUniverseStore((s) => s.historyLoading);
  const loadHistory = useUniverseStore((s) => s.loadHistory);
  const nodes = useUniverseStore((s) => s.nodes);
  const notes = useUniverseStore((s) => s.notes);
  const universes = useUniverseStore((s) => s.universes);
  const semesters = useUniverseStore((s) => s.semesters);
  const events = useUniverseStore((s) => s.events);

  const [query, setQuery] = useState("");
  const [entityGroup, setEntityGroup] = useState<EntityGroupId>("all");
  const [actionFilter, setActionFilter] = useState<HistoryAction | "all">("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loadError, setLoadError] = useState(false);
  const [revertEntry, setRevertEntry] = useState<HistoryEntry | null>(null);

  const drawerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  // If studentMode turns off while "schedule" is selected, fall back to "all"
  const effectiveEntityGroup: EntityGroupId = !studentMode && entityGroup === "schedule" ? "all" : entityGroup;

  const filterKey = `${query}|${effectiveEntityGroup}|${actionFilter}|${scope?.entityId ?? ""}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setVisibleCount(PAGE_SIZE);
  }
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setVisibleCount(PAGE_SIZE);
      setLoadError(false);
    } else {
      setRevertEntry(null);
    }
  }

  const refreshHistory = useCallback(async () => {
    setLoadError(false);
    try {
      await loadHistory();
    } catch {
      setLoadError(true);
    }
  }, [loadHistory]);

  // Capture trigger focus, load fresh history on open, restore focus on close
  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      void loadHistory().catch(() => setLoadError(true));
      const frame = requestAnimationFrame(() => {
        searchRef.current?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }
    const prev = triggerRef.current;
    triggerRef.current = null;
    if (prev && prev.isConnected) {
      prev.focus();
    }
  }, [open, loadHistory]);

  // Keyboard handling: Escape (yields when RevertConfirmModal is open) + Tab focus trap
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (revertEntry) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeHistory();
        return;
      }
      if (e.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!drawerRef.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, revertEntry, closeHistory]);

  const scopeTitle = useMemo(() => {
    if (!scope) return "";
    if (scope.title) return scope.title;
    switch (scope.entityType) {
      case "task":
        return nodes[scope.entityId]?.title ?? "";
      case "note":
        return notes[scope.entityId]?.title ?? "";
      case "universe":
        return universes[scope.entityId]?.name ?? "";
      case "semester":
        return semesters[scope.entityId]?.name ?? "";
      case "event":
        return events[scope.entityId]?.title ?? "";
    }
  }, [scope, nodes, notes, universes, semesters, events]);

  const activeFilter: HistoryFilter = useMemo(() => {
    const f: HistoryFilter = {};
    if (scope) {
      f.entityTypes = [scope.entityType];
      f.entityId = scope.entityId;
    } else {
      const types = entityTypesForGroup(effectiveEntityGroup);
      if (types) f.entityTypes = types;
    }
    if (actionFilter !== "all") {
      f.actions = [actionFilter];
    }
    if (query.trim()) {
      f.query = query.trim();
    }
    return f;
  }, [scope, effectiveEntityGroup, actionFilter, query]);

  const filtered = useMemo(() => filterHistoryEntries(history, activeFilter), [history, activeFilter]);
  const paginated = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const remaining = filtered.length - paginated.length;

  const hasActiveFilters = Boolean(query.trim() || actionFilter !== "all" || (!scope && effectiveEntityGroup !== "all"));

  const resetFilters = () => {
    setQuery("");
    setEntityGroup("all");
    setActionFilter("all");
  };

  const { todayKey, yesterdayKey } = useMemo(() => {
    const base = nowMs ? new Date(nowMs) : new Date();
    return {
      todayKey: toDateStr(base),
      yesterdayKey: toDateStr(addDays(base, -1)),
    };
  }, [nowMs]);

  const dayGroups = useMemo<TimelineDayGroup[]>(() => {
    const groups: TimelineDayGroup[] = [];
    for (const entry of paginated) {
      const dayKey = dayKeyFromIso(entry.timestamp);
      let current = groups[groups.length - 1];
      if (!current || current.dayKey !== dayKey) {
        current = { dayKey, entries: [] };
        groups.push(current);
      }
      const prev = current.entries[current.entries.length - 1];
      let sessionBreakBefore = false;
      if (prev) {
        const prevMs = new Date(prev.entry.timestamp).getTime();
        const curMs = new Date(entry.timestamp).getTime();
        if (!Number.isNaN(prevMs) && !Number.isNaN(curMs) && prevMs - curMs >= SESSION_GAP_MS) {
          sessionBreakBefore = true;
        }
      }
      current.entries.push({ entry, sessionBreakBefore });
    }
    return groups;
  }, [paginated]);

  const shellClass = isMobile
    ? "fixed inset-x-0 bottom-0 z-50 flex h-[88dvh] flex-col rounded-t-2xl border-t border-line bg-paper text-ink shadow-ink-lg"
    : "fixed inset-y-0 right-0 z-50 flex w-[440px] max-w-full flex-col border-l border-line bg-paper text-ink shadow-ink-lg lg:w-[500px]";

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="history-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              onMouseDown={() => !revertEntry && closeHistory()}
              className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1.5px]"
            />

            <motion.div
              key="history-drawer"
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label={t("History")}
              initial={isMobile ? { y: "100%" } : { x: 24, opacity: 0 }}
              animate={isMobile ? { y: 0 } : { x: 0, opacity: 1 }}
              exit={isMobile ? { y: "100%" } : { x: 24, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className={shellClass}
            >
              {isMobile && <div aria-hidden className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-ink/30" />}

              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3">
                <div className="flex min-w-0 items-center gap-2">
                  <History size={18} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
                  <h2 className="truncate text-lg font-semibold leading-6 text-ink">{t("History")}</h2>
                  {filtered.length > 0 && (
                    <span className="tabular rounded-full bg-sunken px-2 py-0.5 text-xs font-medium text-muted">
                      {filtered.length}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeHistory}
                  aria-label={t("Close")}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  <X size={20} strokeWidth={2} />
                </button>
              </div>

              {/* Sticky Filter & Search */}
              <HistoryFilters
                searchRef={searchRef}
                query={query}
                onQueryChange={setQuery}
                entityGroup={effectiveEntityGroup}
                onEntityGroupChange={setEntityGroup}
                actionFilter={actionFilter}
                onActionFilterChange={setActionFilter}
                scope={scope}
                scopeTitle={scopeTitle}
                onClearScope={clearScope}
                hasActiveFilters={hasActiveFilters}
                onResetFilters={resetFilters}
              />

              {/* Timeline content */}
              <div className="min-h-0 flex-1 overflow-y-auto">
                {loadError && (
                  <div
                    role="alert"
                    className="mx-4 mt-3 flex items-center gap-2 border-l-[3px] border-danger bg-danger/10 px-3 py-2 text-xs text-ink"
                  >
                    <AlertCircle size={15} strokeWidth={2} className="shrink-0 text-danger" aria-hidden />
                    <span className="min-w-0 flex-1">{t("Couldn’t load history.")}</span>
                    <button
                      type="button"
                      onClick={() => void refreshHistory()}
                      className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 font-medium text-ink transition-colors hover:bg-paper"
                    >
                      <RotateCcw size={12} strokeWidth={2} aria-hidden />
                      {t("Retry")}
                    </button>
                  </div>
                )}

                {historyLoading && history.length === 0 ? (
                  <SkeletonList />
                ) : filtered.length === 0 ? (
                  <div className="px-6 py-14 text-center">
                    {hasActiveFilters || scope ? (
                      <div className="space-y-3">
                        <p className="text-sm text-muted">{t("No history matches your filters.")}</p>
                        <div className="flex flex-wrap justify-center gap-2">
                          {hasActiveFilters && (
                            <Button size="sm" variant="paper" onClick={resetFilters}>
                              {t("Clear filters")}
                            </Button>
                          )}
                          {scope && (
                            <Button size="sm" variant="ghost" onClick={clearScope}>
                              {t("Show all")}
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="mx-auto max-w-xs text-sm leading-relaxed text-muted">
                        {t("Changes to your tasks, notes, and spaces will appear here for 30 days.")}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="pb-4">
                    {dayGroups.map((group) => (
                      <section key={group.dayKey} aria-label={dayGroupLabel(group.dayKey, todayKey, yesterdayKey, t)}>
                        <h3 className="sticky top-0 z-20 border-b border-line/70 bg-paper/95 px-4 py-2 text-[13px] font-semibold text-ink backdrop-blur">
                          {dayGroupLabel(group.dayKey, todayKey, yesterdayKey, t)}
                        </h3>
                        <ul>
                          {group.entries.map(({ entry, sessionBreakBefore }, idx) => (
                            <Fragment key={entry.id}>
                              {sessionBreakBefore && (
                                <li aria-hidden className="flex items-stretch gap-3 px-4">
                                  <div className="flex w-4 shrink-0 justify-center">
                                    <span className="h-full border-l border-dashed border-line" />
                                  </div>
                                  <div className="flex min-w-0 flex-1 items-center gap-2 py-1.5">
                                    <span className="h-px flex-1 bg-line/70" />
                                    <span className="text-[11px] text-muted">{t("Earlier")}</span>
                                    <span className="h-px flex-1 bg-line/70" />
                                  </div>
                                </li>
                              )}
                              <HistoryTimelineItem
                                entry={entry}
                                nowMs={nowMs ?? 0}
                                isFirstInDay={idx === 0}
                                isLastInDay={idx === group.entries.length - 1}
                                onSelectRevert={setRevertEntry}
                              />
                            </Fragment>
                          ))}
                        </ul>
                      </section>
                    ))}

                    {remaining > 0 && (
                      <div className="px-4 pt-3 text-center">
                        <Button
                          size="sm"
                          variant="paper"
                          onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                        >
                          {t("Show {n} more", { n: Math.min(PAGE_SIZE, remaining) })}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Subtle retention footer */}
              <div className="pb-safe flex items-center justify-between border-t border-line px-4 pt-2.5 text-xs text-muted">
                <span>{t("Kept for 30 days")}</span>
                {history.length > 0 && (
                  <span className="tabular">{t("{n} saved", { n: history.length })}</span>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <RevertConfirmModal entry={revertEntry} onClose={() => setRevertEntry(null)} />
    </>
  );
}
