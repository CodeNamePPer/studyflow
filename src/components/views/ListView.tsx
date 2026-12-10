"use client";

import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, ChevronDown, Lock, Paperclip, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { CheckButton } from "@/components/tree/nodes";
import type { WorkspaceApi } from "@/components/tree/Workspace";
import { addDays, describeWhen, isOverdue, toDateStr, todayStr } from "@/lib/time";
import type { TaskNode } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { Icon } from "@/lib/icons";
import { useT } from "@/lib/i18n/useT";

type SectionId = "overdue" | "today" | "upcoming" | "someday" | "done";
const SECTIONS: { id: SectionId; title: string; empty?: string }[] = [
  { id: "overdue", title: "Overdue" },
  { id: "today", title: "Today", empty: "Nothing planned for today." },
  { id: "upcoming", title: "Upcoming" },
  { id: "someday", title: "No date" },
  { id: "done", title: "Done" },
];

const sortKey = (n: TaskNode) => `${n.date ?? "9999"}${n.startTime ?? "99:99"}${n.title}`;

function sectionOf(n: TaskNode, today: string): SectionId {
  if (n.status === "done") return "done";
  if (!n.date) return "someday";
  if (n.date < today || (n.date === today && isOverdue(n))) return "overdue";
  if (n.date === today) return "today";
  return "upcoming";
}

export function ListView({ api }: { api: WorkspaceApi }) {
  const t = useT();
  const { nodes, edges, blocked, matches, selectedId, open, addTask } = api;
  const use24h = useSettings((s) => s.use24h);
  const updateNode = useUniverseStore((s) => s.updateNode);
  const [showDone, setShowDone] = useState(false);
  const [draft, setDraft] = useState("");
  const [when, setWhen] = useState<"none" | "today" | "tomorrow">("today");

  const today = todayStr();
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const grouped = useMemo(() => {
    const g: Record<SectionId, TaskNode[]> = { overdue: [], today: [], upcoming: [], someday: [], done: [] };
    for (const n of nodes) if (n.kind === "task" && matches(n)) g[sectionOf(n, today)].push(n);
    for (const k of Object.keys(g) as SectionId[]) g[k].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    return g;
  }, [nodes, matches, today]);

  const waitingOn = (n: TaskNode) =>
    edges
      .filter((e) => e.target === n.id && e.kind !== "group")
      .map((e) => byId.get(e.source))
      .filter((p): p is TaskNode => !!p && p.kind !== "main" && p.status !== "done")
      .map((p) => p.title);

  const submit = async () => {
    const title = draft.trim();
    if (!title) return;
    const date = when === "today" ? today : when === "tomorrow" ? toDateStr(addDays(new Date(), 1)) : null;
    setDraft("");
    await addTask({ patch: { title, date } });
  };

  return (
    <div className="absolute inset-0 overflow-y-auto bg-paper pb-[calc(6rem+env(safe-area-inset-bottom,0px))] text-ink lg:pb-10">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="mb-8 flex flex-col gap-2 rounded-[10px] border border-line bg-paper p-2 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-2 px-2">
            <Plus size={20} strokeWidth={2} className="shrink-0 text-muted" />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t("Add a task and press Enter")}
              aria-label={t("New task title")}
              className="h-10 w-full bg-transparent text-[15px] font-medium outline-none placeholder:font-medium placeholder:text-ink/45"
            />
          </div>
          <div className="flex items-center gap-1.5 px-1 sm:px-0" role="radiogroup" aria-label={t("When")}>
            {(["today", "tomorrow", "none"] as const).map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={when === w}
                onClick={() => setWhen(w)}
                className={`rounded-full border border-line px-3 py-1 text-xs font-medium transition ${
                  when === w ? "bg-ink text-paper" : "bg-paper hover:bg-ink/5"
                }`}
              >
                {w === "today" ? t("Today") : w === "tomorrow" ? t("Tomorrow") : t("No date")}
              </button>
            ))}
          </div>
        </form>

        {SECTIONS.map(({ id, title, empty }) => {
          const items = grouped[id];
          if (!items.length && !empty) return null;
          const isDone = id === "done";
          const collapsed = isDone && !showDone;
          return (
            <section key={id} className="mb-7">
              <h2 className="mb-2.5 flex items-baseline gap-2">
                {isDone ? (
                  <button
                    type="button"
                    onClick={() => setShowDone((v) => !v)}
                    aria-expanded={!collapsed}
                    className="flex items-center gap-1.5 font-sfx text-base"
                  >
                    {t(title)}
                    <ChevronDown size={20} strokeWidth={2} className={`transition-transform ${collapsed ? "-rotate-90" : ""}`} />
                  </button>
                ) : (
                  <span className={`font-sfx text-base ${id === "overdue" ? "text-danger" : ""}`}>{t(title)}</span>
                )}
                <span className="text-sm font-medium text-muted">{items.length}</span>
              </h2>
              {!items.length && empty && <p className="text-sm text-muted">{t(empty)}</p>}
              {!collapsed && (
                <ul className="space-y-2">
                  <AnimatePresence initial={false}>
                    {items.map((n) => {
                      const w = describeWhen(n, use24h);
                      const isBlocked = blocked.has(n.id);
                      const waits = isBlocked ? waitingOn(n) : [];
                      return (
                        <motion.li
                          key={n.id}
                          layout="position"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, transition: { duration: 0.18 } }}
                          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        >
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => open(n.id)}
                            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && open(n.id)}
                            className={`group flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition hover:bg-sunken/60 ${
                              selectedId === n.id ? "bg-sunken" : isBlocked ? "tone-hatch bg-tone/60" : "bg-paper"
                            }`}
                          >
                            <CheckButton
                              done={n.status === "done"}
                              disabled={isBlocked}
                              onToggle={() => updateNode(n.id, { status: n.status === "done" ? "todo" : "done" })}
                            />
                            {n.color && <span className="h-6 w-1.5 shrink-0 rounded-full border border-line" style={{ background: n.color }} />}
                            <div className="min-w-0 flex-1">
                              <p className={`truncate text-[15px] font-semibold ${n.status === "done" ? "text-muted line-through" : ""}`}>
                                <Icon name={n.icon} size={15} className="mr-1.5 inline -translate-y-px" />
                                {n.title || t("Untitled")}
                              </p>
                              {isBlocked && waits.length > 0 && (
                                <p className="flex items-center gap-1 truncate text-xs font-medium text-muted">
                                  <Lock size={11} strokeWidth={2} /> {t("Waiting on {tasks}", { tasks: waits.join(", ") })}
                                </p>
                              )}
                            </div>
                            {n.status === "doing" && (
                              <span className="hidden shrink-0 rounded-full border border-line bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent sm:inline">
                                {t("Doing")}
                              </span>
                            )}
                            {n.links.length > 0 && (
                              <span
                                className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-muted"
                                title={t("{n} attachment(s)", { n: n.links.length })}
                              >
                                <Paperclip size={12} strokeWidth={2} />
                                {n.links.length}
                              </span>
                            )}
                            {w && (
                              <span
                                className={`flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ${
                                  w.overdue ? "bg-danger text-white" : "text-ink/70"
                                }`}
                              >
                                <CalendarClock size={12} strokeWidth={2} />
                                <span className="max-w-32 truncate">{w.label}</span>
                              </span>
                            )}
                          </div>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )}
            </section>
          );
        })}

        {nodes.filter((n) => n.kind === "task").length === 0 && (
          <p className="mt-10 text-center text-sm font-medium text-muted">{t("No tasks yet. Type one above to get started.")}</p>
        )}
      </div>
    </div>
  );
}
