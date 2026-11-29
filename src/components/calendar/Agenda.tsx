"use client";

import { GraduationCap, MapPin } from "lucide-react";
import { agendaDays, type CalendarItem } from "@/lib/calendar";
import { formatDate, formatTime, todayStr } from "@/lib/time";
import type { TaskNode, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { CheckButton } from "@/components/tree/nodes";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

/** The next days as a list: due dates and all-day things first, then by time. The main view on phones. */
export function Agenda({
  dates,
  tasks,
  items,
  blocked,
  universes,
  onOpen,
  onOpenItem,
}: {
  dates: string[];
  tasks: TaskNode[];
  items: CalendarItem[];
  blocked: Set<string>;
  universes: Record<string, Universe>;
  onOpen: (id: string) => void;
  onOpenItem: (item: CalendarItem) => void;
}) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const updateNode = useUniverseStore((s) => s.updateNode);
  const today = todayStr();
  const days = agendaDays(dates, tasks, items);
  const range = (a: string | null, b: string | null) => (a ? (b ? `${formatTime(a, use24h)}–${formatTime(b, use24h)}` : formatTime(a, use24h)) : t("all day"));

  if (!days.length) {
    return (
      <div className="mx-auto max-w-[760px] px-5 py-12 text-center">
        <p className="text-[15px]">{t("Nothing on these days.")}</p>
        <p className="mt-1 text-sm text-muted">{t("Tasks with a date, classes and exams show up here.")}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-5 sm:px-6">
      {days.map(({ date, entries }) => (
        <section key={date} aria-labelledby={`day-${date}`} className="mb-6">
          <h3 id={`day-${date}`} className="mb-1.5 flex items-baseline gap-2 px-1 text-sm font-semibold">
            {formatDate(date, { weekday: "long", day: "numeric", month: "short" })}
            {date === today && <span className="highlight px-1 text-xs">{t("Today")}</span>}
          </h3>
          <ul className="divide-y divide-line rounded-[10px] border border-line bg-paper">
            {entries.map((entry) => {
              if (entry.type === "item") {
                const i = entry.item;
                return (
                  <li key={entry.key}>
                    <button type="button" onClick={() => onOpenItem(i)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-sunken/60">
                      <span className="tabular w-24 shrink-0 text-sm text-muted">{range(i.startTime, i.endTime)}</span>
                      <span aria-hidden className="h-8 w-1 shrink-0 rounded-full" style={{ background: i.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 truncate text-[15px]">
                          {i.kind === "exam" && <GraduationCap size={14} strokeWidth={2} className="shrink-0" aria-hidden />}
                          {i.kind === "exam" ? t("Exam: {title}", { title: i.title }) : i.title}
                        </span>
                        <span className="flex items-center gap-1 truncate text-xs text-muted">
                          {i.kind === "class" ? t("Class") : t("Exam")}
                          {i.location && (
                            <>
                              <MapPin size={11} strokeWidth={2} aria-hidden className="ml-1" /> {i.location}
                            </>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              }
              const n = entry.task;
              const space = n.universeId ? universes[n.universeId] : undefined;
              const done = n.status === "done";
              return (
                <li key={entry.key} className="flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-sunken/60">
                  <span className={`tabular w-24 shrink-0 text-sm ${n.startTime ? "text-muted" : "font-medium"}`}>
                    {n.startTime ? range(n.startTime, n.endTime) : t("Due")}
                  </span>
                  <CheckButton done={done} disabled={blocked.has(n.id)} onToggle={() => updateNode(n.id, { status: done ? "todo" : "done" })} size={20} />
                  <button type="button" onClick={() => onOpen(n.id)} className="min-w-0 flex-1 text-left">
                    <span className={`block truncate text-[15px] ${done ? "text-muted line-through" : ""}`}>{n.title || t("Untitled")}</span>
                    <span className="flex items-center gap-1 truncate text-xs text-muted">
                      {space ? (
                        <>
                          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: space.color }} /> {space.name}
                        </>
                      ) : (
                        t("Inbox")
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
