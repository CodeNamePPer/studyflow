"use client";

import { AnimatePresence, motion } from "motion/react";
import { Flag, Inbox, ListChecks, Lock, Plus, Settings2, Timer } from "lucide-react";
import { useMemo, useState } from "react";
import { NodePanel } from "@/components/panel/NodePanel";
import { TodayStudy } from "@/components/subjects/TodayStudy";
import { CheckButton } from "@/components/tree/nodes";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/lib/icons";
import { blockedSet } from "@/lib/task-logic";
import { useNow } from "@/lib/hooks";
import { addDays, describeWhen, formatDate, formatTime, isOverdue, parseDate, toDateStr } from "@/lib/time";
import { PRIORITIES, type TaskNode, type Universe } from "@/lib/types";
import { formatEstimate, priorityTone } from "@/components/panel/TaskDetails";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { dateLocale, plural, useT } from "@/lib/i18n/useT";

const byTime = (a: TaskNode, b: TaskNode) =>
  `${a.date ?? ""}${a.startTime ?? "99:99"}`.localeCompare(`${b.date ?? ""}${b.startTime ?? "99:99"}`);
/** Higher priority first (1 = urgent … 4 = low, 0 = none last), then by date and time. */
const byPriority = (a: TaskNode, b: TaskNode) => (a.priority || 9) - (b.priority || 9) || byTime(a, b);
const priorityLabel = (n: TaskNode) => PRIORITIES.find((p) => p.value === n.priority)?.label;

const CARRY_KEY = "studyflow:carry-over-dismissed";

/**
 * The first screen: what needs you today, across every project.
 * "Do first" is picked by a visible rule (overdue → in progress → earliest today), never silently.
 */
