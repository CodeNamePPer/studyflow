"use client";

import Link from "next/link";
import { MoreHorizontal, Pencil, Plus, Settings2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { UniverseDialog } from "@/components/gallery/UniverseDialog";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/lib/icons";
import { progressOf } from "@/lib/task-logic";
import { isOverdue, todayStr } from "@/lib/time";
import type { TaskNode, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

export function ProjectsView() {
  const t = useT();
  const router = useRouter();
  const { ready, universes, nodes, createUniverse, updateUniverse, deleteUniverse } = useUniverseStore();
  const openSettings = useUI((s) => s.openSettings);
  const [editing, setEditing] = useState<Universe | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Universe | null>(null);

  const studentMode = useSettings((s) => s.studentMode);
  // in student mode subjects live on their own page; otherwise they're just projects
  const list = useMemo(
    () =>
      Object.values(universes)
        .filter((u) => !studentMode || u.type !== "subject")
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [universes, studentMode],
  );
  const byProject = useMemo(() => {
    const m = new Map<string, TaskNode[]>();
    for (const n of Object.values(nodes)) if (n.universeId) m.set(n.universeId, [...(m.get(n.universeId) ?? []), n]);
    return m;
  }, [nodes]);

  return (
    <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-12 sm:px-8 lg:pt-14">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{t("Projects")}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("Each project keeps its tasks, notes and plan together.")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus size={16} strokeWidth={2} /> {t("New project")}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => openSettings()}
            aria-label={t("Settings")}
            title={t("Settings")}
            className="lg:hidden"
          >
            <Settings2 size={20} strokeWidth={2} />
          </Button>
        </div>
      </header>

      {ready && list.length > 0 && (
        <ul className="divide-y divide-line rounded-[10px] border border-line bg-paper">
          {list.map((u) => (
            <ProjectRow
              key={u.id}
              universe={u}
              nodes={byProject.get(u.id) ?? []}
              onEdit={() => setEditing(u)}
              onDelete={() => setDeleting(u)}
            />
          ))}
        </ul>
      )}

      {ready && list.length === 0 && (
        <div className="rounded-[10px] border border-dashed border-line px-5 py-10 text-center">
          <p className="text-[15px]">{t("No projects yet.")}</p>
          <p className="mt-1 text-sm text-muted">{t("Start one for a class, an assignment or anything with several steps.")}</p>
          <Button variant="primary" className="mt-4" onClick={() => setCreating(true)}>
            <Plus size={16} strokeWidth={2} /> {t("New project")}
          </Button>
        </div>
      )}

      <UniverseDialog
        open={creating || !!editing}
        initial={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSave={async (draft) => {
          if (editing) {
            await updateUniverse(editing.id, draft);
            toast(t("Project saved"), "success");
          } else {
            const id = await createUniverse(draft);
            router.push(`/projects/${id}`);
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        title={t("Delete project?")}
        message={t("“{name}” and every task and note in it will be deleted. This can’t be undone.", { name: deleting?.name ?? "" })}
        confirmLabel={t("Delete project")}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await deleteUniverse(deleting.id);
          toast(t("Project deleted"));
        }}
      />
    </div>
  );
}

function ProjectRow({
  universe,
  nodes,
  onEdit,
  onDelete,
}: {
  universe: Universe;
  nodes: TaskNode[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const { total, done, ratio } = progressOf(nodes);
  const today = todayStr();
  const open = nodes.filter((n) => n.kind === "task" && n.status !== "done");
  const dueToday = open.filter((n) => n.date === today && !isOverdue(n)).length;
  const overdue = open.filter((n) => n.date && (n.date < today || isOverdue(n))).length;
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  return (
    // lift the open row above its siblings — each row is `relative`, so later rows would paint over the menu
    <li className={`relative first:rounded-t-[10px] last:rounded-b-[10px] ${menu ? "z-20" : ""}`}>
      <Link
        href={`/projects/${universe.id}`}
        className="flex items-center gap-4 px-4 py-3.5 pr-14 transition-colors hover:bg-sunken/60"
      >
        <span aria-hidden className="h-9 w-1 shrink-0 rounded-full" style={{ background: universe.color }} />
        <Icon name={universe.icon} size={18} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{universe.name}</span>
          <span className="block truncate text-sm text-muted">{universe.description || t("No description")}</span>
        </span>
        <span className="hidden w-36 shrink-0 sm:block">
          <span className="flex justify-between text-xs text-muted">
            <span className="tabular">{t("{done}/{total} done", { done, total })}</span>
            {overdue > 0 ? (
              <span className="text-danger">{t("{n} overdue", { n: overdue })}</span>
            ) : dueToday > 0 ? (
              <span>{t("{n} today", { n: dueToday })}</span>
            ) : null}
          </span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sunken">
            <span className="block h-full rounded-full bg-ink/70" style={{ width: `${ratio * 100}%` }} />
          </span>
        </span>
      </Link>

      <div ref={menuRef} className="absolute right-3 top-1/2 -translate-y-1/2">
        <button
          type="button"
          aria-label={t("Options for {name}", { name: universe.name })}
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
          className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-sunken hover:text-ink"
        >
          <MoreHorizontal size={18} strokeWidth={2} />
        </button>
        {menu && (
          <div className="absolute right-0 z-10 mt-1 w-40 overflow-hidden rounded-md border border-line bg-paper py-1 shadow-ink-lg">
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-sunken"
              onClick={() => {
                setMenu(false);
                onEdit();
              }}
            >
              <Pencil size={15} strokeWidth={2} /> {t("Edit")}
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger hover:bg-danger/10"
              onClick={() => {
                setMenu(false);
                onDelete();
              }}
            >
              <Trash2 size={15} strokeWidth={2} /> {t("Delete")}
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
