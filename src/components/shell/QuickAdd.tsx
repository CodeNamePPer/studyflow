"use client";

import { CalendarDays } from "lucide-react";
import { useMemo, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { addDays, toDateStr, todayStr } from "@/lib/time";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

const LAST_PROJECT = "studyflow:last-project";
type When = "today" | "tomorrow" | "none";

/**
 * Capture from anywhere. Only the title is required.
 * (Phase 0: tasks land in a project; the project-less Inbox arrives with the MVP.)
 */
export function QuickAdd() {
  const open = useUI((s) => s.quickAddOpen);
  const setOpen = useUI((s) => s.setQuickAdd);
  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Add task">
      {open && <QuickAddForm onDone={() => setOpen(false)} />}
    </Dialog>
  );
}

function QuickAddForm({ onDone }: { onDone: () => void }) {
  const universes = useUniverseStore((s) => s.universes);
  const { createNode, createUniverse } = useUniverseStore.getState();
  const projects = useMemo(() => Object.values(universes).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [universes]);

  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<When>("today");
  const [projectId, setProjectId] = useState(() => {
    const last = typeof window !== "undefined" ? localStorage.getItem(LAST_PROJECT) : null;
    return last && universes[last] ? last : (projects[0]?.id ?? "");
  });

  const save = async () => {
    const text = title.trim();
    if (!text) return;
    let target = projectId;
    if (!target) target = await createUniverse({ name: "Personal", description: "", icon: "list-todo", color: "#3e63dd" });
    localStorage.setItem(LAST_PROJECT, target);
    const date = when === "today" ? todayStr() : when === "tomorrow" ? toDateStr(addDays(new Date(), 1)) : null;
    await createNode(target, { patch: { title: text, date } });
    toast(`Added to ${useUniverseStore.getState().universes[target]?.name ?? "project"}`, "success");
    onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-4"
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What needs doing?"
        aria-label="Task title"
        className="h-11 w-full border-b border-line bg-transparent text-lg outline-none placeholder:text-muted focus:border-ink"
      />
      <div className="flex flex-wrap items-center gap-2">
        <CalendarDays size={16} strokeWidth={2} className="text-muted" aria-hidden />
        <div role="radiogroup" aria-label="When" className="flex gap-1.5">
          {(["today", "tomorrow", "none"] as const).map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={when === w}
              onClick={() => setWhen(w)}
              className={`h-8 rounded-full border px-3 text-[13px] transition-colors ${
                when === w ? "border-ink bg-ink text-paper" : "border-line hover:bg-sunken"
              }`}
            >
              {w === "today" ? "Today" : w === "tomorrow" ? "Tomorrow" : "No date"}
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted">Project</span>
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="h-9 min-w-0 flex-1 rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
        >
          {projects.length === 0 && <option value="">Personal (new)</option>}
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="pb-safe flex items-center justify-between gap-2 pt-1">
        <span className="hidden text-xs text-muted sm:inline">Enter to add, Esc to close</span>
        <Button type="submit" variant="primary" disabled={!title.trim()} className="ml-auto">
          Add task
        </Button>
      </div>
    </form>
  );
}
