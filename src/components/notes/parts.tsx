"use client";

import Link from "next/link";
import { Check, Loader2, PenLine, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { excerpt } from "@/lib/notes";
import { subjectLabel } from "@/lib/study";
import { formatTime, toDateStr } from "@/lib/time";
import { NOTE_KINDS, type Note, type NoteKind, type Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { dateLocale, useT, type T } from "@/lib/i18n/useT";

export const kindLabel = (kind: NoteKind, t: T) => t(NOTE_KINDS.find((k) => k.value === kind)?.label ?? "General");

/** "14:05" for today, "Yesterday", otherwise "28 Nov". */
export function editedLabel(iso: string, today: string | null, use24h: boolean, t: T) {
  const d = new Date(iso);
  const day = toDateStr(d);
  if (day === today) return formatTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`, use24h);
  if (today) {
    const y = new Date(`${today}T00:00:00`);
    y.setDate(y.getDate() - 1);
    if (day === toDateStr(y)) return t("Yesterday");
  }
  return d.toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
}

/** Note card (06 design system): title, first two lines, subject/project, last edited. */
export function NoteCard({ note, space, today }: { note: Note; space?: Universe; today: string | null }) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const isNotebook = note.format === "notebook";
  const preview = excerpt(note.plainText, 180);
  return (
    <Link
      href={`/notes/${note.id}`}
      className="flex h-full flex-col rounded-[10px] border border-line bg-paper p-4 transition-colors hover:border-ink/30"
    >
      <span className="mb-1 flex items-center gap-2 text-xs text-muted">
        {isNotebook && (
          <>
            <span className="inline-flex items-center gap-1 font-medium text-ink">
              <PenLine size={12} strokeWidth={2} aria-hidden /> {t("Notebook")}
            </span>
            <span aria-hidden>·</span>
          </>
        )}
        <span>{kindLabel(note.kind, t)}</span>
        <span aria-hidden>·</span>
        <span className="tabular">{editedLabel(note.updatedAt, today, use24h, t)}</span>
      </span>
      <span className="line-clamp-2 text-[15px] font-semibold leading-snug">
        {note.title || (isNotebook ? t("Untitled notebook") : t("Untitled note"))}
      </span>
      <span className="mt-1 line-clamp-2 min-h-[2lh] text-sm text-muted">
        {preview || (isNotebook ? t("Handwritten notebook") : t("Empty note"))}
      </span>
      <span className="mt-3 flex min-w-0 items-center gap-1.5 text-xs text-muted">
        {space ? (
          <>
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: space.color }} />
            <span className="truncate">{space.type === "subject" ? subjectLabel(space) : space.name}</span>
          </>
        ) : (
          <span>{t("Not filed")}</span>
        )}
      </span>
    </Link>
  );
}

/** Compact row for short lists (Subject page). */
export function NoteRow({ note, today }: { note: Note; today: string | null }) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const isNotebook = note.format === "notebook";
  return (
    <li>
      <Link href={`/notes/${note.id}`} className="flex items-baseline gap-3 px-3 py-2.5 hover:bg-sunken/60">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[15px]">
            {isNotebook && <PenLine size={13} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />}
            <span className="truncate">{note.title || (isNotebook ? t("Untitled notebook") : t("Untitled note"))}</span>
          </span>
          {note.plainText && <span className="block truncate text-xs text-muted">{excerpt(note.plainText, 120)}</span>}
        </span>
        <span className="tabular shrink-0 text-xs text-muted">{editedLabel(note.updatedAt, today, use24h, t)}</span>
      </Link>
    </li>
  );
}

/** Subject / project picker for a note. "" = not filed. */
export function SpaceSelect({
  value,
  onChange,
  allLabel,
  className = "",
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  /** when set, adds an "all" option with value "all" */
  allLabel?: string;
  className?: string;
  ariaLabel: string;
}) {
  const t = useT();
  const universes = useUniverseStore((s) => s.universes);
  const studentMode = useSettings((s) => s.studentMode);
  const sorted = useMemo(() => Object.values(universes).sort((a, b) => (a.code || a.name).localeCompare(b.code || b.name)), [universes]);
  const subjects = studentMode ? sorted.filter((u) => u.type === "subject") : [];
  const projects = studentMode ? sorted.filter((u) => u.type !== "subject") : sorted;
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 min-w-0 rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink ${className}`}
    >
      {allLabel && <option value="all">{allLabel}</option>}
      <option value="">{t("Not filed")}</option>
      {subjects.length > 0 && (
        <optgroup label={t("Subjects")}>
          {subjects.map((u) => (
            <option key={u.id} value={u.id}>
              {subjectLabel(u)}
            </option>
          ))}
        </optgroup>
      )}
      {projects.length > 0 && (
        <optgroup label={t("Projects")}>
          {projects.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

export function KindSelect({ value, onChange }: { value: NoteKind; onChange: (k: NoteKind) => void }) {
  const t = useT();
  return (
    <select
      aria-label={t("Note type")}
      value={value}
      onChange={(e) => onChange(e.target.value as NoteKind)}
      className="h-9 rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
    >
      {NOTE_KINDS.map((k) => (
        <option key={k.value} value={k.value}>
          {t(k.label)}
        </option>
      ))}
    </select>
  );
}

export function SaveIndicator({ status }: { status: "saving" | "saved" | null }) {
  const t = useT();
  if (!status) return null;
  return (
    <span role="status" className="flex items-center gap-1 text-xs text-muted">
      {status === "saving" ? (
        <>
          <Loader2 size={13} strokeWidth={2} className="animate-spin motion-reduce:animate-none" aria-hidden /> {t("Saving…")}
        </>
      ) : (
        <>
          <Check size={13} strokeWidth={2} aria-hidden /> {t("Saved")}
        </>
      )}
    </span>
  );
}

export interface PickItem {
  id: string;
  label: string;
  sub?: string;
  color?: string;
}

/** "+ Link a …" button that opens a small search box with matching items. */
export function LinkPicker({
  items,
  onPick,
  buttonLabel,
  placeholder,
  emptyLabel,
}: {
  items: PickItem[];
  onPick: (id: string) => void;
  buttonLabel: string;
  placeholder: string;
  emptyLabel: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (needle ? items.filter((i) => `${i.label} ${i.sub ?? ""}`.toLowerCase().includes(needle)) : items).slice(0, 8);
  }, [items, q]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted hover:bg-ink/5 hover:text-ink"
      >
        <Plus size={15} strokeWidth={2} /> {buttonLabel}
      </button>
    );
  }
  return (
    <div className="rounded-md border border-line bg-paper">
      <div className="flex items-center gap-2 border-b border-line px-2.5">
        <Search size={15} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
            }
            if (e.key === "Enter" && shown[0]) {
              e.preventDefault();
              onPick(shown[0].id);
              setOpen(false);
              setQ("");
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        <button type="button" aria-label={t("Close")} onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded text-muted hover:text-ink">
          <X size={15} strokeWidth={2} />
        </button>
      </div>
      {shown.length ? (
        <ul className="max-h-64 overflow-y-auto py-1">
          {shown.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(i.id);
                  setOpen(false);
                  setQ("");
                }}
                className="flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-sunken"
              >
                {i.color !== undefined && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: i.color || "var(--line)" }} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{i.label}</span>
                  {i.sub && <span className="block truncate text-xs text-muted">{i.sub}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-3 py-3 text-sm text-muted">{emptyLabel}</p>
      )}
    </div>
  );
}
