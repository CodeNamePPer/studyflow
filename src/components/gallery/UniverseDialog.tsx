"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { ColorPicker, Field, IconPicker, inputClass } from "@/components/ui/Pickers";
import { SPACE_COLORS } from "@/lib/themes";
import type { Universe } from "@/lib/types";
import { useT } from "@/lib/i18n/useT";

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
  const t = useT();
  return (
    <Dialog open={open} onClose={onClose} title={initial ? t("Edit project") : t("New project")}>
      {/* keyed form so state resets each time the dialog opens for a different project */}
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
  const t = useT();
  const [draft, setDraft] = useState<UniverseDraft>({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    icon: initial?.icon ?? "sparkles",
    color: initial?.color ?? SPACE_COLORS[6],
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
      <Field label={t("Name")}>
        <input
          autoFocus
          className={inputClass}
          placeholder={t("e.g. Software Engineering")}
          maxLength={60}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </Field>
      <Field label={t("What is this project about?")}>
        <textarea
          className={`${inputClass} min-h-20 resize-y`}
          placeholder={t("Optional")}
          maxLength={240}
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </Field>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">{t("Icon")}</span>
        <IconPicker value={draft.icon} onChange={(icon) => setDraft({ ...draft, icon })} />
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">{t("Cover color")}</span>
        <ColorPicker value={draft.color} colors={SPACE_COLORS} onChange={(color) => setDraft({ ...draft, color })} />
      </div>
      <div className="pb-safe flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          {initial ? t("Save changes") : t("Create project")}
        </Button>
      </div>
    </form>
  );
}
