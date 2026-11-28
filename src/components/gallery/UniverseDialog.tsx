"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { MangaButton } from "@/components/ui/MangaButton";
import { ColorPicker, Field, IconPicker, inputClass } from "@/components/ui/Pickers";
import { UNIVERSE_COLORS } from "@/lib/seed";
import type { Universe } from "@/lib/types";

export type UniverseDraft = Pick<Universe, "name" | "description" | "icon" | "color">;

export function UniverseDialog({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial?: Universe | null;
  onClose: () => void;
  onSave: (draft: UniverseDraft) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Edit universe" : "New universe"}>
      {/* keyed form so state resets each time the dialog opens for a different universe */}
      <UniverseForm key={initial?.id ?? "new"} initial={initial} onClose={onClose} onSave={onSave} />
    </Dialog>
  );
}

function UniverseForm({
  initial,
  onClose,
  onSave,
}: {
  initial?: Universe | null;
  onClose: () => void;
  onSave: (draft: UniverseDraft) => void;
}) {
  const [draft, setDraft] = useState<UniverseDraft>({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    icon: initial?.icon ?? "sparkles",
    color: initial?.color ?? UNIVERSE_COLORS[0],
  });
  const valid = draft.name.trim().length > 0;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSave({ ...draft, name: draft.name.trim(), description: draft.description.trim() });
        onClose();
      }}
    >
      <Field label="Name">
        <input
          autoFocus
          className={inputClass}
          placeholder="e.g. Learn Japanese"
          maxLength={60}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </Field>
      <Field label="What is this universe about?">
        <textarea
          className={`${inputClass} min-h-20 resize-y`}
          placeholder="Optional"
          maxLength={240}
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </Field>
      <div className="space-y-1.5">
        <span className="text-sm font-bold">Icon</span>
        <IconPicker value={draft.icon} onChange={(icon) => setDraft({ ...draft, icon })} />
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-bold">Cover color</span>
        <ColorPicker value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
      </div>
      <div className="pb-safe flex justify-end gap-2 pt-2">
        <MangaButton variant="ghost" onClick={onClose}>
          Cancel
        </MangaButton>
        <MangaButton type="submit" variant="primary" disabled={!valid}>
          {initial ? "Save changes" : "Create universe"}
        </MangaButton>
      </div>
    </form>
  );
}
