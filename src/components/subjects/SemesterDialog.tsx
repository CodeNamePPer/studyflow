"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, inputClass } from "@/components/ui/Pickers";
import { addDaysStr } from "@/lib/study";
import { todayStr } from "@/lib/time";
import type { Semester } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

/** Create or edit a semester: a name and the days it runs. */
export function SemesterDialog({
  open,
  initial,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean;
  initial?: Semester | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
  onDelete?: () => void;
}) {
  const t = useT();
  return (
    <Dialog open={open} onClose={onClose} title={initial ? t("Edit semester") : t("New semester")}>
      <SemesterForm key={initial?.id ?? "new"} initial={initial} onClose={onClose} onSaved={onSaved} onDelete={onDelete} />
    </Dialog>
  );
}

function SemesterForm({
  initial,
  onClose,
  onSaved,
  onDelete,
}: {
  initial?: Semester | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
  onDelete?: () => void;
}) {
  const t = useT();
  const { createSemester, updateSemester } = useUniverseStore.getState();
  const [name, setName] = useState(initial?.name ?? "");
  const [startsOn, setStartsOn] = useState(() => initial?.startsOn ?? todayStr());
  const [endsOn, setEndsOn] = useState(() => initial?.endsOn ?? addDaysStr(todayStr(), 7 * 16));
  const datesOk = !!startsOn && !!endsOn && endsOn >= startsOn;
  const valid = name.trim().length > 0 && datesOk;

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        const fields = { name: name.trim(), startsOn, endsOn };
        let id = initial?.id;
        if (initial) await updateSemester(initial.id, fields);
        else id = await createSemester(fields);
        toast(initial ? t("Semester saved") : t("Semester {name} added", { name: fields.name }), "success");
        onClose();
        onSaved?.(id!);
      }}
    >
      <Field label={t("Name")}>
        <input
          autoFocus
          className={inputClass}
          placeholder={t("e.g. 2/2569 or Spring 2027")}
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("First day")}>
          <input type="date" className={inputClass} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </Field>
        <Field label={t("Last day")}>
          <input
            type="date"
            className={`${inputClass} ${datesOk ? "" : "border-danger"}`}
            value={endsOn}
            min={startsOn}
            onChange={(e) => setEndsOn(e.target.value)}
          />
        </Field>
      </div>
      {!datesOk && <p className="text-xs text-danger">{t("The last day has to be on or after the first day.")}</p>}
      <p className="text-xs text-muted">{t("Weekly classes show up between these two days, exam weeks included.")}</p>
      <div className="pb-safe flex items-center gap-2 pt-2">
        {initial && onDelete && (
          <Button variant="ghost" className="text-danger" onClick={onDelete}>
            {t("Delete semester")}
          </Button>
        )}
        <span className="flex-1" />
        <Button variant="ghost" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          {initial ? t("Save changes") : t("Add semester")}
        </Button>
      </div>
    </form>
  );
}
