"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarRange, ChevronRight, Clock, FolderKanban, GraduationCap, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SpaceBadge, tint } from "@/components/ui/SpaceBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useNow } from "@/lib/hooks";
import { currentSemester, nextClass, upcomingExams, WEEKDAYS_SHORT } from "@/lib/study";
import { formatDate, toDateStr } from "@/lib/time";
import type { Semester, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { Countdown, timeRange } from "./parts";
import { SemesterDialog } from "./SemesterDialog";
import { SubjectDialog } from "./SubjectDialog";
import { plural, useT } from "@/lib/i18n/useT";

const NONE = "__none";

export function SubjectsView() {
  const t = useT();
  const router = useRouter();
  const ready = useUniverseStore((s) => s.ready);
  const universes = useUniverseStore((s) => s.universes);
  const semesters = useUniverseStore((s) => s.semesters);
  const deleteSemester = useUniverseStore((s) => s.deleteSemester);
  const now = useNow();
  const today = now ? toDateStr(new Date(now)) : null;

  const semesterList = useMemo(() => Object.values(semesters).sort((a, b) => b.startsOn.localeCompare(a.startsOn)), [semesters]);
  const current = useMemo(() => (today ? currentSemester(semesterList, today) : null), [semesterList, today]);
  const [picked, setPicked] = useState<string | null>(null);
  // the picked semester may have been deleted (here or on another device)
  const viewing = picked === NONE ? NONE : picked && semesters[picked] ? picked : (current?.id ?? NONE);
  const semester = viewing === NONE ? null : semesters[viewing];

  const subjects = useMemo(() => Object.values(universes).filter((u) => u.type === "subject"), [universes]);
  const unassigned = subjects.filter((s) => !s.semesterId || !semesters[s.semesterId]);
  const shown = (semester ? subjects.filter((s) => s.semesterId === semester.id) : unassigned).sort((a, b) =>
    (a.code || a.name).localeCompare(b.code || b.name),
  );

  const [newSubject, setNewSubject] = useState(false);
  const [semesterDialog, setSemesterDialog] = useState<"new" | Semester | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Semester | null>(null);

  return (
    <div className="mx-auto w-full max-w-[880px] px-5 pb-16 pt-12 sm:px-8 lg:pt-14">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{t("Subjects")}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("Classes, assignments and exams for each subject this semester.")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/projects" className="flex h-9 items-center gap-1.5 rounded-md px-3 text-sm text-muted hover:bg-ink/5 hover:text-ink lg:hidden">
            <FolderKanban size={16} strokeWidth={2} /> {t("Projects")}
          </Link>
          <Button variant="primary" onClick={() => setNewSubject(true)}>
            <Plus size={16} strokeWidth={2} /> {t("New subject")}
          </Button>
        </div>
      </header>

      {/* semester bar */}
      {ready && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <CalendarRange size={16} strokeWidth={2} className="text-muted" aria-hidden />
          {semesterList.length > 0 ? (
            <>
              <label className="sr-only" htmlFor="semester">
                {t("Semester")}
              </label>
              <select
                id="semester"
                value={viewing}
                onChange={(e) => setPicked(e.target.value)}
                className="h-9 rounded-md border border-line bg-paper px-2.5 text-sm font-medium outline-none focus:border-ink"
              >
                {semesterList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.id === current?.id ? t(" (current)") : ""}
                  </option>
                ))}
                <option value={NONE}>
                  {t("Not in a semester")}
                  {unassigned.length ? ` (${unassigned.length})` : ""}
                </option>
              </select>
              {semester && (
                <>
                  <span className="text-sm text-muted">
                    {formatDate(semester.startsOn, { day: "numeric", month: "short" })} –{" "}
                    {formatDate(semester.endsOn, { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setSemesterDialog(semester)} aria-label={t("Edit {name}", { name: semester.name })}>
                    <Pencil size={14} strokeWidth={2} /> {t("Edit")}
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSemesterDialog("new")}>
                <Plus size={14} strokeWidth={2} /> {t("Semester")}
              </Button>
            </>
          ) : (
            <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
              {t("No semester yet. Add one so weekly classes stop when the term ends.")}
              <Button size="sm" onClick={() => setSemesterDialog("new")}>
                <Plus size={14} strokeWidth={2} /> {t("Add semester")}
              </Button>
            </span>
          )}
        </div>
      )}

      {ready && shown.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((s) => (
            <SubjectCard key={s.id} subject={s} today={today} now={now} />
          ))}
        </ul>
      )}

      {ready && shown.length === 0 && (
        <div className="rounded-[10px] border border-dashed border-line px-5 py-10 text-center">
          <GraduationCap size={28} strokeWidth={1.75} className="mx-auto text-muted" aria-hidden />
          <p className="mt-3 text-[15px]">{semester ? t("No subjects in {name} yet.", { name: semester.name }) : t("No subjects here.")}</p>
          <p className="mt-1 text-sm text-muted">{t("Add one with its weekly classes. Exams and assignments go on its page.")}</p>
          <Button variant="primary" className="mt-4" onClick={() => setNewSubject(true)}>
            <Plus size={16} strokeWidth={2} /> {t("New subject")}
          </Button>
        </div>
      )}

      <SubjectDialog
        open={newSubject}
        semesterId={semester?.id ?? null}
        onClose={() => setNewSubject(false)}
        onSaved={(id) => router.push(`/subjects/${id}`)}
      />
      <SemesterDialog
        open={!!semesterDialog}
        initial={semesterDialog === "new" ? null : semesterDialog}
        onClose={() => setSemesterDialog(null)}
        onSaved={(id) => setPicked(id)}
        onDelete={() => {
          if (semesterDialog && semesterDialog !== "new") setConfirmDelete(semesterDialog);
          setSemesterDialog(null);
        }}
      />
      <ConfirmDialog
        open={!!confirmDelete}
        title={t("Delete semester?")}
        message={t("Subjects in “{name}” stay, with their tasks and exams. They just won’t belong to a semester, so their classes repeat every week.", {
          name: confirmDelete?.name ?? "",
        })}
        confirmLabel={t("Delete semester")}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          await deleteSemester(confirmDelete.id);
          setPicked(null);
          toast(t("Semester deleted"));
        }}
      />
    </div>
  );
}

