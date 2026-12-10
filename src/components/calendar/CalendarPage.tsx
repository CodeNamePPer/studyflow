"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { NodePanel } from "@/components/panel/NodePanel";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { calendarItems, INBOX_KEY, visibleItems, visibleTasks, type CalendarItem } from "@/lib/calendar";
import { useIsMobile } from "@/lib/hooks";
import { blockedSet } from "@/lib/task-logic";
import { addDays, formatDate, parseDate, startOfWeek, toDateStr } from "@/lib/time";
import type { TaskNode } from "@/lib/types";
import { useSettings, type CalendarViewId } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";
import { Agenda } from "./Agenda";
import { CalendarFilters } from "./CalendarFilters";
import { TimeGrid } from "./TimeGrid";

const VIEWS: { id: Exclude<CalendarViewId, "auto">; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "agenda", label: "Agenda" },
];
const AGENDA_DAYS = 14;

/** Every subject, project and the Inbox in one calendar, with classes and exams. */
export function CalendarPage() {
  const t = useT();
  const router = useRouter();
  const isMobile = useIsMobile();
  const ready = useUniverseStore((s) => s.ready);
  const universes = useUniverseStore((s) => s.universes);
  const nodes = useUniverseStore((s) => s.nodes);
  const edges = useUniverseStore((s) => s.edges);
  const events = useUniverseStore((s) => s.events);
  const semesters = useUniverseStore((s) => s.semesters);
  const { createNode, deleteNodes } = useUniverseStore.getState();
  const { weekStartsOn, lockFlow, studentMode, calendarView, calendarFilters, set } = useSettings();

  const sidebarClosed = useUI((s) => s.sidebarMode === "closed");
  const view = calendarView === "auto" ? (isMobile ? "agenda" : "week") : calendarView;
  const weekDays = isMobile ? 3 : 7;
  const [anchor, setAnchor] = useState(() => new Date());
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);

  const start =
    view === "week" && weekDays === 7 ? startOfWeek(anchor, weekStartsOn) : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const count = view === "day" ? 1 : view === "week" ? weekDays : AGENDA_DAYS;
  const startKey = toDateStr(start);
  const dates = useMemo(() => Array.from({ length: count }, (_, i) => toDateStr(addDays(parseDate(startKey), i))), [startKey, count]);

  const all = useMemo(() => Object.values(nodes), [nodes]);
  const blocked = useMemo(() => (lockFlow ? blockedSet(all, Object.values(edges)) : new Set<string>()), [all, edges, lockFlow]);
  const tasks = useMemo(() => visibleTasks(all, calendarFilters), [all, calendarFilters]);
  const items = useMemo(
    () => (studentMode ? visibleItems(calendarItems(dates, Object.values(events), universes, semesters), calendarFilters) : []),
    [studentMode, dates, events, universes, semesters, calendarFilters],
  );

  // a new task goes to the Inbox, unless the filters narrow the calendar to one subject/project
  const shownSpaces = Object.keys(universes).filter((id) => !calendarFilters.hiddenSpaces.includes(id));
  const createIn = calendarFilters.hiddenSpaces.includes(INBOX_KEY) && shownSpaces.length === 1 ? shownSpaces[0] : null;
  const create = async (patch: Partial<TaskNode>) => {
    const id = await createNode(createIn, { patch });
    setFresh(id);
    setOpenId(id);
  };
  const openItem = (item: CalendarItem) => router.push(`/subjects/${item.spaceId}`);

  const shift = (dir: 1 | -1) => setAnchor((a) => addDays(a, dir * count));
  const last = dates[dates.length - 1];
  const rangeLabel =
    count === 1
      ? formatDate(dates[0], { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : `${formatDate(dates[0], { day: "numeric", month: "short" })} – ${formatDate(last, { day: "numeric", month: "short", year: "numeric" })}`;

  const opened = openId ? nodes[openId] : undefined;

  return (
    <div className="flex h-[calc(100dvh-var(--bottom-nav-h)-var(--mobile-top))] flex-col bg-paper text-ink lg:h-dvh">
      <header className="border-b border-line">
        <div
          className={`flex flex-wrap items-center gap-x-2 gap-y-2 py-2 pl-[6.25rem] pr-3 sm:pr-4 ${
            sidebarClosed ? "lg:pl-14" : "lg:pl-4"
          }`}
        >
          <h1 className="mr-0.5 shrink-0 whitespace-nowrap text-lg font-semibold">{t("Calendar")}</h1>
          <button
            type="button"
            onClick={() => setAnchor(new Date())}
            className="h-9 shrink-0 whitespace-nowrap rounded-md border border-line px-3 text-sm font-medium hover:bg-ink/5"
          >
            {t("Today")}
          </button>
          <div className="flex shrink-0 items-center">
            <button type="button" aria-label={t("Previous")} onClick={() => shift(-1)} className="grid h-9 w-9 place-items-center rounded-md hover:bg-ink/5">
              <ChevronLeft size={20} strokeWidth={2} />
            </button>
            <button type="button" aria-label={t("Next")} onClick={() => shift(1)} className="grid h-9 w-9 place-items-center rounded-md hover:bg-ink/5">
              <ChevronRight size={20} strokeWidth={2} />
            </button>
          </div>
          <h2 className="hidden min-w-0 truncate text-[15px] font-medium text-muted md:block">{rangeLabel}</h2>
          <div className="ml-auto hidden shrink-0 items-center gap-2 sm:flex">
            <div role="tablist" aria-label={t("View")} className="flex rounded-md border border-line p-0.5">
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={view === v.id}
                  onClick={() => set({ calendarView: v.id })}
                  className={`h-8 whitespace-nowrap rounded px-2.5 text-sm font-medium ${view === v.id ? "bg-sunken" : "text-muted hover:text-ink"}`}
                >
                  {t(v.label)}
                </button>
              ))}
            </div>
            <CalendarFilters />
          </div>
        </div>
        {/* Mobile & compact row: date range + view switcher + filters with full width */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2 md:hidden">
          <h2 className="min-w-0 truncate text-sm font-medium text-muted">{rangeLabel}</h2>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:hidden">
            <div role="tablist" aria-label={t("View")} className="flex rounded-md border border-line p-0.5">
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={view === v.id}
                  onClick={() => set({ calendarView: v.id })}
                  className={`h-8 whitespace-nowrap rounded px-2 text-xs font-medium ${view === v.id ? "bg-sunken text-ink" : "text-muted hover:text-ink"}`}
                >
                  {t(v.label)}
                </button>
              ))}
            </div>
            <CalendarFilters />
          </div>
        </div>
      </header>

      {ready &&
        (view === "agenda" ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Agenda dates={dates} tasks={tasks} items={items} blocked={blocked} universes={universes} onOpen={setOpenId} onOpenItem={openItem} />
          </div>
        ) : (
          <TimeGrid
            dates={dates}
            tasks={tasks}
            blocked={blocked}
            items={items}
            stripeOf={(n) => n.color || (n.universeId ? universes[n.universeId]?.color : undefined)}
            onOpen={setOpenId}
            onCreate={(patch) => void create(patch)}
            onOpenItem={openItem}
          />
        ))}

      <div className="pointer-events-none fixed inset-y-0 right-0 z-40 flex lg:z-30">
        <AnimatePresence>
          {opened && (
            <NodePanel
              node={opened}
              universe={opened.universeId ? universes[opened.universeId] : undefined}
              blocked={blocked.has(opened.id)}
              autoFocusTitle={opened.id === fresh}
              onClose={() => setOpenId(null)}
              onOpen={setOpenId}
              onDelete={() => setConfirmId(opened.id)}
            />
          )}
        </AnimatePresence>
      </div>

      <ConfirmDialog
        open={!!confirmId}
        title={t("Delete task?")}
        message={t("Deleted tasks can’t be brought back.")}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmId(null)}
        onConfirm={async () => {
          if (!confirmId) return;
          setOpenId(null);
          await deleteNodes([confirmId]);
          toast(t("Task deleted"));
        }}
      />
    </div>
  );
}
