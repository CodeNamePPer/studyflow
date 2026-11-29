"use client";

import { CalendarDays, Clock, Flag, Inbox, NotebookPen, X } from "lucide-react";
import { PRIORITIES } from "@/lib/types";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { parseCapture, type ChipKind } from "@/lib/nlp/parse";
import { formatDate, formatTime, todayStr } from "@/lib/time";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

/**
 * Capture from anywhere. Type naturally in Thai or English; what StudyFlow understood
 * shows as chips you can switch off. Nothing is required except the text.
 */
export function QuickAdd() {
  const t = useT();
  const open = useUI((s) => s.quickAddOpen);
  const setOpen = useUI((s) => s.setQuickAdd);
  return (
    <Dialog open={open} onClose={() => setOpen(false)} title={t("Add task")}>
      {open && <QuickAddForm onDone={() => setOpen(false)} />}
    </Dialog>
  );
}

function QuickAddForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const universes = useUniverseStore((s) => s.universes);
  const createNode = useUniverseStore((s) => s.createNode);
  const createNote = useUniverseStore((s) => s.createNote);
  const use24h = useSettings((s) => s.use24h);
  const projects = useMemo(() => Object.values(universes).sort((a, b) => a.name.localeCompare(b.name)), [universes]);

  // inside a project page, that project is the natural default; elsewhere it's the Inbox
  const pageProject = /^\/(projects|subjects)\/[^/]+/.test(pathname) ? pathname.split("/")[2] : null;
  const [text, setText] = useState("");
  const [skip, setSkip] = useState<ChipKind[]>([]);
  const [chosen, setChosen] = useState<string | null | undefined>(undefined); // undefined = follow the text

  // starting with ">" saves a note instead of a task; a note only takes the #subject from the text
  const asNote = text.trimStart().startsWith(">");
  const body = asNote ? text.trimStart().slice(1) : text;
  const parsed = useMemo(
    () =>
      parseCapture(body, {
        projects: projects.map((p) => ({ id: p.id, name: p.name, code: p.type === "subject" ? p.code : "" })),
        skip: asNote ? [...skip, "date", "time", "priority"] : skip,
      }),
    [body, asNote, projects, skip],
  );
  const projectId = chosen !== undefined ? chosen : (parsed.projectId ?? (pageProject && universes[pageProject] ? pageProject : null));
  const project = projectId ? universes[projectId] : undefined;

  const off = (k: ChipKind) => setSkip((s) => [...s, k]);

  const save = async () => {
    const title = parsed.title || body.trim();
    if (!title) return;
    if (asNote) {
      const id = await createNote({ spaceId: projectId, title, kind: project?.type === "subject" ? "lecture" : "general" });
      toast(project ? t("Note added to {name}", { name: project.name }) : t("Note saved"), "success");
      onDone();
      router.push(`/notes/${id}`);
      return;
    }
    await createNode(projectId, {
      patch: { title, date: parsed.date, startTime: parsed.startTime, endTime: parsed.endTime, priority: parsed.priority },
    });
    toast(project ? t("Added to {name}", { name: project.name }) : t("Added to Inbox"), "success");
    onDone();
  };

  const dateLabel = parsed.date
    ? parsed.date === todayStr()
      ? t("Today")
      : formatDate(parsed.date, { weekday: "short", day: "numeric", month: "short" })
    : null;
  const timeLabel = parsed.startTime
    ? parsed.endTime
      ? `${formatTime(parsed.startTime, use24h)}–${formatTime(parsed.endTime, use24h)}`
      : formatTime(parsed.startTime, use24h)
    : null;
  const parsedProject = parsed.projectId && chosen === undefined ? universes[parsed.projectId] : undefined;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-3"
    >
      <input
        autoFocus
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!e.target.value) setSkip([]);
        }}
        placeholder={t("พรุ่งนี้ 9 โมง ส่งงาน #SE")}
        aria-label={t("Task")}
        aria-describedby="qa-hint"
        className="h-11 w-full border-b border-line bg-transparent text-lg outline-none placeholder:text-muted/70 focus:border-ink"
      />

      <div className="flex min-h-8 flex-wrap items-center gap-1.5" aria-live="polite">
        {dateLabel && (
          <Chip icon={<CalendarDays size={14} strokeWidth={2} />} onRemove={() => off("date")} label={t("date")}>
            {dateLabel}
            {parsed.dateInferred && <span className="text-muted"> {t("(from the time)")}</span>}
          </Chip>
        )}
        {timeLabel && (
          <Chip icon={<Clock size={14} strokeWidth={2} />} onRemove={() => off("time")} label={t("time")}>
            {timeLabel}
          </Chip>
        )}
        {parsed.priority > 0 && (
          <Chip icon={<Flag size={14} strokeWidth={2} />} onRemove={() => off("priority")} label={t("priority")}>
            {t(PRIORITIES.find((p) => p.value === parsed.priority)?.label ?? "")}
          </Chip>
        )}
        {parsedProject && (
          <Chip
            icon={<span className="h-2 w-2 rounded-full" style={{ background: parsedProject.color }} />}
            onRemove={() => off("project")}
            label={t("project")}
          >
            {parsedProject.name}
          </Chip>
        )}
        {asNote && (
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-sunken px-2.5 text-[13px] font-medium">
            <NotebookPen size={14} strokeWidth={2} aria-hidden /> {t("Saves as a note")}
          </span>
        )}
        {!text && (
          <p id="qa-hint" className="text-xs text-muted">
            {t("Try “ศุกร์หน้า บ่าย 2”, “tomorrow 9am”, #project or !1 for urgent. Start with > to save a note. You can sort it later.")}
          </p>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted">{t("Save to")}</span>
        {project ? (
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: project.color }} />
        ) : (
          <Inbox size={14} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
        )}
        <select
          value={projectId ?? ""}
          onChange={(e) => setChosen(e.target.value || null)}
          className="h-9 min-w-0 flex-1 rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
        >
          <option value="">{t("Inbox")}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.type === "subject" && p.code ? `${p.code} · ${p.name}` : p.name}
            </option>
          ))}
        </select>
      </label>

      <div className="pb-safe flex items-center justify-between gap-2 pt-1">
        <span className="hidden text-xs text-muted sm:inline">{t("Enter to add, Esc to close")}</span>
        <Button type="submit" variant="primary" disabled={!text.trim()} className="ml-auto">
          {asNote ? t("Add note") : t("Add task")}
        </Button>
      </div>
    </form>
  );
}

function Chip({
  icon,
  children,
  onRemove,
  label,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  onRemove: () => void;
  label: string;
}) {
  const t = useT();
  return (
    <span className="anim-pop inline-flex h-8 items-center gap-1.5 rounded-full bg-sunken pl-2.5 pr-1 text-[13px]">
      <span className="text-muted">{icon}</span>
      <span>{children}</span>
      <button
        type="button"
        aria-label={t("Don’t use this {label}", { label })}
        title={t("Keep these words in the title instead")}
        onClick={onRemove}
        className="grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
      >
        <X size={13} strokeWidth={2} />
      </button>
    </span>
  );
}