export function TodayView() {
  const t = useT();
  const ready = useUniverseStore((s) => s.ready);
  const universes = useUniverseStore((s) => s.universes);
  const allNodes = useUniverseStore((s) => s.nodes);
  const allEdges = useUniverseStore((s) => s.edges);
  const { updateNode, createNode, deleteNodes, patchNodes } = useUniverseStore.getState();
  const lockFlow = useSettings((s) => s.lockFlow);
  const use24h = useSettings((s) => s.use24h);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const openSettings = useUI((s) => s.openSettings);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [carryDismissed, setCarryDismissed] = useState<string | null>(() =>
    typeof window === "undefined" ? null : localStorage.getItem(CARRY_KEY),
  );

  const now = useNow();
  const today = now ? toDateStr(new Date(now)) : "";
  const tasks = useMemo(() => Object.values(allNodes).filter((n) => n.kind === "task"), [allNodes]);
  const blocked = useMemo(
    () => (lockFlow ? blockedSet(Object.values(allNodes), Object.values(allEdges)) : new Set<string>()),
    [allNodes, allEdges, lockFlow],
  );

  const { overdue, todayList, upcoming, doneToday } = useMemo(() => {
    if (!today) return { overdue: [], todayList: [], upcoming: [], doneToday: 0 };
    const open = tasks.filter((n) => n.status !== "done");
    const overdue = open.filter((n) => n.date && (n.date < today || (n.date === today && isOverdue(n)))).sort(byPriority);
    const todayList = open.filter((n) => n.date === today && !overdue.includes(n)).sort(byPriority);
    const week = toDateStr(addDays(parseDate(today), 7));
    const upcoming = open.filter((n) => n.date && n.date > today && n.date <= week).sort(byTime);
    const doneToday = tasks.filter((n) => n.status === "done" && n.date === today).length;
    return { overdue, todayList, upcoming, doneToday };
  }, [tasks, today]);

  const doFirst = useMemo(() => {
    const pick = (list: TaskNode[]) => list.find((n) => !blocked.has(n.id));
    const o = pick(overdue);
    const withPriority = (n: TaskNode, why: string) => (n.priority === 1 || n.priority === 2 ? `${t(priorityLabel(n) ?? "")}. ${why}` : why);
    if (o)
      return {
        node: o,
        reason: withPriority(
          o,
          o.date === today
            ? o.startTime
              ? t("Was due at {time} today", { time: formatTime(o.endTime ?? o.startTime, use24h) })
              : t("Was due today")
            : t("Overdue since {date}", { date: formatDate(o.date!, { weekday: "short", day: "numeric", month: "short" }) }),
        ),
      };
    // an urgent task beats one you merely started
    const first = pick(todayList);
    if (first && first.priority === 1) return { node: first, reason: withPriority(first, t("Due today")) };
    const doing = pick([...todayList, ...upcoming].filter((n) => n.status === "doing"));
    if (doing) return { node: doing, reason: t("You already started this one") };
    if (first)
      return {
        node: first,
        reason: withPriority(
          first,
          first.startTime ? t("Planned for {time} today", { time: formatTime(first.startTime, use24h) }) : t("Due today, nothing more important is waiting"),
        ),
      };
    return null;
  }, [overdue, todayList, upcoming, blocked, use24h, today, t]);

  const upcomingByDay = useMemo(() => {
    const m = new Map<string, TaskNode[]>();
    for (const n of upcoming) m.set(n.date!, [...(m.get(n.date!) ?? []), n]);
    return [...m.entries()];
  }, [upcoming]);

  // tasks left from earlier days (not just earlier today)
  const leftover = useMemo(() => overdue.filter((n) => n.date! < today), [overdue, today]);
  const showCarry = leftover.length > 0 && carryDismissed !== today;
  const carryTo = async (date: string) => {
    const n = leftover.length;
    await patchNodes(leftover.map((task) => ({ id: task.id, patch: { date } })), true);
    toast(
      date === today
        ? plural(t, n, "Moved {n} task to today", "Moved {n} tasks to today")
        : plural(t, n, "Moved {n} task to tomorrow", "Moved {n} tasks to tomorrow"),
      "success",
    );
  };
  const dismissCarry = () => {
    localStorage.setItem(CARRY_KEY, today);
    setCarryDismissed(today);
  };

  const estimated = [...overdue, ...todayList].reduce((sum, n) => sum + (n.estimateMin ?? 0), 0);
  const unestimated = [...overdue, ...todayList].filter((n) => !n.estimateMin).length;

  const locale = dateLocale();
  const weekday = now ? new Date(now).toLocaleDateString(locale, { weekday: "long" }) : "";
  const dateLabel = now ? new Date(now).toLocaleDateString(locale, { day: "numeric", month: "long" }) : "";
  const openCount = overdue.length + todayList.length;
  const summary =
    openCount === 0
      ? doneToday
        ? t("All done for today. {doneToday} finished.", { doneToday })
        : t("Nothing due today.")
      : `${t("{n} due today", { n: todayList.length })}${overdue.length ? t(", {n} overdue", { n: overdue.length }) : ""}${doneToday ? t(", {doneToday} done", { doneToday }) : ""}.` +
        (estimated
          ? " " +
            (unestimated
              ? t("About {est} of work, plus {n} without an estimate.", { est: formatEstimate(estimated), n: unestimated })
              : t("About {est} of work.", { est: formatEstimate(estimated) }))
          : "");

  const projectOf = (n: TaskNode) => (n.universeId ? universes[n.universeId] : undefined);
  const selected = selectedId ? allNodes[selectedId] : undefined;
  const selectedUniverse = selected ? projectOf(selected) : undefined;

  const row = (n: TaskNode) => <TaskRow key={n.id} n={n} universe={projectOf(n)} blocked={blocked.has(n.id)} use24h={use24h} active={n.id === selectedId} onOpen={() => setSelectedId(n.id)} onToggle={() => updateNode(n.id, { status: n.status === "done" ? "todo" : "done" })} />;

  return (
    <div className="flex min-h-dvh">
      <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-10 sm:px-8 lg:pt-14">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div>
            <p className="min-h-5 text-sm text-muted">{weekday}</p>
            <h1 className="mt-1 min-h-[1.25em] text-[32px] font-semibold leading-tight tracking-[-0.02em] sm:text-[40px]">
              {dateLabel ? <span className="highlight highlight-draw">{dateLabel}</span> : <span className="sr-only">{t("Today")}</span>}
            </h1>
            {ready && <p className="mt-3 text-[15px] text-muted">{summary}</p>}
          </div>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => openSettings()}
            aria-label={t("Settings")}
            title={t("Settings")}
            className="shrink-0 lg:hidden"
          >
            <Settings2 size={20} strokeWidth={2} />
          </Button>
        </header>

        <AnimatePresence>
          {ready && showCarry && (
            <motion.section
              aria-labelledby="carry-over"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              className="mb-8 overflow-hidden rounded-[10px] border border-line bg-paper p-4"
            >
              <h2 id="carry-over" className="text-[15px] font-medium">
                {plural(t, leftover.length, "{n} task left from earlier days", "{n} tasks left from earlier days")}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {leftover
                  .slice(0, 3)
                  .map((n) => n.title)
                  .join(", ")}
                {leftover.length > 3 ? t(" and {n} more", { n: leftover.length - 3 }) : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={() => void carryTo(today)}>
                  {t("Do them today")}
                </Button>
                <Button size="sm" onClick={() => void carryTo(toDateStr(addDays(parseDate(today), 1)))}>
                  {t("Move to tomorrow")}
                </Button>
                <Button size="sm" variant="ghost" onClick={dismissCarry}>
                  {t("Decide later")}
                </Button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {ready && doFirst && (
          <section aria-labelledby="do-first" className="mb-10">
            <h2 id="do-first" className="mb-2 text-sm font-semibold">
              {t("Do first")}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedId(doFirst.node.id)}
              className="group flex w-full items-start gap-3 rounded-[10px] border border-line bg-paper px-4 py-3.5 text-left shadow-ink-sm transition-colors hover:border-ink/30"
            >
              <span aria-hidden className="mt-1.5 h-10 w-1 shrink-0 rounded-full bg-accent" />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-medium leading-snug">{doFirst.node.title}</span>
                <span className="mt-1 block text-sm text-muted">{doFirst.reason}</span>
                <span className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                  <ProjectLabel universe={projectOf(doFirst.node)} />
                </span>
              </span>
            </button>
          </section>
        )}

        {ready && today && <TodayStudy today={today} nowTime={new Date(now!).toTimeString().slice(0, 5)} />}

        {ready && overdue.length > 0 && <Section title={t("Overdue")} tone="danger">{overdue.map(row)}</Section>}
        {ready && todayList.length > 0 && <Section title={t("Today")}>{todayList.map(row)}</Section>}
        {ready && upcomingByDay.length > 0 && (
          <Section title={t("Next 7 days")}>
            {upcomingByDay.map(([day, list]) => (
              <li key={day} className="pt-2 first:pt-0">
                <p className="mb-1 px-1 text-xs text-muted">
                  {formatDate(day, { weekday: "long", day: "numeric", month: "short" })}
                </p>
                <ul>{list.map(row)}</ul>
              </li>
            ))}
          </Section>
        )}

        {ready && openCount === 0 && upcoming.length === 0 && doneToday === 0 && (
          <div className="mt-4 rounded-[10px] border border-dashed border-line px-5 py-8 text-center">
            <p className="text-[15px]">{t("Nothing planned yet.")}</p>
            <p className="mt-1 text-sm text-muted">{t("Write down the first thing on your mind. You can sort it later.")}</p>
            <Button variant="primary" className="mt-4" onClick={() => setQuickAdd(true)}>
              <Plus size={16} strokeWidth={2} /> {t("Add task")}
            </Button>
          </div>
        )}
      </div>

      <div className="pointer-events-none fixed inset-y-0 right-0 z-40 flex lg:z-30">
        <AnimatePresence>
          {selected && (
            <NodePanel
              node={selected}
              universe={selectedUniverse}
              blocked={blocked.has(selected.id)}
              autoFocusTitle={false}
              onClose={() => setSelectedId(null)}
              onOpen={setSelectedId}
              onDelete={() => setConfirmDelete(selected.id)}
              onAddChild={
                selected.universeId
                  ? async () => setSelectedId(await createNode(selected.universeId, { parentId: selected.id }))
                  : undefined
              }
            />
          )}
        </AnimatePresence>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title={t("Delete task?")}
        message={t("“{title}” and its notes will be deleted.", { title: confirmDelete ? allNodes[confirmDelete]?.title ?? "" : "" })}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setSelectedId(null);
          await deleteNodes([confirmDelete]);
          toast(t("Task deleted"));
        }}
      />
    </div>
  );
}

