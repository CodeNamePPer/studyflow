"use client";

import Link from "next/link";
import { Check, Image as ImageIcon, Loader2, MoreHorizontal, PenLine, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PdfStore } from "@/components/notebook/pdf/pdfStore";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { excerpt } from "@/lib/notes";
import { subjectLabel } from "@/lib/study";
import { formatTime, toDateStr } from "@/lib/time";
import { NOTE_KINDS, type Note, type NoteKind, type Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { dateLocale, useT, type T } from "@/lib/i18n/useT";
import { CoverPickerDialog, NoteCardPreview, RenameNoteDialog } from "./NoteCover";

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

/** Note card (06 design system): cover/page-1 preview, title, subject/project, last edited + context menu. */
export function NoteCard({
  note,
  space,
  today,
  pdfStore,
}: {
  note: Note;
  space?: Universe;
  today: string | null;
  pdfStore?: PdfStore | null;
}) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const updateNote = useUniverseStore((s) => s.updateNote);
  const deleteNote = useUniverseStore((s) => s.deleteNote);
  const isNotebook = note.format === "notebook";
  const preview = excerpt(note.plainText, 180);

  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const holdRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; x: number; y: number; fired: boolean }>({
    timer: null,
    x: 0,
    y: 0,
    fired: false,
  });
  const clearHold = useCallback(() => {
    if (holdRef.current.timer) {
      clearTimeout(holdRef.current.timer);
      holdRef.current.timer = null;
    }
  }, []);

  useEffect(() => clearHold, [clearHold]);

  useEffect(() => {
    if (!menuPos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuPos(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuPos]);

  const openMenuAt = useCallback((x: number, y: number) => {
    const w = 256;
    const h = 340;
    setMenuPos({
      x: Math.max(8, Math.min(x, window.innerWidth - w - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - h - 8)),
    });
  }, []);

  return (
    <>
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          openMenuAt(e.clientX, e.clientY);
        }}
        onPointerDown={(e) => {
          clearHold();
          holdRef.current.fired = false;
          if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
          if ((e.target as HTMLElement).closest("button")) return;
          holdRef.current.x = e.clientX;
          holdRef.current.y = e.clientY;
          holdRef.current.timer = setTimeout(() => {
            holdRef.current.timer = null;
            holdRef.current.fired = true;
            navigator.vibrate?.(12);
            openMenuAt(holdRef.current.x, holdRef.current.y);
          }, 420);
        }}
        onPointerMove={(e) => {
          if (!holdRef.current.timer) return;
          if (Math.hypot(e.clientX - holdRef.current.x, e.clientY - holdRef.current.y) > 10) {
            clearHold();
          }
        }}
        onPointerUp={clearHold}
        onPointerCancel={clearHold}
        onPointerLeave={clearHold}
        className="group relative flex h-full flex-col overflow-hidden rounded-[10px] border border-line bg-paper transition-colors hover:border-ink/30"
      >
        <button
          type="button"
          aria-label={t("Note options")}
          title={t("Note options")}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const r = e.currentTarget.getBoundingClientRect();
            openMenuAt(r.right - 256, r.bottom + 4);
          }}
          className="absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full border border-line/80 bg-paper/90 text-muted shadow-sm backdrop-blur-sm transition-colors hover:bg-paper hover:text-ink"
        >
          <MoreHorizontal size={16} strokeWidth={2} />
        </button>

        <Link
          href={`/notes/${note.id}`}
          draggable={false}
          style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
          onClick={(e) => {
            if (holdRef.current.fired) {
              e.preventDefault();
              e.stopPropagation();
              holdRef.current.fired = false;
            }
          }}
          className="flex flex-1 select-none flex-col"
        >
          <NoteCardPreview note={note} space={space} pdfStore={pdfStore} />
          <div className="flex flex-1 flex-col p-3.5">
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
            {!isNotebook && (
              <span className="mt-1 line-clamp-2 text-sm text-muted">{preview || t("Empty note")}</span>
            )}
            <span className="mt-auto flex min-w-0 items-center gap-1.5 pt-2.5 text-xs text-muted">
              {space ? (
                <>
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: space.color }} />
                  <span className="truncate">{space.type === "subject" ? subjectLabel(space) : space.name}</span>
                </>
              ) : (
                <span>{t("Not filed")}</span>
              )}
            </span>
          </div>
        </Link>
      </div>

      {menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/20 sm:bg-transparent"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setMenuPos(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
            }}
          >
            <div
              role="menu"
              aria-label={t("Note options")}
              style={{ left: menuPos.x, top: menuPos.y }}
              className="pb-safe fixed max-h-[calc(100dvh-16px)] w-64 overflow-y-auto rounded-xl border border-line bg-paper p-1.5 text-ink shadow-ink-lg max-sm:!bottom-4 max-sm:!left-3 max-sm:!right-3 max-sm:!top-auto max-sm:w-auto max-sm:rounded-2xl max-sm:p-2"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPos(null);
                  setCoverOpen(true);
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-ink/5 sm:min-h-9"
              >
                <ImageIcon size={15} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
                <span>{t("Cover settings…")}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPos(null);
                  setRenameOpen(true);
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-ink/5 sm:min-h-9"
              >
                <Pencil size={15} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
                <span>{t("Rename…")}</span>
              </button>

              <div className="my-1 border-t border-line" />

              <div className="px-2.5 py-1.5">
                <p className="mb-1.5 text-[11px] font-semibold text-muted">{t("Note type")}</p>
                <div className="grid grid-cols-2 gap-1">
                  {NOTE_KINDS.map((k) => {
                    const active = note.kind === k.value;
                    return (
                      <button
                        key={k.value}
                        type="button"
                        onClick={() => {
                          void updateNote(note.id, { kind: k.value });
                          setMenuPos(null);
                        }}
                        className={`truncate rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                          active ? "bg-ink font-medium text-paper" : "bg-sunken/70 text-ink hover:bg-sunken"
                        }`}
                      >
                        {t(k.label)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="px-2.5 py-1.5">
                <p className="mb-1.5 text-[11px] font-semibold text-muted">{t("Subject or project")}</p>
                <SpaceSelect
                  value={note.spaceId ?? ""}
                  onChange={(v) => {
                    void updateNote(note.id, { spaceId: v || null });
                    setMenuPos(null);
                  }}
                  ariaLabel={t("Subject or project")}
                  className="w-full"
                />
              </div>

              <div className="my-1 border-t border-line" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPos(null);
                  setConfirmDelete(true);
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-danger hover:bg-danger/10 sm:min-h-9"
              >
                <Trash2 size={15} strokeWidth={2} className="shrink-0" aria-hidden />
                <span>{t("Delete…")}</span>
              </button>
            </div>
          </div>,
          document.body,
        )}

      <CoverPickerDialog open={coverOpen} note={note} space={space} pdfStore={pdfStore} onClose={() => setCoverOpen(false)} />
      <RenameNoteDialog open={renameOpen} note={note} onClose={() => setRenameOpen(false)} />
      <ConfirmDialog
        open={confirmDelete}
        title={isNotebook ? t("Delete notebook?") : t("Delete note?")}
        message={t("“{title}” will be deleted. This can’t be undone.", {
          title: note.title || (isNotebook ? t("Untitled notebook") : t("Untitled note")),
        })}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteNote(note.id);
          toast(isNotebook ? t("Notebook deleted") : t("Note deleted"));
        }}
      />
    </>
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
