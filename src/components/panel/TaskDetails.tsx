"use client";

import { AnimatePresence, motion } from "motion/react";
import { Flag, GraduationCap, GripVertical, ListPlus, Plus, Timer, X } from "lucide-react";
import { nanoid } from "nanoid";
import { useState } from "react";
import { PRIORITIES, type ChecklistItem, type Priority, type TaskNode } from "@/lib/types";
import { SUBMISSION_STEPS } from "@/lib/study";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

/** Priority color: only the top two get a color, the rest stay quiet. */
export const priorityTone = (p: Priority) => (p === 1 ? "text-danger" : p === 2 ? "text-warning" : "text-muted");

const ESTIMATES = [15, 30, 60, 90, 120, 180];
export const formatEstimate = (min: number) =>
  min < 60 ? `${min}m` : min % 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min / 60}h`;

/** Priority and time estimate, side by side. Both optional. */
export function PriorityEstimate({ node }: { node: TaskNode }) {
  const t = useT();
  const updateNode = useUniverseStore((s) => s.updateNode);
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1">
        <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
          <Flag size={12} strokeWidth={2} /> {t("Priority")}
        </span>
        <select
          value={node.priority}
          onChange={(e) => updateNode(node.id, { priority: Number(e.target.value) as Priority })}
          className={`h-9 w-full rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink ${priorityTone(node.priority)}`}
        >
          <option value={0}>{t("None")}</option>
          {PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {t(p.label)}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1">
        <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
          <Timer size={12} strokeWidth={2} /> {t("Takes about")}
        </span>
        <select
          value={node.estimateMin ?? ""}
          onChange={(e) => updateNode(node.id, { estimateMin: e.target.value ? Number(e.target.value) : null })}
          className="h-9 w-full rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
        >
          <option value="">{t("Not sure")}</option>
          {[...new Set([...ESTIMATES, ...(node.estimateMin ? [node.estimateMin] : [])])]
            .sort((a, b) => a - b)
            .map((m) => (
              <option key={m} value={m}>
                {formatEstimate(m)}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}

/** Marks a task as something to hand in, and offers ready-made hand-in steps. */
export function AssignmentToggle({ node }: { node: TaskNode }) {
  const t = useT();
  const updateNode = useUniverseStore((s) => s.updateNode);
  const on = node.taskType === "assignment";
  const missing = SUBMISSION_STEPS.filter((step) => !node.checklist.some((c) => c.text === step || c.text === t(step)));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={on}
          onChange={() => updateNode(node.id, { taskType: on ? "task" : "assignment" })}
          className="h-4 w-4 cursor-pointer accent-[var(--ink)]"
        />
        <GraduationCap size={15} strokeWidth={2} className="text-muted" aria-hidden />
        {t("Assignment (something to hand in)")}
      </label>
      {on && missing.length > 0 && (
        <button
          type="button"
          onClick={() =>
            updateNode(node.id, { checklist: [...node.checklist, ...missing.map((text) => ({ id: nanoid(10), text: t(text), done: false }))] })
          }
          className="ml-auto flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-xs font-medium hover:bg-ink/5"
        >
          <ListPlus size={13} strokeWidth={2} /> {t("Add hand-in steps")}
        </button>
      )}
    </div>
  );
}

/** Small steps inside a task. Enter adds the next one; Backspace on an empty step removes it. */
export function Checklist({ node }: { node: TaskNode }) {
  const t = useT();
  const updateNode = useUniverseStore((s) => s.updateNode);
  const [draft, setDraft] = useState("");
  const items = node.checklist;
  const done = items.filter((i) => i.done).length;

  const save = (next: ChecklistItem[]) => updateNode(node.id, { checklist: next });
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    save([...items, { id: nanoid(10), text, done: false }]);
    setDraft("");
  };

  return (
    <section className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">{t("Checklist")}</span>
        {items.length > 0 && (
          <span className="tabular text-xs text-muted">
            {done}/{items.length}
          </span>
        )}
      </div>
      {items.length > 0 && (
        <div className="h-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
          <div className="h-full rounded-full bg-success transition-[width] duration-300" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      <ul>
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.li
              key={item.id}
              layout="position"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.15 }}
              className="group flex items-center gap-2 rounded-md py-0.5 pr-1 hover:bg-sunken/60"
            >
              <GripVertical size={14} className="shrink-0 text-transparent" aria-hidden />
              <input
                type="checkbox"
                checked={item.done}
                aria-label={item.done ? t("Mark “{text}” not done", { text: item.text }) : t("Mark “{text}” done", { text: item.text })}
                onChange={() => save(items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))}
                className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--success)]"
              />
              <input
                value={item.text}
                aria-label={t("Step")}
                onChange={(e) => save(items.map((i) => (i.id === item.id ? { ...i, text: e.target.value } : i)))}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !item.text) {
                    e.preventDefault();
                    save(items.filter((i) => i.id !== item.id));
                  }
                }}
                className={`h-8 min-w-0 flex-1 bg-transparent text-sm outline-none ${item.done ? "text-muted line-through" : ""}`}
              />
              <button
                type="button"
                aria-label={t("Remove “{text}”", { text: item.text })}
                onClick={() => save(items.filter((i) => i.id !== item.id))}
                className="grid h-7 w-7 shrink-0 place-items-center rounded text-muted opacity-0 hover:bg-paper hover:text-ink focus:opacity-100 group-hover:opacity-100"
              >
                <X size={14} strokeWidth={2} />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="flex items-center gap-2 pl-[22px]"
      >
        <Plus size={16} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={items.length ? t("Add another step") : t("Break it into steps")}
          aria-label={t("New step")}
          className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
      </form>
    </section>
  );
}