function Section({ title, tone, children }: { title: string; tone?: "danger"; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className={`mb-1.5 px-1 text-sm font-semibold ${tone === "danger" ? "text-danger" : ""}`}>{title}</h2>
      <ul className="divide-y divide-line rounded-[10px] border border-line bg-paper">{children}</ul>
    </section>
  );
}

function TaskRow({
  n,
  universe,
  blocked,
  use24h,
  active,
  onOpen,
  onToggle,
}: {
  n: TaskNode;
  universe?: Universe;
  blocked: boolean;
  use24h: boolean;
  active: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const t = useT();
  const w = describeWhen(n, use24h);
  return (
    <motion.li layout="position" transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && onOpen()}
        className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 transition-colors first:rounded-t-[10px] last:rounded-b-[10px] ${
          active ? "bg-sunken" : "hover:bg-sunken/60"
        }`}
      >
        <CheckButton done={n.status === "done"} disabled={blocked} onToggle={onToggle} size={22} />
        <div className="min-w-0 flex-1">
          <p className={`truncate text-[15px] ${n.status === "done" ? "text-muted line-through" : ""}`}>
            {n.status === "doing" && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" title={t("In progress")} />}
            {n.title || t("Untitled")}
          </p>
          <p className="flex items-center gap-1.5 truncate text-xs text-muted">
            <ProjectLabel universe={universe} small />
            {n.estimateMin ? (
              <span className="ml-1 flex items-center gap-0.5">
                <Timer size={11} strokeWidth={2} /> {formatEstimate(n.estimateMin)}
              </span>
            ) : null}
            {n.checklist.length > 0 && (
              <span className="tabular ml-1 flex items-center gap-0.5">
                <ListChecks size={11} strokeWidth={2} /> {n.checklist.filter((c) => c.done).length}/{n.checklist.length}
              </span>
            )}
            {blocked && (
              <>
                <Lock size={11} strokeWidth={2} className="ml-1" /> {t("waiting on an earlier task")}
              </>
            )}
          </p>
        </div>
        {n.priority > 0 && n.priority <= 2 && (
          <span className={`flex shrink-0 items-center gap-0.5 text-xs ${priorityTone(n.priority)}`} title={t(priorityLabel(n) ?? "")}>
            <Flag size={12} strokeWidth={2} />
            {PRIORITIES.find((p) => p.value === n.priority)?.short}
          </span>
        )}
        {n.startTime && <span className="tabular shrink-0 text-sm text-muted">{formatTime(n.startTime, use24h)}</span>}
        {!n.startTime && w?.overdue && !(n.priority > 0 && n.priority <= 2) && (
          <Icon name="flag" size={14} className="shrink-0 text-danger" />
        )}
      </div>
    </motion.li>
  );
}

/** Project dot + name, or "Inbox" for tasks that aren't sorted yet. */
function ProjectLabel({ universe, small = false }: { universe?: Universe; small?: boolean }) {
  const t = useT();
  return universe ? (
    <>
      <span aria-hidden className={`${small ? "h-1.5 w-1.5" : "h-2 w-2"} shrink-0 rounded-full`} style={{ background: universe.color }} />
      {universe.name}
    </>
  ) : (
    <>
      <Inbox size={small ? 11 : 12} strokeWidth={2} className="shrink-0" />
      {t("Inbox")}
    </>
  );
}
