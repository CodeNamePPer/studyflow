"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, inputClass } from "@/components/ui/Pickers";
import type { StudyEvent, Universe } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";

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
  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Edit exam" : `New exam for ${subject.code || subject.name}`}>
      <ExamForm key={initial?.id ?? "new"} subject={subject} initial={initial} onClose={onClose} />
    </Dialog>
  );
}

function ExamForm({ subject, initial, onClose }: { subject: Universe; initial?: StudyEvent | null; onClose: () => void }) {
  const { saveEvent, deleteEvent } = useUniverseStore.getState();
  const [title, setTitle] = useState(initial?.title ?? "Midterm");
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
        toast(initial ? "Exam saved" : `${title.trim()} added`, "success");
        onClose();
      }}
    >
      <Field label="Exam">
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
            <option key={k} value={k} />
          ))}
        </datalist>
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Date">
            <input type="date" required className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="From">
          <input type="time" className={inputClass} value={startTime} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="To">
          <input
            type="time"
            className={`${inputClass} ${timeOk ? "" : "border-danger"}`}
            value={endTime}
            disabled={!startTime}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
      </div>
      {!timeOk && <p className="text-xs text-danger">The exam has to end after it starts.</p>}
      <Field label="Room">
        <input className={inputClass} placeholder={subject.room || "Optional"} maxLength={120} value={location} onChange={(e) => setLocation(e.target.value)} />
      </Field>
      <Field label="What it covers">
        <textarea
          className={`${inputClass} min-h-20 resize-y py-2`}
          placeholder="e.g. Chapters 1–5, lab 1–3"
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
              toast("Exam deleted");
              onClose();
            }}
          >
            Delete
          </Button>
        )}
        <span className="flex-1" />
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          {initial ? "Save changes" : "Add exam"}
        </Button>
      </div>
    </form>
  );
}
