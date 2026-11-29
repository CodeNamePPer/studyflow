"use client";

import Link from "next/link";
import { useMemo } from "react";
import { classesOn, upcomingExams } from "@/lib/study";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { ExamLine, timeRange } from "./parts";
import { useT } from "@/lib/i18n/useT";

const EXAM_WINDOW = 14;

/** Today's classes and the exams coming up in the next two weeks. Hidden outside student mode or when there's nothing. */
export function TodayStudy({ today, nowTime }: { today: string; nowTime: string }) {
  const t = useT();
  const studentMode = useSettings((s) => s.studentMode);
  const use24h = useSettings((s) => s.use24h);
  const universes = useUniverseStore((s) => s.universes);
  const semesters = useUniverseStore((s) => s.semesters);
  const events = useUniverseStore((s) => s.events);

  const list = useMemo(() => Object.values(events), [events]);
  const classes = useMemo(() => classesOn(today, list, universes, semesters), [today, list, universes, semesters]);
  const exams = useMemo(
    () => upcomingExams(list, today, EXAM_WINDOW).filter((e) => universes[e.spaceId]?.type === "subject"),
    [list, today, universes],
  );

  if (!studentMode || (!classes.length && !exams.length)) return null;

  return (
    <div className="mb-10 grid gap-6 sm:grid-cols-2">
      {classes.length > 0 && (
        <section aria-labelledby="classes-today" className={exams.length ? "" : "sm:col-span-2"}>
          <h2 id="classes-today" className="mb-2 text-sm font-semibold">
            {t("Classes today")}
          </h2>
          <ul className="divide-y divide-line rounded-[10px] border border-line bg-paper">
            {classes.map(({ event, subject }) => {
              const end = event.endTime ?? event.startTime ?? "23:59";
              const over = end <= nowTime;
              const now = !over && (event.startTime ?? "") <= nowTime;
              const room = event.location || subject.room;
              return (
                <li key={event.id}>
                  <Link
                    href={`/subjects/${subject.id}`}
                    className={`flex items-center gap-3 px-3 py-2.5 first:rounded-t-[10px] last:rounded-b-[10px] hover:bg-sunken/60 ${over ? "opacity-55" : ""}`}
                  >
                    <span className="tabular w-[6.5rem] shrink-0 text-sm text-muted">{timeRange(event.startTime, event.endTime, use24h)}</span>
                    <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: subject.color }} />
                    <span className="min-w-0 flex-1 truncate text-[15px]">
                      {subject.code ? <span className="font-medium">{subject.code} </span> : null}
                      <span className={subject.code ? "text-muted" : ""}>{subject.name}</span>
                    </span>
                    {now ? (
                      <span className="highlight shrink-0 px-1.5 text-xs font-semibold">{t("Now")}</span>
                    ) : (
                      room && <span className="hidden shrink-0 truncate text-sm text-muted sm:inline">{room}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {exams.length > 0 && (
        <section aria-labelledby="exams-soon" className={classes.length ? "" : "sm:col-span-2"}>
          <h2 id="exams-soon" className="mb-2 text-sm font-semibold">
            {t("Exams coming up")}
          </h2>
          <ul className="divide-y divide-line rounded-[10px] border border-line bg-paper">
            {exams.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/subjects/${e.spaceId}`}
                  className="flex px-3 py-2.5 first:rounded-t-[10px] last:rounded-b-[10px] hover:bg-sunken/60"
                >
                  <ExamLine exam={e} subject={universes[e.spaceId]} today={today} use24h={use24h} showSubject />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
