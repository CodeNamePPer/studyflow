"use client";

import Link from "next/link";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { progressOf } from "@/lib/task-logic";
import { isOverdue, todayStr } from "@/lib/time";
import type { TaskNode, Universe } from "@/lib/types";
import { Icon } from "@/lib/icons";

/** A universe drawn as a manga volume cover. */
export function UniverseCard({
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
  const { total, done, ratio } = progressOf(nodes);
  const today = todayStr();
  const open = nodes.filter((n) => n.kind === "task" && n.status !== "done");
  const dueToday = open.filter((n) => n.date === today).length;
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
    <article className="group relative">
      <Link
        href={`/u/${universe.id}`}
        className="block overflow-hidden rounded-lg border-[3px] border-ink bg-paper text-ink shadow-ink transition-[transform,box-shadow] duration-150 hover:-translate-y-1 hover:rotate-[-0.6deg] hover:shadow-ink-lg"
      >
        <div className="relative aspect-[4/3] overflow-hidden border-b-[3px] border-ink" style={{ background: universe.color }}>
          <div className="speed-lines absolute inset-[-20%] opacity-25 transition-transform duration-700 group-hover:rotate-6 group-hover:scale-110" />
          <div className="tone-dots absolute inset-0 opacity-60" />
          <div className="absolute inset-0 grid place-items-center">
            <div className="burst-shape grid h-28 w-28 place-items-center bg-paper text-ink transition-transform duration-300 group-hover:scale-110 sm:h-32 sm:w-32 sm:text-6xl">
              <Icon name={universe.icon} className="h-12 w-12 sm:h-14 sm:w-14" strokeWidth={2.25} />
            </div>
          </div>
          <div className="absolute left-3 top-3 flex gap-1.5">
            {dueToday > 0 && (
              <span className="rounded border-2 border-ink bg-paper px-2 py-0.5 text-xs font-extrabold">{dueToday} today</span>
            )}
            {overdue > 0 && (
              <span className="rounded border-2 border-ink bg-accent px-2 py-0.5 text-xs font-extrabold text-on-accent">{overdue} overdue</span>
            )}
          </div>
        </div>

        <div className="bg-ink px-4 py-2.5">
          <h3 className="truncate font-sfx text-2xl leading-tight tracking-wide text-paper">{universe.name}</h3>
        </div>

        <div className="space-y-2.5 px-4 py-3">
          <p className="line-clamp-2 min-h-[2.6em] text-sm leading-snug text-ink/70">{universe.description || "No description yet."}</p>
          <div>
            <div className="mb-1 flex justify-between text-xs font-bold">
              <span>
                {done} of {total} tasks done
              </span>
              <span>{Math.round(ratio * 100)}%</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full border-2 border-ink bg-paper">
              <div className="tone-hatch h-full bg-done transition-[width] duration-700" style={{ width: `${ratio * 100}%` }} />
            </div>
          </div>
        </div>
      </Link>

      <div ref={menuRef} className="absolute right-2 top-2">
        <button
          type="button"
          aria-label={`Options for ${universe.name}`}
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
          className="grid h-9 w-9 place-items-center rounded-md border-2 border-ink bg-paper text-ink shadow-ink-sm"
        >
          <MoreHorizontal size={18} strokeWidth={3} />
        </button>
        {menu && (
          <div className="absolute right-0 z-10 mt-2 w-40 overflow-hidden rounded-md border-[2.5px] border-ink bg-paper text-ink shadow-ink">
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-bold hover:bg-done"
              onClick={() => {
                setMenu(false);
                onEdit();
              }}
            >
              <Pencil size={16} /> Edit
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-2 border-t-2 border-ink px-3 py-2.5 text-sm font-bold text-accent hover:bg-accent hover:text-on-accent"
              onClick={() => {
                setMenu(false);
                onDelete();
              }}
            >
              <Trash2 size={16} /> Delete
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
