"use client";

import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, Check, Inbox, Settings2, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { NodePanel } from "@/components/panel/NodePanel";
import { CheckButton } from "@/components/tree/nodes";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useNow } from "@/lib/hooks";
import { parseCapture } from "@/lib/nlp/parse";
import { addDays, describeWhen, toDateStr } from "@/lib/time";
import type { TaskNode, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { plural, useT, type T } from "@/lib/i18n/useT";

const ago = (iso: string, now: number, t: T) => {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (mins < 1) return t("just now");
  if (mins < 60) return t("{mins} min ago", { mins });
  const h = Math.round(mins / 60);
  if (h < 24) return t("{h} h ago", { h });
  const d = Math.round(h / 24);
  return plural(t, d, "{n} day ago", "{n} days ago");
};

/**
 * Everything captured without a project. Sorting it should take seconds:
 * pick a project per row (or press 1–9), or select several and act on them together.
 */
export function InboxView() {
  const t = useT();
  const ready = useUniverseStore((s) => s.ready);
  const universes = useUniverseStore((s) => s.universes);
  const allNodes = useUniverseStore((s) => s.nodes);
  const { createNode, updateNode, patchNodes, moveToProject, deleteNodes } = useUniverseStore.getState();
  const use24h = useSettings((s) => s.use24h);
  const openSettings = useUI((s) => s.openSettings);
  const now = useNow();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [draft, setDraft] = useState("");

  const projects = useMemo(() => Object.values(universes).sort((a, b) => a.name.localeCompare(b.name)), [universes]);
  const items = useMemo(
    () =>
      Object.values(allNodes)
        .filter((n) => n.kind === "task" && n.universeId === null && n.status !== "done")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [allNodes],
  );
  // forget selections of items that left the Inbox
  const live = useMemo(() => new Set([...selected].filter((id) => items.some((n) => n.id === id))), [selected, items]);

  const move = async (ids: string[], projectId: string | null) => {
    if (!ids.length) return;
    await moveToProject(ids, projectId);
    const name = projectId ? universes[projectId]?.name ?? "" : t("Inbox");
    toast(ids.length > 1 ? t("Moved {n} tasks to {name}", { n: ids.length, name }) : t("Moved to {name}", { name }), "success");
    setSelected(new Set());
  };
  const schedule = async (ids: string[], date: string | null) => {
    await patchNodes(ids.map((id) => ({ id, patch: date ? { date } : { date: null, startTime: null, endTime: null } })), true);
    setSelected(new Set());
  };
  const finish = async (ids: string[]) => {
    for (const id of ids) await updateNode(id, { status: "done" });
    toast(ids.length > 1 ? t("{n} tasks done", { n: ids.length }) : t("Done"), "success");
    setSelected(new Set());
  };

  const addDraft = async () => {
    const text = draft.trim();
    if (!text) return;
    const p = parseCapture(text, { projects: projects.map((u) => ({ id: u.id, name: u.name, code: u.type === "subject" ? u.code : "" })) });
    await createNode(p.projectId, {
      patch: { title: p.title || text, date: p.date, startTime: p.startTime, endTime: p.endTime, priority: p.priority },
    });
    if (p.projectId) toast(t("Added to {name}", { name: universes[p.projectId]?.name ?? "" }), "success");
    setDraft("");
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const opened = openId ? allNodes[openId] : undefined;
  const today = now ? toDateStr(new Date(now)) : "";
  const tomorrow = now ? toDateStr(addDays(new Date(now), 1)) : "";

  return (
    <div className="flex min-h-dvh">
      <div className="mx-auto w-full max-w-[760px] px-5 pb-40 pt-12 sm:px-8 lg:pt-14">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{t("Inbox")}</h1>
            <p className="mt-1 text-[15px] text-muted">
              {t("Things you wrote down without a project. Give each one a home, or just get it done.")}
            </p>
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void addDraft();
          }}
          className="mb-6 flex items-center gap-2 rounded-[10px] border border-line bg-paper px-3"
        >
          <Inbox size={16} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("Write it down, sort it later")}
            aria-label={t("Add to Inbox")}
            className="h-11 w-full bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
        </form>

        {ready && items.length > 0 && (
          <>
            <div className="mb-1.5 flex items-center justify-between px-1 text-xs text-muted">
              <span>{t("{n} to sort", { n: items.length })}</span>
              <span className="hidden sm:inline">{t("Focus a row and press 1–9 to move it")}</span>
            </div>
            <ul className="divide-y divide-line rounded-[10px] border border-line bg-paper">
              <AnimatePresence initial={false}>
                {items.map((n) => (
                  <InboxRow
                    key={n.id}
                    n={n}
                    projects={projects}
                    when={describeWhen(n, use24h)?.label ?? null}
                    captured={now ? ago(n.createdAt, now, t) : ""}
                    selected={live.has(n.id)}
                    onSelect={() => toggle(n.id)}
                    onOpen={() => setOpenId(n.id)}
                    onMove={(pid) => void move([n.id], pid)}
                    onDone={() => void finish([n.id])}
                    onDelete={() => setConfirmDelete([n.id])}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </>
        )}

        {ready && items.length === 0 && (
          <div className="rounded-[10px] border border-dashed border-line px-5 py-10 text-center">
            <p className="text-[15px]">{t("Inbox is clear.")}</p>
            <p className="mt-1 text-sm text-muted">{t("Anything you add without a project lands here, ready to sort later.")}</p>
          </div>
        )}
      </div>

      {/* bulk actions: appear only while something is selected */}
      <AnimatePresence>
        {live.size > 0 && (
          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed inset-x-3 bottom-[calc(var(--bottom-nav-h)+12px)] z-30 mx-auto flex max-w-[720px] flex-wrap items-center gap-2 rounded-[10px] bg-ink px-3 py-2 text-paper shadow-ink-lg lg:bottom-6 lg:left-[calc(var(--sidebar-w,15rem)+12px)] ${
              opened ? "lg:right-[calc(440px+12px)]" : "lg:right-3"
            }`}
            role="toolbar"
            aria-label={t("Selected tasks")}
          >
            <span className="mr-1 text-sm font-medium">{t("{n} selected", { n: live.size })}</span>
            <select
              aria-label={t("Move selected to project")}
              value=""
              onChange={(e) => e.target.value && void move([...live], e.target.value)}
              className="h-8 rounded-md bg-paper/10 px-2 text-sm text-paper outline-none"
            >
              <option value="">{t("Move to…")}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id} className="text-ink">
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => void schedule([...live], today)} className="h-8 rounded-md px-2 text-sm hover:bg-paper/10">
              {t("Today")}
            </button>
            <button type="button" onClick={() => void schedule([...live], tomorrow)} className="h-8 rounded-md px-2 text-sm hover:bg-paper/10">
              {t("Tomorrow")}
            </button>
            <button type="button" onClick={() => void finish([...live])} className="flex h-8 items-center gap-1 rounded-md px-2 text-sm hover:bg-paper/10">
              <Check size={15} strokeWidth={2} /> {t("Done")}
            </button>
            <button type="button" onClick={() => setConfirmDelete([...live])} className="flex h-8 items-center gap-1 rounded-md px-2 text-sm hover:bg-paper/10">
              <Trash2 size={15} strokeWidth={2} /> {t("Delete")}
            </button>
            <button
              type="button"
              aria-label={t("Clear selection")}
              onClick={() => setSelected(new Set())}
              className="ml-auto grid h-8 w-8 place-items-center rounded-md hover:bg-paper/10"
            >
              <X size={16} strokeWidth={2} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none fixed inset-y-0 right-0 z-40 flex lg:z-30">
        <AnimatePresence>
          {opened && (
            <NodePanel
              node={opened}
              universe={opened.universeId ? universes[opened.universeId] : undefined}
              blocked={false}
              autoFocusTitle={false}
              onClose={() => setOpenId(null)}
              onOpen={setOpenId}
              onDelete={() => setConfirmDelete([opened.id])}
            />
          )}
        </AnimatePresence>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title={confirmDelete && confirmDelete.length > 1 ? t("Delete {n} tasks?", { n: confirmDelete.length }) : t("Delete task?")}
        message={t("Deleted tasks can’t be brought back.")}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          if (openId && confirmDelete.includes(openId)) setOpenId(null);
          await deleteNodes(confirmDelete);
          setSelected(new Set());
          toast(confirmDelete.length > 1 ? t("Tasks deleted") : t("Task deleted"));
        }}
      />
    </div>
  );
}

function InboxRow({
  n,
  projects,
  when,
  captured,
  selected,
  onSelect,
  onOpen,
  onMove,
  onDone,
  onDelete,
}: {
  n: TaskNode;
  projects: Universe[];
  when: string | null;
  captured: string;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onMove: (projectId: string) => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter") onOpen();
          else if (e.key === " ") {
            e.preventDefault();
            onSelect();
          } else if (e.key === "Delete" || e.key === "Backspace") onDelete();
          // 1–9 send the focused row to that project (same order as the menu)
          else if (/^[1-9]$/.test(e.key) && projects[Number(e.key) - 1]) onMove(projects[Number(e.key) - 1].id);
        }}
        className={`group flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 transition-colors first:rounded-t-[10px] last:rounded-b-[10px] ${
          selected ? "bg-sunken" : "hover:bg-sunken/60"
        }`}
      >
        <input
          type="checkbox"
          checked={selected}
          aria-label={t("Select “{title}”", { title: n.title })}
          onClick={(e) => e.stopPropagation()}
          onChange={onSelect}
          className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--ink)]"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px]">{n.title || t("Untitled")}</p>
          <p className="flex items-center gap-2 text-xs text-muted">
            {when && (
              <span className="flex items-center gap-1">
                <CalendarDays size={12} strokeWidth={2} /> {when}
              </span>
            )}
            <span>{captured}</span>
          </p>
        </div>
        <select
          aria-label={t("Move “{title}” to a project", { title: n.title })}
          value=""
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => e.target.value && onMove(e.target.value)}
          className="hidden h-8 max-w-40 rounded-md border border-line bg-paper px-2 text-sm text-muted outline-none hover:text-ink focus:border-ink sm:block"
        >
          <option value="">{t("Move to…")}</option>
          {projects.map((p, i) => (
            <option key={p.id} value={p.id}>
              {i < 9 ? `${i + 1}  ` : ""}
              {p.name}
            </option>
          ))}
        </select>
        <CheckButton done={false} onToggle={onDone} size={22} />
      </div>
    </motion.li>
  );
}
