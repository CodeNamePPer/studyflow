"use client";

import { MapPin } from "lucide-react";
import { useT } from "@/lib/i18n/useT";
import { countdownLabel, daysBetween } from "@/lib/study";
import { formatDate, formatTime } from "@/lib/time";
import type { StudyEvent, Universe } from "@/lib/types";

/** Exam countdown pill. Within a week it gets the highlighter, since that's what needs attention now. */
export function Countdown({ date, today, className = "" }: { date: string; today: string; className?: string }) {
  const t = useT();
  const days = daysBetween(today, date);
  const soon = days <= 7;
  return (
    <span
      className={`tabular inline-flex shrink-0 items-center rounded px-1.5 text-xs font-semibold ${
        soon ? "highlight text-ink" : "bg-sunken text-muted"
      } ${className}`}
    >
      {countdownLabel(days, t)}
    </span>
  );
}

export function timeRange(start: string | null, end: string | null, use24h: boolean) {
  if (!start) return "";
  return end ? `${formatTime(start, use24h)}–${formatTime(end, use24h)}` : formatTime(start, use24h);
}

/** One exam row: name, date and time, room, countdown. */
export function ExamLine({
  exam,
  subject,
  today,
  use24h,
  showSubject = false,
}: {
  exam: StudyEvent;
  subject?: Universe;
  today: string;
  use24h: boolean;
  showSubject?: boolean;
}) {
  const room = exam.location || subject?.room;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      {showSubject && subject && <span aria-hidden className="h-8 w-1 shrink-0 rounded-full" style={{ background: subject.color }} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">
          {showSubject && subject ? `${subject.code || subject.name} ${exam.title}` : exam.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <span>
            {formatDate(exam.date!, { weekday: "short", day: "numeric", month: "short" })}
            {exam.startTime ? `, ${timeRange(exam.startTime, exam.endTime, use24h)}` : ""}
          </span>
          {room && (
            <span className="flex items-center gap-0.5">
              <MapPin size={12} strokeWidth={2} aria-hidden /> {room}
            </span>
          )}
        </span>
      </span>
      <Countdown date={exam.date!} today={today} />
    </span>
  );
}
