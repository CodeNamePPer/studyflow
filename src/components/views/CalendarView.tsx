"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { TimeGrid } from "@/components/calendar/TimeGrid";
import type { WorkspaceApi } from "@/components/tree/Workspace";
import { useIsMobile } from "@/lib/hooks";
import { addDays, formatDate, parseDate, startOfWeek, toDateStr } from "@/lib/time";
import { useSettings } from "@/store/useSettings";
import { plural, useT } from "@/lib/i18n/useT";

/** One project's calendar: a week (3 days on phones) of its tasks. The shared calendar is /calendar. */
export function CalendarView({ api }: { api: WorkspaceApi }) {
  const t = useT();
  const { nodes, blocked, open, addTask } = api;
  const isMobile = useIsMobile();
  const { weekStartsOn, set: setSettings } = useSettings();

  const days = isMobile ? 3 : 7;
  const [anchor, setAnchor] = useState(() => new Date());
  const start = days === 7 ? startOfWeek(anchor, weekStartsOn) : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const startKey = toDateStr(start);
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => toDateStr(addDays(parseDate(startKey), i))), [startKey, days]);
  const undated = nodes.filter((n) => n.kind === "task" && !n.date && n.status !== "done").length;

  const shift = (dir: 1 | -1) => setAnchor((a) => addDays(a, dir * days));
  const rangeLabel = `${formatDate(dates[0], { day: "numeric", month: "short" })} – ${formatDate(dates[dates.length - 1], {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;

  return (
    <div className="absolute inset-0 flex flex-col bg-paper pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] text-ink lg:pb-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 sm:px-4">
        <button
          type="button"
          onClick={() => setAnchor(new Date())}
          className="rounded-md border border-line px-3 py-1 text-sm font-medium shadow-ink-sm hover:bg-ink/5"
        >
          {t("Today")}
        </button>
        <button type="button" aria-label={t("Previous")} onClick={() => shift(-1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-ink/5">
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
        <button type="button" aria-label={t("Next")} onClick={() => shift(1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-ink/5">
          <ChevronRight size={20} strokeWidth={2} />
        </button>
        <h2 className="font-sfx text-xl  sm:text-2xl">{rangeLabel}</h2>
        {undated > 0 && (
          <button type="button" onClick={() => setSettings({ view: "list" })} className="ml-auto text-xs font-medium text-muted underline underline-offset-2 hover:text-ink">
            {plural(t, undated, "{n} task without a date", "{n} tasks without a date")}
          </button>
        )}
      </div>
      <TimeGrid dates={dates} tasks={nodes} blocked={blocked} onOpen={open} onCreate={(patch) => void addTask({ patch })} />
    </div>
  );
}
