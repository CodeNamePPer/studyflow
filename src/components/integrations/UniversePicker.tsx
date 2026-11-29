"use client";

import { useMemo } from "react";
import { inputClass } from "@/components/ui/Pickers";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

export const NEW_UNIVERSE = "__new";

/** Choose where imported tasks go: an existing universe, or a new one. */
export function UniversePicker({
  value,
  onChange,
  newName,
}: {
  value: string;
  onChange: (id: string) => void;
  newName: string;
}) {
  const t = useT();
  const universes = useUniverseStore((s) => s.universes);
  const list = useMemo(() => Object.values(universes).sort((a, b) => a.name.localeCompare(b.name)), [universes]);
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold">{t("Put tasks in")}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value={NEW_UNIVERSE}>{t("New project: “{name}”", { name: newName })}</option>
        {list.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Resolve the picker value, creating the universe if needed. */
export async function resolveUniverse(value: string, name: string, icon: string) {
  if (value !== NEW_UNIVERSE) return value;
  return useUniverseStore.getState().createUniverse({ name, description: "", icon, color: "#3a86ff" });
}
