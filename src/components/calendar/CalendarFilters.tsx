"use client";

import { Filter, Inbox } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { INBOX_KEY, type CalendarKind } from "@/lib/calendar";
import { subjectLabel } from "@/lib/study";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

const KIND_LABEL: Record<CalendarKind, string> = { task: "Tasks", class: "Classes", exam: "Exams", google: "From Google Calendar" };

/** Which subjects/projects and which kinds of things the shared calendar shows. Remembered in Settings. */
export function CalendarFilters() {
  const t = useT();
  const filters = useSettings((s) => s.calendarFilters);
  const studentMode = useSettings((s) => s.studentMode);
  const set = useSettings((s) => s.set);
  const universes = useUniverseStore((s) => s.universes);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const spaces = useMemo(
    () =>
      Object.values(universes).sort(
        (a, b) => Number(b.type === "subject") - Number(a.type === "subject") || (a.code || a.name).localeCompare(b.code || b.name),
      ),
    [universes],
  );
  const kinds: CalendarKind[] = studentMode ? ["task", "class", "exam", "google"] : ["task", "google"];
  const hidden = filters.hiddenKinds.length + filters.hiddenSpaces.length;

  const toggle = <K extends "hiddenKinds" | "hiddenSpaces">(key: K, value: string) => {
    const list = filters[key] as string[];
    const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
    set({ calendarFilters: { ...filters, [key]: next } });
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium ${hidden ? "border-ink" : "border-line"} hover:bg-ink/5`}
      >
        <Filter size={15} strokeWidth={2} />
        <span className="hidden sm:inline">{t("Filters")}</span>
        {hidden > 0 && <span className="tabular rounded-full bg-ink px-1.5 text-[11px] text-paper">{hidden}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 max-h-[70dvh] w-64 overflow-y-auto rounded-md border border-line bg-paper py-2 shadow-ink-lg">
          <p className="px-3 pb-1 text-xs font-semibold text-muted">{t("Show")}</p>
          {kinds.map((k) => (
            <Check key={k} checked={!filters.hiddenKinds.includes(k)} onChange={() => toggle("hiddenKinds", k)}>
              {t(KIND_LABEL[k])}
            </Check>
          ))}
          <p className="mt-2 border-t border-line px-3 pb-1 pt-2 text-xs font-semibold text-muted">{t("Subjects and projects")}</p>
          <Check checked={!filters.hiddenSpaces.includes(INBOX_KEY)} onChange={() => toggle("hiddenSpaces", INBOX_KEY)}>
            <Inbox size={13} strokeWidth={2} className="shrink-0 text-muted" aria-hidden /> {t("Inbox")}
          </Check>
          {spaces.map((s) => (
            <Check key={s.id} checked={!filters.hiddenSpaces.includes(s.id)} onChange={() => toggle("hiddenSpaces", s.id)}>
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="truncate">{s.type === "subject" && studentMode ? subjectLabel(s) : s.name}</span>
            </Check>
          ))}
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => set({ calendarFilters: { hiddenKinds: [], hiddenSpaces: [] } })}
              className="mx-3 mt-2 text-sm text-muted underline underline-offset-2 hover:text-ink"
            >
              {t("Show everything")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2 px-3 text-sm hover:bg-sunken">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 shrink-0 accent-[var(--ink)]" />
      <span className="flex min-w-0 items-center gap-1.5">{children}</span>
    </label>
  );
}
