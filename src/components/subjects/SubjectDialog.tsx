"use client";

import { Plus, X } from "lucide-react";
import { nanoid } from "nanoid";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ColorPicker, Field, inputClass } from "@/components/ui/Pickers";
import { SpaceBadge, SUBJECT_AUTO_ICONS } from "@/components/ui/SpaceBadge";
import { Icon, SUBJECT_ICONS } from "@/lib/icons";
import { WEEKDAYS } from "@/lib/study";
import { SPACE_COLORS } from "@/lib/themes";
import type { Semester, StudyEvent, Universe } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

type ClassDraft = Pick<StudyEvent, "id" | "weekday" | "startTime" | "endTime" | "location" | "title">;

const blankClass = (weekday = 1): ClassDraft => ({
  id: nanoid(),
  weekday,
  startTime: "09:00",
  endTime: "12:00",
  location: "",
  title: "",
});

/** Create or edit a subject together with its weekly classes. Resolves with the subject id. */
export function SubjectDialog({
  open,
  initial,
  semesterId,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial?: Universe | null;
  /** semester for a new subject */
  semesterId?: string | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const t = useT();
  return (
    <Dialog open={open} onClose={onClose} title={initial ? t("Edit subject") : t("New subject")} size="lg">
      <SubjectForm key={initial?.id ?? `new-${semesterId}`} initial={initial} semesterId={semesterId ?? null} onClose={onClose} onSaved={onSaved} />
    </Dialog>
  );
}

function SubjectForm({
  initial,
  semesterId,
  onClose,
  onSaved,
}: {
  initial?: Universe | null;
  semesterId: string | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const t = useT();
  const semesters = useUniverseStore((s) => s.semesters);
  const events = useUniverseStore((s) => s.events);
  const universes = useUniverseStore((s) => s.universes);
  const { createUniverse, updateUniverse, setClasses } = useUniverseStore.getState();

  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  // a new subject starts on a color no other subject uses yet, so they're easy to tell apart
  const [color, setColor] = useState(() => {
    if (initial) return initial.color;
    const used = new Set(Object.values(universes).filter((u) => u.type === "subject").map((u) => u.color));
    return SPACE_COLORS.find((c) => !used.has(c)) ?? SPACE_COLORS[2];
  });
  const [icon, setIcon] = useState(initial && !SUBJECT_AUTO_ICONS.has(initial.icon) ? initial.icon : "");
  const [teacher, setTeacher] = useState(initial?.teacher ?? "");
  const [room, setRoom] = useState(initial?.room ?? "");
  const [semester, setSemester] = useState<string | null>(initial ? initial.semesterId : semesterId);
  const [classes, setClassRows] = useState<ClassDraft[]>(() =>
    initial
      ? Object.values(events)
          .filter((e) => e.spaceId === initial.id && e.kind === "class")
          .sort((a, b) => (a.weekday ?? 0) - (b.weekday ?? 0) || (a.startTime ?? "").localeCompare(b.startTime ?? ""))
          .map(({ id, weekday, startTime, endTime, location, title }) => ({ id, weekday, startTime, endTime, location, title }))
      : [],
  );

  const semesterList = useMemo(
    () => Object.values(semesters).sort((a: Semester, b: Semester) => b.startsOn.localeCompare(a.startsOn)),
    [semesters],
  );
  const badTime = classes.some((c) => !c.startTime || (c.endTime && c.endTime <= c.startTime));
  const valid = name.trim().length > 0 && !badTime;

  const update = (id: string, patch: Partial<ClassDraft>) => setClassRows((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const save = async () => {
    if (!valid) return;
    const fields = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      color,
      icon: icon || "book-open", // "book-open" = auto (badge shows the code)
      teacher: teacher.trim(),
      room: room.trim(),
      semesterId: semester,
    };
    let id = initial?.id;
    if (initial) await updateUniverse(initial.id, fields);
    else id = await createUniverse({ ...fields, type: "subject", description: "" });
    // a class without its own room uses the subject's usual room, so keep it blank here
    await setClasses(
      id!,
      classes.map((c) => ({ ...c, location: c.location.trim(), endTime: c.endTime || null })),
    );
    toast(initial ? t("Subject saved") : t("Added {name}", { name: fields.code || fields.name }), "success");
    onClose();
    onSaved?.(id!);
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <Field label={t("Subject name")}>
          <input
            autoFocus
            required
            className={inputClass}
            placeholder={t("e.g. Software Engineering")}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label={t("Code")}>
          <input className={`${inputClass} uppercase`} placeholder={t("SE101")} maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium">{t("Color")}</span>
        <p className="text-xs text-muted">{t("Used for this subject everywhere: Today, the calendar and your task lists.")}</p>
        <ColorPicker value={color} colors={SPACE_COLORS} onChange={setColor} label={t("Subject color")} />
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium">{t("Icon")}</span>
        <p className="text-xs text-muted">{t("Shown next to the subject in the sidebar and on its card. Auto uses the course code.")}</p>
        <div role="radiogroup" aria-label={t("Subject icon")} className="grid grid-cols-8 gap-1 sm:grid-cols-[repeat(15,minmax(0,1fr))]">
          {["", ...SUBJECT_ICONS].map((ic) => {
            const selected = icon === ic;
            const preview = { ...(initial ?? ({} as Universe)), type: "subject" as const, icon: ic, color, code, name: name || "?" };
            return (
              <button
                key={ic || "auto"}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={ic || t("Auto")}
                title={ic || t("Auto (from code)")}
                onClick={() => setIcon(ic)}
                className={`grid aspect-square place-items-center rounded-md border transition ${
                  selected ? "border-ink" : "border-transparent hover:bg-ink/5"
                }`}
              >
                {selected || !ic ? <SpaceBadge space={preview} size="sm" /> : <Icon name={ic} size={16} className="text-muted" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Teacher")}>
          <input className={inputClass} placeholder={t("Optional")} maxLength={120} value={teacher} onChange={(e) => setTeacher(e.target.value)} />
        </Field>
        <Field label={t("Usual room")}>
          <input className={inputClass} placeholder={t("Optional")} maxLength={120} value={room} onChange={(e) => setRoom(e.target.value)} />
        </Field>
      </div>

      <Field label={t("Semester")}>
        <select className={inputClass} value={semester ?? ""} onChange={(e) => setSemester(e.target.value || null)}>
          <option value="">{t("Not in a semester")}</option>
          {semesterList.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("Weekly classes")}</legend>
        <p className="text-xs text-muted">
          {semester ? t("They repeat every week until the semester ends.") : t("They repeat every week. Pick a semester to stop them when it ends.")}
        </p>
        <ul className="space-y-2">
          {classes.map((c) => (
            <li key={c.id} className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-md border border-line p-2.5 sm:grid-cols-[8.5rem_1fr_1fr_auto]">
              <label className="col-span-2 space-y-1 sm:col-span-1">
                <span className="text-[11px] font-medium text-muted">{t("Day")}</span>
                <select className={inputClass} value={c.weekday ?? 1} onChange={(e) => update(c.id, { weekday: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d}>
                      {t(WEEKDAYS[d])}
                    </option>
                  ))}
                </select>
              </label>
              <div className="col-span-2 flex items-end gap-1.5 sm:col-span-1">
                <label className="flex-1 space-y-1">
                  <span className="text-[11px] font-medium text-muted">{t("From")}</span>
                  <input type="time" className={inputClass} value={c.startTime ?? ""} onChange={(e) => update(c.id, { startTime: e.target.value || null })} />
                </label>
                <label className="flex-1 space-y-1">
                  <span className="text-[11px] font-medium text-muted">{t("To")}</span>
                  <input
                    type="time"
                    className={`${inputClass} ${c.endTime && c.startTime && c.endTime <= c.startTime ? "border-danger" : ""}`}
                    value={c.endTime ?? ""}
                    onChange={(e) => update(c.id, { endTime: e.target.value || null })}
                  />
                </label>
              </div>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-muted">{t("Room")}</span>
                <input
                  className={inputClass}
                  placeholder={room || t("Same as usual")}
                  maxLength={120}
                  value={c.location}
                  onChange={(e) => update(c.id, { location: e.target.value })}
                />
              </label>
              <button
                type="button"
                aria-label={t("Remove {day} class", { day: t(WEEKDAYS[c.weekday ?? 1]) })}
                onClick={() => setClassRows((rows) => rows.filter((r) => r.id !== c.id))}
                className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-sunken hover:text-ink"
              >
                <X size={16} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
        {badTime && <p className="text-xs text-danger">{t("A class needs a start time, and it has to end after it starts.")}</p>}
        <Button
          size="sm"
          onClick={() => setClassRows((rows) => [...rows, blankClass(rows.length ? ((rows[rows.length - 1].weekday ?? 1) % 6) + 1 : 1)])}
        >
          <Plus size={15} strokeWidth={2} /> {t("Add a class")}
        </Button>
      </fieldset>

      <div className="pb-safe flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          {initial ? t("Save changes") : t("Add subject")}
        </Button>
      </div>
    </form>
  );
}
