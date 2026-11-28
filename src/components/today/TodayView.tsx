"use client";

import { AnimatePresence, motion } from "motion/react";
import { Inbox, Lock, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { NodePanel } from "@/components/panel/NodePanel";
import { CheckButton } from "@/components/tree/nodes";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/lib/icons";
import { blockedSet } from "@/lib/task-logic";
import { useNow } from "@/lib/hooks";
import { addDays, describeWhen, formatTime, isOverdue, parseDate, toDateStr } from "@/lib/time";
import type { TaskNode, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

const byTime = (a: TaskNode, b: TaskNode) =>
  `${a.date ?? ""}${a.startTime ?? "99:99"}`.localeCompare(`${b.date ?? ""}${b.startTime ?? "99:99"}`);

/**
 * The first screen: what needs you today, across every project.
 * "Do first" is picked by a visible rule (overdue → in progress → earliest today), never silently.
 */
export function TodayView() {
  const ready = useUniverseStore((s) => s.ready);
  const universes = useUniverseStore((s) => s.universes);
  const allNodes = useUniverseStore((s) => s.nodes);
  const allEdges = useUniverseStore((s) => s.edges);
  const { updateNode, createNode, deleteNodes } = useUniverseStore.getState();
  const lockFlow = useSettings((s) => s.lockFlow);
  const use24h = useSettings((s) => s.use24h);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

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
    const overdue = open.filter((n) => n.date && (n.date < today || (n.date === today && isOverdue(n)))).sort(byTime);
    const todayList = open.filter((n) => n.date === today && !overdue.includes(n)).sort(byTime);
    const week = toDateStr(addDays(parseDate(today), 7));
    const upcoming = open.filter((n) => n.date && n.date > today && n.date <= week).sort(byTime);
    const doneToday = tasks.filter((n) => n.status === "done" && n.date === today).length;
    return { overdue, todayList, upcoming, doneToday };
  }, [tasks, today]);

  const doFirst = useMemo(() => {
    const pick = (list: TaskNode[]) => list.find((n) => !blocked.has(n.id));
    const o = pick(overdue);
    if (o)
      return {
        node: o,
        reason:
          o.date === today
            ? `Was due ${o.startTime ? `at ${formatTime(o.endTime ?? o.startTime, use24h)} ` : ""}today`
            : `Overdue since ${parseDate(o.date!).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}`,
      };
    const doing = pick([...todayList, ...upcoming].filter((n) => n.status === "doing"));
    if (doing) return { node: doing, reason: "You already started this one" };
    const t = pick(todayList);
    if (t) return { node: t, reason: t.startTime ? `Planned for ${formatTime(t.startTime, use24h)} today` : "Due today, nothing earlier is waiting" };
    return null;
  }, [overdue, todayList, upcoming, blocked, use24h, today]);

  const upcomingByDay = useMemo(() => {
    const m = new Map<string, TaskNode[]>();
    for (const n of upcoming) m.set(n.date!, [...(m.get(n.date!) ?? []), n]);
    return [...m.entries()];
  }, [upcoming]);

  const weekday = now ? new Date(now).toLocaleDateString(undefined, { weekday: "long" }) : "";
  const dateLabel = now ? new Date(now).toLocaleDateString(undefined, { day: "numeric", month: "long" }) : "";
  const openCount = overdue.length + todayList.length;
  const summary =
    openCount === 0
      ? doneToday
        ? `All done for today. ${doneToday} finished.`
        : "Nothing due today."
      : `${todayList.length} due today${overdue.length ? `, ${overdue.length} overdue` : ""}${doneToday ? `, ${doneToday} done` : ""}.`;

  const projectOf = (n: TaskNode) => (n.universeId ? universes[n.universeId] : undefined);
  const selected = selectedId ? allNodes[selectedId] : undefined;
  const selectedUniverse = selected ? projectOf(selected) : undefined;

  const row = (n: TaskNode) => <TaskRow key={n.id} n={n} universe={projectOf(n)} blocked={blocked.has(n.id)} use24h={use24h} active={n.id === selectedId} onOpen={() => setSelectedId(n.id)} onToggle={() => updateNode(n.id, { status: n.status === "done" ? "todo" : "done" })} />;

  return (
    <div className="flex min-h-dvh">
      <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-10 sm:px-8 lg:pt-14">
        <header className="mb-10">
          <p className="min-h-5 text-sm text-muted">{weekday}</p>
          <h1 className="mt-1 min-h-[1.25em] text-[32px] font-semibold leading-tight tracking-[-0.02em] sm:text-[40px]">
            {dateLabel ? <span className="highlight highlight-draw">{dateLabel}</span> : <span className="sr-only">Today</span>}
          </h1>
          {ready && <p className="mt-3 text-[15px] text-muted">{summary}</p>}
        </header>

        {ready && doFirst && (
          <section aria-labelledby="do-first" className="mb-10">
            <h2 id="do-first" className="mb-2 text-sm font-semibold">
              Do first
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

        {ready && overdue.length > 0 && <Section title="Overdue" tone="danger">{overdue.map(row)}</Section>}
        {ready && todayList.length > 0 && <Section title="Today">{todayList.map(row)}</Section>}
        {ready && upcomingByDay.length > 0 && (
          <Section title="Next 7 days">
            {upcomingByDay.map(([day, list]) => (
              <li key={day} className="pt-2 first:pt-0">
                <p className="mb-1 px-1 text-xs text-muted">
                  {parseDate(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}
                </p>
                <ul>{list.map(row)}</ul>
              </li>
            ))}
          </Section>
        )}

        {ready && openCount === 0 && upcoming.length === 0 && doneToday === 0 && (
          <div className="mt-4 rounded-[10px] border border-dashed border-line px-5 py-8 text-center">
            <p className="text-[15px]">Nothing planned yet.</p>
            <p className="mt-1 text-sm text-muted">Write down the first thing on your mind. You can sort it later.</p>
            <Button variant="primary" className="mt-4" onClick={() => setQuickAdd(true)}>
              <Plus size={16} strokeWidth={2} /> Add task
            </Button>
          </div>
        )}
      </div>

      <div className="sticky top-0 flex h-dvh shrink-0 empty:hidden">
      <AnimatePresence>
        {selected && (
          <NodePanel
            key={selected.id}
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
        title="Delete task?"
        message={`“${confirmDelete ? allNodes[confirmDelete]?.title : ""}” and its notes will be deleted.`}
        confirmLabel="Delete"
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setSelectedId(null);
          await deleteNodes([confirmDelete]);
          toast("Task deleted");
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
  const w = describeWhen(n, use24h);
  return (
    <motion.li layout="position" transition={{ duration: 0.2 }}>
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
            {n.status === "doing" && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" title="In progress" />}
            {n.title || "Untitled"}
          </p>
          <p className="flex items-center gap-1.5 truncate text-xs text-muted">
            <ProjectLabel universe={universe} small />
            {blocked && (
              <>
                <Lock size={11} strokeWidth={2} className="ml-1" /> waiting on an earlier task
              </>
            )}
          </p>
        </div>
        {n.startTime && <span className="tabular shrink-0 text-sm text-muted">{formatTime(n.startTime, use24h)}</span>}
        {!n.startTime && w?.overdue && <Icon name="flag" size={14} className="shrink-0 text-danger" />}
      </div>
    </motion.li>
  );
}

/** Project dot + name, or "Inbox" for tasks that aren't sorted yet. */
function ProjectLabel({ universe, small = false }: { universe?: Universe; small?: boolean }) {
  return universe ? (
    <>
      <span aria-hidden className={`${small ? "h-1.5 w-1.5" : "h-2 w-2"} shrink-0 rounded-full`} style={{ background: universe.color }} />
      {universe.name}
    </>
  ) : (
    <>
      <Inbox size={small ? 11 : 12} strokeWidth={2} className="shrink-0" />
      Inbox
    </>
  );
}
