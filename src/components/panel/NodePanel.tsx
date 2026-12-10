"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  CalendarCheck2,
  CalendarPlus,
  ChevronsDownUp,
  ChevronsUpDown,
  ExternalLink,
  History,
  Lock,
  Palette,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ColorPicker, IconPicker, inputClass, ShapePicker } from "@/components/ui/Pickers";
import { useIsDesktop } from "@/lib/hooks";
import { addToCalendarUrl, useGoogle } from "@/lib/integrations/google";
import { TASK_COLORS } from "@/lib/seed";
import { addDays, formatDate, fromMinutes, toDateStr, toMinutes, todayStr } from "@/lib/time";
import type { TaskNode, TaskStatus, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { LinkedNotes } from "@/components/notes/LinkedNotes";
import { Attachments } from "./Attachments";
import { AssignmentToggle, Checklist, PriorityEstimate } from "./TaskDetails";
import { subjectLabel } from "@/lib/study";
import { Icon } from "@/lib/icons";
import { tr, useT } from "@/lib/i18n/useT";

const NoteEditor = dynamic(() => import("./NoteEditor"), {
  ssr: false,
  loading: () => <p className="py-6 text-sm font-medium text-muted">{tr("Opening page…")}</p>,
});

const CHOICES: { status: TaskStatus; label: string; active: string }[] = [
  { status: "todo", label: "To do", active: "bg-paper" },
  { status: "doing", label: "Doing", active: "bg-accent text-on-accent" },
  { status: "done", label: "Done", active: "bg-success text-white" },
];

const chip = "rounded-full border border-line px-2.5 py-0.5 text-xs font-medium transition hover:bg-ink/5";

export function NodePanel({
  node,
  universe,
  blocked,
  autoFocusTitle,
  onClose,
  onOpen,
  onDelete,
  onAddChild,
}: {
  node: TaskNode;
  /** missing for Inbox tasks */
  universe?: Universe;
  blocked: boolean;
  autoFocusTitle: boolean;
  onClose: () => void;
  onOpen: (id: string) => void;
  onDelete: () => void;
  /** omitted for Inbox tasks (nothing to branch from yet) */
  onAddChild?: () => void;
}) {
  const t = useT();
  const isMobile = !useIsDesktop();
  const studentMode = useSettings((s) => s.studentMode);
  const openHistory = useUI((s) => s.openHistory);
  const updateNode = useUniverseStore((s) => s.updateNode);
  const deleteEdges = useUniverseStore((s) => s.deleteEdges);
  const allEdges = useUniverseStore((s) => s.edges);
  const allNodes = useUniverseStore((s) => s.nodes);
  const { defaultDuration, defaultShape, google } = useSettings();
  const gConnected = useGoogle((s) => !!s.token);

  const [title, setTitle] = useState(node.title);
  const [customize, setCustomize] = useState(false);
  const [prevNodeId, setPrevNodeId] = useState(node.id);
  if (prevNodeId !== node.id) {
    setPrevNodeId(node.id);
    setTitle(node.title);
    setCustomize(false);
  }
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const isMain = node.kind === "main";

  const { parents, children } = useMemo(() => {
    const edges = Object.values(allEdges);
    return {
      parents: edges.filter((e) => e.target === node.id).map((e) => ({ edge: e, node: allNodes[e.source] })),
      children: edges.filter((e) => e.source === node.id),
    };
  }, [allEdges, allNodes, node.id]);
  const waits = parents.filter((p) => p.edge.kind !== "group" && p.node && p.node.kind !== "main" && p.node.status !== "done");

  useEffect(() => {
    if (autoFocusTitle) titleRef.current?.select();
  }, [autoFocusTitle, node.id]);

  useEffect(() => {
    if (title === node.title) return;
    const timer = setTimeout(() => updateNode(node.id, { title: title.trim() || t("Untitled") }), 400);
    return () => clearTimeout(timer);
  }, [title, node.title, node.id, updateNode, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog]") && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const saveContent = useCallback((doc: unknown[]) => updateNode(node.id, { content: doc }), [updateNode, node.id]);

  const setDate = (date: string | null) =>
    updateNode(node.id, date ? { date } : { date: null, startTime: null, endTime: null });
  const setStart = (startTime: string) => {
    if (!startTime) return updateNode(node.id, { startTime: null, endTime: null });
    const dur = node.startTime && node.endTime ? toMinutes(node.endTime) - toMinutes(node.startTime) : defaultDuration;
    updateNode(node.id, { startTime, endTime: fromMinutes(Math.min(24 * 60 - 1, toMinutes(startTime) + Math.max(dur, 15))) });
  };

  const shell = isMobile
    ? "pointer-events-auto fixed inset-x-0 bottom-0 z-40 h-[88dvh] rounded-t-2xl border-t shadow-ink-lg"
    : "pointer-events-auto relative z-10 h-full w-[380px] shrink-0 border-l shadow-ink-lg lg:w-[440px]";

  const calUrl = !gConnected && node.date ? addToCalendarUrl(node, universe?.name ?? t("Inbox"), defaultDuration) : null;

  return (
    <motion.aside
      aria-label={t("{title} page", { title: node.title })}
      className={`${shell} flex flex-col border-line bg-paper text-ink`}
      initial={isMobile ? { y: "100%" } : { x: 24, opacity: 0 }}
      animate={isMobile ? { y: 0 } : { x: 0, opacity: 1 }}
      exit={isMobile ? { y: "100%" } : { x: 24, opacity: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      {isMobile && <div aria-hidden className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-ink/30" />}

      <div className="flex items-start gap-3 border-b border-line px-4 pb-3 pt-3">
        <button
          type="button"
          aria-label={t("Change icon, color and shape")}
          onClick={() => setCustomize((v) => !v)}
          className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-line text-ink shadow-ink-sm transition hover:bg-sunken"
          style={{ background: node.color || "var(--paper)" }}
        >
          <Icon name={node.icon} size={28} />
        </button>
        <textarea
          ref={titleRef}
          rows={1}
          aria-label={t("Task name")}
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ""))}
          className="field-sizing-content min-h-14 flex-1 resize-none bg-transparent py-2 font-sfx text-[22px] leading-tight outline-none"
        />
        <div className="flex shrink-0 items-center gap-0.5">
          {!isMain && (
            <button
              type="button"
              aria-label={t("Task history")}
              title={t("Task history")}
              onClick={() => openHistory({ entityType: "task", entityId: node.id, title: node.title })}
              className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <History size={18} strokeWidth={2} />
            </button>
          )}
          <button type="button" aria-label={t("Close page")} onClick={onClose} className="grid h-10 w-10 place-items-center rounded-md hover:bg-ink/5">
            <X size={22} strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] pt-4 lg:pb-10">
        <AnimatePresence initial={false}>
          {customize && (
            <motion.section
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="mb-5 space-y-3 overflow-hidden rounded-lg border border-line p-3"
            >
              <p className="flex items-center gap-1.5 text-xs font-semibold">
                <Palette size={14} /> {t("Icon")}
              </p>
              <IconPicker value={node.icon} onChange={(icon) => updateNode(node.id, { icon })} />
              {!isMain && (
                <>
                  <p className="text-xs font-semibold">{t("Color")}</p>
                  <ColorPicker value={node.color} colors={TASK_COLORS} custom onChange={(color) => updateNode(node.id, { color })} />
                  <p className="text-xs font-semibold">{t("Card shape")}</p>
                  <ShapePicker value={node.shape} allowDefault onChange={(shape) => updateNode(node.id, { shape })} />
                  <p className="text-[11px] text-muted">{t("Default follows Settings ({shape}).", { shape: defaultShape })}</p>
                </>
              )}
            </motion.section>
          )}
        </AnimatePresence>

        {isMain ? (
          <p className="mb-5 rounded-lg bg-sunken p-3 text-sm leading-relaxed">
            {t("This is the Main node of")} <b>{universe?.name}</b>. {t("Tasks that branch straight from it can start any time.")}
          </p>
        ) : (
          <section className="mb-5 space-y-4">
            {blocked && (
              <div className="tone-hatch flex gap-3 rounded-lg border border-line bg-tone p-3">
                <Lock size={20} strokeWidth={2} className="mt-0.5 shrink-0" />
                <p className="text-sm leading-relaxed">
                  <b>{t("Waiting.")}</b> {t("Finish {tasks} first.", { tasks: waits.map((w) => `“${w.node?.title}”`).join(t(" and ")) })}
                </p>
              </div>
            )}
            <ProjectPicker node={node} />
            <div role="radiogroup" aria-label={t("Status")} className="grid grid-cols-3 gap-2">
              {CHOICES.map((c) => {
                const active = node.status === c.status;
                return (
                  <button
                    key={c.status}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={blocked && c.status !== "todo"}
                    onClick={() => !active && updateNode(node.id, { status: c.status })}
                    className={`rounded-md border border-line px-1 py-2.5 text-sm font-semibold transition disabled:opacity-35 ${
                      active ? `${c.active} border-transparent` : "bg-paper text-muted hover:text-ink"
                    }`}
                  >
                    {t(c.label)}
                  </button>
                );
              })}
            </div>

            {studentMode && <AssignmentToggle node={node} />}
            <PriorityEstimate node={node} />

            {/* schedule */}
            <div className="space-y-2.5 rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-semibold">{t("When")}</span>
                <button type="button" className={chip} onClick={() => setDate(todayStr())}>
                  {t("Today")}
                </button>
                <button type="button" className={chip} onClick={() => setDate(toDateStr(addDays(new Date(), 1)))}>
                  {t("Tomorrow")}
                </button>
                <button type="button" className={chip} onClick={() => setDate(toDateStr(addDays(new Date(), 7)))}>
                  {t("Next week")}
                </button>
                {node.date && (
                  <button
                    type="button"
                    className={chip}
                    title={t("Move to the next day, keeping the time")}
                    onClick={() => {
                      const next = toDateStr(addDays(new Date(node.date + "T00:00:00"), 1));
                      updateNode(node.id, { date: next });
                      toast(t("Moved to {date}", { date: formatDate(next, { weekday: "short", day: "numeric", month: "short" }) }));
                    }}
                  >
                    {t("+1 day")}
                  </button>
                )}
                {node.date && (
                  <button type="button" className={`${chip} text-danger`} onClick={() => setDate(null)}>
                    {t("Clear")}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="col-span-2 space-y-1">
                  <span className="text-[11px] font-medium text-muted">{t("Date")}</span>
                  <input type="date" value={node.date ?? ""} onChange={(e) => setDate(e.target.value || null)} className={`${inputClass} min-w-0 px-2 text-sm`} />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-muted">{t("Start")}</span>
                  <input
                    type="time"
                    step={300}
                    disabled={!node.date}
                    value={node.startTime ?? ""}
                    onChange={(e) => setStart(e.target.value)}
                    className={`${inputClass} min-w-0 px-2 text-sm disabled:opacity-40`}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-muted">{t("End")}</span>
                  <input
                    type="time"
                    step={300}
                    disabled={!node.startTime}
                    value={node.endTime ?? ""}
                    min={node.startTime ?? undefined}
                    onChange={(e) => updateNode(node.id, { endTime: e.target.value || null })}
                    className={`${inputClass} min-w-0 px-2 text-sm disabled:opacity-40`}
                  />
                </label>
              </div>
              {node.date &&
                (gConnected && google.autoSync ? (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <CalendarCheck2 size={14} /> {node.gcalEventId ? t("In your Google Calendar") : t("Adding to Google Calendar…")}
                  </p>
                ) : (
                  calUrl && (
                    <a href={calUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-2">
                      <CalendarPlus size={14} /> {t("Add to Google Calendar")}
                    </a>
                  )
                ))}
            </div>
            <Checklist node={node} />
          </section>
        )}

        <Attachments node={node} />
        {!isMain && <LinkedNotes node={node} />}

        {parents.length > 0 && !isMain && (
          <div className="mb-5">
            <p className="mb-1.5 text-xs font-semibold">{t("Comes after")}</p>
            <ul className="flex flex-wrap gap-1.5">
              {parents.map(({ edge, node: p }) => (
                <li
                  key={edge.id}
                  className={`flex items-center gap-1 rounded-full border border-line py-0.5 pl-1 pr-1 text-xs font-medium ${
                    p?.status === "done" || p?.kind === "main" ? "bg-sunken" : "bg-paper"
                  }`}
                >
                  <button type="button" onClick={() => p && onOpen(p.id)} className="rounded-full px-1.5 hover:underline">
                    <Icon name={p?.icon} size={12} className="mr-0.5 inline -translate-y-px" />{p?.title}
                  </button>
                  <button
                    type="button"
                    aria-label={t("Remove link from {title}", { title: p?.title ?? "" })}
                    onClick={() => deleteEdges([edge.id])}
                    className="grid h-5 w-5 place-items-center rounded-full hover:bg-ink hover:text-paper"
                  >
                    <X size={12} strokeWidth={2} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {node.source?.url && (
          <a
            href={node.source.url}
            target="_blank"
            rel="noreferrer"
            className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-2"
          >
            <ExternalLink size={13} /> {t("Open in {app}", { app: node.source.type === "notion" ? t("Notion") : t("Google Calendar") })}
          </a>
        )}

        <div className="mb-5 flex flex-wrap gap-2">
          {onAddChild && (
            <Button size="sm" onClick={onAddChild}>
              <Plus size={16} strokeWidth={2} /> {t("Add next task")}
            </Button>
          )}
          {children.length > 0 && (
            <Button size="sm" onClick={() => updateNode(node.id, { collapsed: !node.collapsed })}>
              {node.collapsed ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />}
              {node.collapsed ? t("Expand branch") : t("Collapse branch")}
            </Button>
          )}
          {!isMain && (
            <Button size="sm" variant="ghost" className="text-danger" onClick={onDelete}>
              <Trash2 size={16} /> {t("Delete")}
            </Button>
          )}
        </div>

        <div className="border-t border-line pt-4">
          <NoteEditor key={node.id} initial={node.content} onSave={saveContent} />
        </div>
      </div>
    </motion.aside>
  );
}

/** Where the task lives. Choosing a project is how an Inbox item gets sorted. */
function ProjectPicker({ node }: { node: TaskNode }) {
  const t = useT();
  const universes = useUniverseStore((s) => s.universes);
  const moveToProject = useUniverseStore((s) => s.moveToProject);
  const studentMode = useSettings((s) => s.studentMode);
  const sorted = useMemo(() => Object.values(universes).sort((a, b) => a.name.localeCompare(b.name)), [universes]);
  const subjects = studentMode ? sorted.filter((u) => u.type === "subject") : [];
  const projects = studentMode ? sorted.filter((u) => u.type !== "subject") : sorted;
  const current = node.universeId ? universes[node.universeId] : undefined;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="w-14 shrink-0 text-muted">{studentMode && current?.type === "subject" ? t("Subject") : t("Project")}</span>
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: current?.color ?? "var(--line)" }} />
      <select
        value={node.universeId ?? ""}
        onChange={(e) => {
          const target = e.target.value || null;
          void moveToProject([node.id], target);
          toast(target ? t("Moved to {name}", { name: universes[target]?.name ?? "" }) : t("Moved to Inbox"));
        }}
        className="h-8 min-w-0 flex-1 rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
      >
        <option value="">{t("Inbox (not sorted yet)")}</option>
        {subjects.length > 0 && (
          <optgroup label={t("Subjects")}>
            {subjects.map((u) => (
              <option key={u.id} value={u.id}>
                {subjectLabel(u)}
              </option>
            ))}
          </optgroup>
        )}
        {subjects.length > 0 ? (
          projects.length > 0 && (
            <optgroup label={t("Projects")}>
              {projects.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </optgroup>
          )
        ) : (
          projects.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))
        )}
      </select>
    </label>
  );
}
