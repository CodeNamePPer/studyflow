"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, inputClass } from "@/components/ui/Pickers";
import type { StudyEvent, Universe } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

const KINDS = ["Midterm", "Final", "Quiz"];

/** Add or edit one exam of a subject. */
export function ExamDialog({
  open,
  subject,
  initial,
  onClose,
}: {
  open: boolean;
  subject: Universe;
  initial?: StudyEvent | null;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <Dialog open={open} onClose={onClose} title={initial ? t("Edit exam") : t("New exam for {name}", { name: subject.code || subject.name })}>
      <ExamForm key={initial?.id ?? "new"} subject={subject} initial={initial} onClose={onClose} />
    </Dialog>
  );
}

function ExamForm({ subject, initial, onClose }: { subject: Universe; initial?: StudyEvent | null; onClose: () => void }) {
  const t = useT();
  const { saveEvent, deleteEvent } = useUniverseStore.getState();
  const [title, setTitle] = useState(initial?.title ?? t("Midterm"));
  const [date, setDate] = useState(initial?.date ?? "");
  const [startTime, setStart] = useState(initial?.startTime ?? "");
  const [endTime, setEnd] = useState(initial?.endTime ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const timeOk = !startTime || !endTime || endTime > startTime;
  const valid = title.trim().length > 0 && !!date && timeOk;

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        await saveEvent({
          id: initial?.id,
          spaceId: subject.id,
          kind: "exam",
          title: title.trim(),
          weekday: null,
          date,
          startTime: startTime || null,
          endTime: startTime && endTime ? endTime : null,
          location: location.trim(),
          notes: notes.trim(),
        });
        toast(initial ? t("Exam saved") : t("{title} added", { title: title.trim() }), "success");
        onClose();
      }}
    >
      <Field label={t("Exam")}>
        <input
          autoFocus
          list="exam-kinds"
          className={inputClass}
          maxLength={80}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <datalist id="exam-kinds">
          {KINDS.map((k) => (
            <option key={k} value={t(k)} />
          ))}
        </datalist>
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-1">
          <Field label={t("Date")}>
            <input type="date" required className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label={t("From")}>
          <input type="time" className={inputClass} value={startTime} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label={t("To")}>
          <input
            type="time"
            className={`${inputClass} ${timeOk ? "" : "border-danger"}`}
            value={endTime}
            disabled={!startTime}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
      </div>
      {!timeOk && <p className="text-xs text-danger">{t("The exam has to end after it starts.")}</p>}
      <Field label={t("Room")}>
        <input className={inputClass} placeholder={subject.room || t("Optional")} maxLength={120} value={location} onChange={(e) => setLocation(e.target.value)} />
      </Field>
      <Field label={t("What it covers")}>
        <textarea
          className={`${inputClass} min-h-20 resize-y py-2`}
          placeholder={t("e.g. Chapters 1–5, lab 1–3")}
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <div className="pb-safe flex items-center gap-2 pt-2">
        {initial && (
          <Button
            variant="ghost"
            className="text-danger"
            onClick={async () => {
              await deleteEvent(initial.id);
              toast(t("Exam deleted"));
              onClose();
            }}
          >
            {t("Delete")}
          </Button>
        )}
        <span className="flex-1" />
        <Button variant="ghost" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          {initial ? t("Save changes") : t("Add exam")}
        </Button>
      </div>
    </form>
  );
}
