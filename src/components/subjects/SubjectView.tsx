"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { ArrowLeft, GraduationCap, ListChecks, MapPin, MoreHorizontal, Network, NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NoteRow } from "@/components/notes/parts";
import { NodePanel } from "@/components/panel/NodePanel";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useNow } from "@/lib/hooks";
import { byRecent, lectureTitle } from "@/lib/notes";
import { nanoid } from "nanoid";
import { SUBMISSION_STEPS, upcomingExams, WEEKDAYS } from "@/lib/study";
import { describeWhen, toDateStr } from "@/lib/time";
import type { TaskNode } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { ExamDialog } from "./ExamDialog";
import { ExamLine, timeRange } from "./parts";
import { SubjectDialog } from "./SubjectDialog";
import { dateLocale, useT } from "@/lib/i18n/useT";

const byDue = (a: TaskNode, b: TaskNode) =>
  `${a.date ?? "9999"}${a.startTime ?? "99:99"}`.localeCompare(`${b.date ?? "9999"}${b.startTime ?? "99:99"}`) ||
  (a.priority || 9) - (b.priority || 9);

export function SubjectView() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const ready = useUniverseStore((s) => s.ready);
  const subject = useUniverseStore((s) => s.universes[id]);
  const semesters = useUniverseStore((s) => s.semesters);
  const events = useUniverseStore((s) => s.events);
  const nodes = useUniverseStore((s) => s.nodes);
  const allNotes = useUniverseStore((s) => s.notes);
  const { createNode, updateNode, deleteNodes, deleteUniverse, createNote } = useUniverseStore.getState();
  const use24h = useSettings((s) => s.use24h);
  const now = useNow();
  const today = now ? toDateStr(new Date(now)) : null;

  const [editing, setEditing] = useState(false);
  const [examDialog, setExamDialog] = useState<"new" | string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmTask, setConfirmTask] = useState<string | null>(null);
  const [confirmSubject, setConfirmSubject] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  const mine = useMemo(() => Object.values(events).filter((e) => e.spaceId === id), [events, id]);
  const classes = useMemo(
    () =>
      mine
        .filter((e) => e.kind === "class")
        .sort((a, b) => ((a.weekday ?? 0) + 6) % 7 - (((b.weekday ?? 0) + 6) % 7) || (a.startTime ?? "").localeCompare(b.startTime ?? "")),
    [mine],
  );
  const exams = useMemo(() => (today ? upcomingExams(mine, today) : []), [mine, today]);
  const pastExams = useMemo(
    () => (today ? mine.filter((e) => e.kind === "exam" && e.date && e.date < today).sort((a, b) => b.date!.localeCompare(a.date!)) : []),
    [mine, today],
  );
  const tasks = useMemo(() => Object.values(nodes).filter((n) => n.universeId === id && n.kind === "task"), [nodes, id]);
  const open = tasks.filter((n) => n.status !== "done").sort(byDue);
  const done = tasks.filter((n) => n.status === "done").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const opened = openId ? nodes[openId] : undefined;
  const notes = useMemo(() => Object.values(allNotes).filter((n) => n.spaceId === id).sort(byRecent), [allNotes, id]);

  if (ready && (!subject || subject.type !== "subject")) {
    return (
      <div className="mx-auto max-w-[760px] px-5 pt-14 text-center sm:px-8">
        <p className="text-[15px]">{t("This subject doesn’t exist anymore.")}</p>
        <Link href="/subjects" className="mt-3 inline-block text-sm text-muted underline">
          {t("Back to Subjects")}
        </Link>
      </div>
    );
  }
  if (!subject) return <div className="min-h-dvh" />;

  const semester = subject.semesterId ? semesters[subject.semesterId] : undefined;
  const nearest = exams[0];
  const examEditing = examDialog && examDialog !== "new" ? events[examDialog] : null;

  return (
    <div className="mx-auto w-full max-w-[980px] px-5 pb-16 pt-12 sm:px-8 lg:pt-10">
      <Link href="/subjects" className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} strokeWidth={2} /> {t("Subjects")}
      </Link>

      <header className="mb-6 flex items-start gap-4">
        <span aria-hidden className="mt-1.5 h-10 w-1.5 shrink-0 rounded-full" style={{ background: subject.color }} />
        <div className="min-w-0 flex-1">
          {subject.code && <p className="tabular text-sm font-semibold tracking-wide text-muted">{subject.code}</p>}
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">{subject.name}</h1>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
            {subject.teacher && <span>{subject.teacher}</span>}
            {subject.room && (
              <span className="flex items-center gap-1">
                <MapPin size={13} strokeWidth={2} aria-hidden /> {subject.room}
              </span>
            )}
            {semester && <span>{semester.name}</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" onClick={() => setEditing(true)} aria-label={t("Edit subject")}>
            <Pencil size={14} strokeWidth={2} /> <span className="hidden sm:inline">{t("Edit")}</span>
          </Button>
          <div ref={menuRef} className="relative">
            <Button size="icon" variant="ghost" aria-label={t("More options")} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <MoreHorizontal size={18} strokeWidth={2} />
            </Button>
            {menu && (
              <div className="absolute right-0 z-10 mt-1 w-48 overflow-hidden rounded-md border border-line bg-paper py-1 shadow-ink-lg">
                <Link href={`/projects/${subject.id}`} className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-sunken">
                  <Network size={15} strokeWidth={2} /> {t("Open as a plan")}
                </Link>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger hover:bg-danger/10"
                  onClick={() => {
                    setMenu(false);
                    setConfirmSubject(true);
                  }}
                >
                  <Trash2 size={15} strokeWidth={2} /> {t("Delete subject")}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {nearest && today && (
        <button
          type="button"
          onClick={() => setExamDialog(nearest.id)}
          className="mb-8 flex w-full items-center gap-3 rounded-[10px] border border-line bg-paper px-4 py-3 text-left transition-colors hover:border-ink/30"
        >
          <GraduationCap size={20} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
          <ExamLine exam={nearest} subject={subject} today={today} use24h={use24h} />
        </button>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* tasks and assignments */}
        <section aria-labelledby="work">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="work" className="text-[15px] font-semibold">
              {t("Assignments and tasks")}
            </h2>
            <span className="tabular text-xs text-muted">{t("{n} open", { n: open.length })}</span>
          </div>
          <AddWork
            onAdd={async (title, date, assignment) => {
              await createNode(subject.id, {
                patch: {
                  title,
                  date,
                  taskType: assignment ? "assignment" : "task",
                  checklist: assignment ? SUBMISSION_STEPS.map((text) => ({ id: nanoid(10), text: t(text), done: false })) : [],
                },
              });
            }}
          />
          {open.length > 0 ? (
            <ul className="mt-2 divide-y divide-line rounded-[10px] border border-line bg-paper">
              {open.map((n) => (
                <WorkRow key={n.id} node={n} use24h={use24h} onOpen={() => setOpenId(n.id)} onToggle={() => updateNode(n.id, { status: "done" })} />
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-[10px] border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              {t("Nothing open for this subject. Add an assignment above, or use Quick add with #{tag}.", {
                tag: subject.code || subject.name.split(" ")[0],
              })}
            </p>
          )}
          {done.length > 0 && (
            <div className="mt-3">
              <button type="button" onClick={() => setShowDone((v) => !v)} className="text-sm text-muted hover:text-ink">
                {showDone ? t("Hide {n} done", { n: done.length }) : t("Show {n} done", { n: done.length })}
              </button>
              {showDone && (
                <ul className="mt-2 divide-y divide-line rounded-[10px] border border-line bg-paper">
                  {done.map((n) => (
                    <WorkRow key={n.id} node={n} use24h={use24h} onOpen={() => setOpenId(n.id)} onToggle={() => updateNode(n.id, { status: "todo" })} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <div className="space-y-8">
          {/* notes */}
          <section aria-labelledby="notes">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="notes" className="text-[15px] font-semibold">
                {t("Notes")}
              </h2>
              {notes.length > 0 && (
                <Link href={`/notes?space=${subject.id}`} className="text-sm text-muted hover:text-ink">
                  {t("See all {n}", { n: notes.length })}
                </Link>
              )}
            </div>
            <Button
              className="mb-2 w-full justify-center"
              onClick={async () => {
                const noteId = await createNote({ spaceId: subject.id, kind: "lecture", title: lectureTitle(t("Lecture"), new Date(), dateLocale()) });
                router.push(`/notes/${noteId}`);
              }}
            >
              <NotebookPen size={15} strokeWidth={2} /> {t("Take lecture notes")}
            </Button>
            {notes.length > 0 ? (
              <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-paper">
                {notes.slice(0, 5).map((n) => (
                  <NoteRow key={n.id} note={n} today={today} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t("Lecture notes for this subject show up here.")}</p>
            )}
          </section>

          {/* class schedule */}
          <section aria-labelledby="classes">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="classes" className="text-[15px] font-semibold">
                {t("Weekly classes")}
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                <Pencil size={14} strokeWidth={2} /> {t("Edit")}
              </Button>
            </div>
            {classes.length ? (
              <ul className="space-y-1.5">
                {classes.map((c) => (
                  <li key={c.id} className="flex items-baseline gap-3 rounded-md border border-line bg-paper px-3 py-2 text-sm">
                    <span className="w-20 shrink-0 font-medium">{t(WEEKDAYS[c.weekday ?? 0])}</span>
                    <span className="tabular text-muted">{timeRange(c.startTime, c.endTime, use24h)}</span>
                    {(c.location || subject.room) && <span className="ml-auto truncate text-muted">{c.location || subject.room}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t("No classes yet. Use Edit to add the days you have class.")}</p>
            )}
            {semester && classes.length > 0 && <p className="mt-2 text-xs text-muted">{t("Every week until {name} ends.", { name: semester.name })}</p>}
          </section>

          {/* exams */}
          <section aria-labelledby="exams">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="exams" className="text-[15px] font-semibold">
                {t("Exams")}
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setExamDialog("new")}>
                <Plus size={14} strokeWidth={2} /> {t("Exam")}
              </Button>
            </div>
            {exams.length || pastExams.length ? (
              <ul className="space-y-1.5">
                {[...exams, ...pastExams].map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setExamDialog(e.id)}
                      className={`flex w-full rounded-md border border-line bg-paper px-3 py-2 text-left hover:border-ink/30 ${
                        today && e.date! < today ? "opacity-60" : ""
                      }`}
                    >
                      {today && <ExamLine exam={e} subject={subject} today={today} use24h={use24h} />}
                    </button>
                    {e.notes && today && e.date! >= today && <p className="mt-1 px-3 text-xs text-muted">{t("Covers: {notes}", { notes: e.notes })}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t("No exams yet. Add the midterm and final so they count down on Today.")}</p>
            )}
          </section>
        </div>
      </div>

      <SubjectDialog open={editing} initial={subject} onClose={() => setEditing(false)} />
      <ExamDialog open={!!examDialog} subject={subject} initial={examEditing} onClose={() => setExamDialog(null)} />

      <div className="pointer-events-none fixed inset-y-0 right-0 z-40 flex lg:z-30">
        <AnimatePresence>
          {opened && (
            <NodePanel
              node={opened}
              universe={subject}
              blocked={false}
              autoFocusTitle={false}
              onClose={() => setOpenId(null)}
              onOpen={setOpenId}
              onDelete={() => setConfirmTask(opened.id)}
            />
          )}
        </AnimatePresence>
      </div>

      <ConfirmDialog
        open={!!confirmTask}
        title={t("Delete task?")}
        message={t("Deleted tasks can’t be brought back.")}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmTask(null)}
        onConfirm={async () => {
          if (!confirmTask) return;
          setOpenId(null);
          await deleteNodes([confirmTask]);
          toast(t("Task deleted"));
        }}
      />
      <ConfirmDialog
        open={confirmSubject}
        title={t("Delete subject?")}
        message={t("“{name}” and all its tasks, notes, classes and exams will be deleted. This can’t be undone.", { name: subject.name })}
        confirmLabel={t("Delete subject")}
        onClose={() => setConfirmSubject(false)}
        onConfirm={async () => {
          router.push("/subjects");
          await deleteUniverse(subject.id);
          toast(t("Subject deleted"));
        }}
      />
    </div>
  );
}

function AddWork({ onAdd }: { onAdd: (title: string, date: string | null, assignment: boolean) => Promise<void> }) {
  const t = useT();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [assignment, setAssignment] = useState(true);
  return (
    <form
      className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-paper p-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const text = title.trim();
        if (!text) return;
        await onAdd(text, date || null, assignment);
        setTitle("");
        setDate("");
      }}
    >
      <Plus size={16} strokeWidth={2} className="ml-1 shrink-0 text-muted" aria-hidden />
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={assignment ? t("Add an assignment, e.g. Lab 3 report") : t("Add a task")}
        aria-label={t("New assignment or task")}
        className="h-9 min-w-0 flex-1 basis-40 bg-transparent text-[15px] outline-none placeholder:text-muted"
      />
      <label className="flex items-center gap-1.5 text-sm text-muted">
        <span className="sr-only sm:not-sr-only">{t("Due")}</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t("Due date")} className="h-9 rounded-md border border-line bg-paper px-2 text-sm text-ink outline-none focus:border-ink" />
      </label>
      <label className="flex items-center gap-1.5 text-sm">
        <input type="checkbox" checked={assignment} onChange={(e) => setAssignment(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />
        {t("Assignment")}
      </label>
      <Button type="submit" size="sm" variant="primary" disabled={!title.trim()}>
        {t("Add")}
      </Button>
    </form>
  );
}

function WorkRow({ node, use24h, onOpen, onToggle }: { node: TaskNode; use24h: boolean; onOpen: () => void; onToggle: () => void }) {
  const t = useT();
  const when = describeWhen(node, use24h);
  const isDone = node.status === "done";
  const steps = node.checklist.length;
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 first:rounded-t-[10px] last:rounded-b-[10px] hover:bg-sunken/60">
      <input
        type="checkbox"
        checked={isDone}
        onChange={onToggle}
        aria-label={isDone ? t("Mark “{title}” not done", { title: node.title }) : t("Mark “{title}” done", { title: node.title })}
        className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--success)]"
      />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className={`block truncate text-[15px] ${isDone ? "text-muted line-through" : ""}`}>{node.title}</span>
        <span className="flex items-center gap-2 text-xs text-muted">
          {node.taskType === "assignment" && (
            <span className="flex items-center gap-0.5">
              <GraduationCap size={12} strokeWidth={2} aria-hidden /> {t("Assignment")}
            </span>
          )}
          {steps > 0 && (
            <span className="tabular flex items-center gap-0.5">
              <ListChecks size={12} strokeWidth={2} aria-hidden /> {node.checklist.filter((c) => c.done).length}/{steps}
            </span>
          )}
        </span>
      </button>
      {when && !isDone && <span className={`shrink-0 text-sm ${when.overdue ? "text-danger" : "text-muted"}`}>{when.label}</span>}
    </li>
  );
}