function SubjectCard({ subject, today, now }: { subject: Universe; today: string | null; now: number | null }) {
  const t = useT();
  const events = useUniverseStore((s) => s.events);
  const universes = useUniverseStore((s) => s.universes);
  const semesters = useUniverseStore((s) => s.semesters);
  const nodes = useUniverseStore((s) => s.nodes);
  const use24h = useSettings((s) => s.use24h);

  const list = useMemo(() => Object.values(events).filter((e) => e.spaceId === subject.id), [events, subject.id]);
  const nowTime = now ? new Date(now).toTimeString().slice(0, 5) : "00:00";
  const next = today ? nextClass(subject.id, list, universes, semesters, today, nowTime) : null;
  const exam = today ? upcomingExams(list, today)[0] : undefined;
  const open = Object.values(nodes).filter((n) => n.universeId === subject.id && n.kind === "task" && n.status !== "done");
  const dueSoon = today ? open.filter((n) => n.date && n.date <= today).length : 0;

  return (
    <li>
      <Link
        href={`/subjects/${subject.id}`}
        style={{ "--subject": subject.color || "var(--muted)" } as React.CSSProperties}
        className="group relative flex h-full flex-col overflow-hidden rounded-[10px] border border-line bg-paper p-4 pl-5 transition-colors hover:border-[color-mix(in_srgb,var(--subject)_55%,transparent)]"
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-[var(--subject)]" />
        <span className="flex items-start gap-3">
          <SpaceBadge space={subject} size="lg" />
          <span className="min-w-0 flex-1">
            {subject.code && (
              <span
                className="tabular inline-block rounded px-1.5 py-px text-[11px] font-semibold tracking-wide"
                style={{ background: tint(subject.color, 14), color: subject.color }}
              >
                {subject.code}
              </span>
            )}
            <span className="mt-0.5 block truncate text-[16px] font-medium leading-snug">{subject.name}</span>
            {subject.teacher && <span className="block truncate text-sm text-muted">{subject.teacher}</span>}
          </span>
          <ChevronRight size={18} strokeWidth={2} className="mt-1 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        <span className="mt-4 space-y-1.5 text-sm">
          <span className="flex items-center gap-2 text-muted">
            <Clock size={14} strokeWidth={2} aria-hidden className="shrink-0" />
            {next ? (
              <span className="truncate">
                {next.date === today ? t("Today") : t(WEEKDAYS_SHORT[next.event.weekday ?? 0])} {timeRange(next.event.startTime, next.event.endTime, use24h)}
                {next.event.location || subject.room ? ` · ${next.event.location || subject.room}` : ""}
              </span>
            ) : (
              <span>{t("No upcoming classes")}</span>
            )}
          </span>
          <span className="flex items-center gap-2">
            <span className="tabular text-muted">
              {plural(t, open.length, "{n} open task", "{n} open tasks")}
              {dueSoon > 0 && <span className="text-danger"> · {t("{n} due", { n: dueSoon })}</span>}
            </span>
            {exam && today && (
              <span className="ml-auto flex min-w-0 items-center gap-1.5">
                <span className="truncate text-xs text-muted">{exam.title}</span>
                <Countdown date={exam.date!} today={today} />
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}
