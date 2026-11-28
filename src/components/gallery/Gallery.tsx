"use client";

import { motion, useReducedMotion } from "motion/react";
import { Plus, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { MangaButton } from "@/components/ui/MangaButton";
import type { TaskNode, Universe } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { UniverseCard } from "./UniverseCard";
import { UniverseDialog } from "./UniverseDialog";

export function Gallery() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const openSettings = useUI((s) => s.openSettings);
  const { ready, universes, nodes, init, createUniverse, updateUniverse, deleteUniverse } = useUniverseStore();
  const [editing, setEditing] = useState<Universe | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Universe | null>(null);

  useEffect(() => {
    init();
  }, [init]);

  const list = useMemo(() => Object.values(universes).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [universes]);
  const nodesByUniverse = useMemo(() => {
    const map = new Map<string, TaskNode[]>();
    for (const n of Object.values(nodes)) map.set(n.universeId, [...(map.get(n.universeId) ?? []), n]);
    return map;
  }, [nodes]);

  return (
    <main className="paper-page min-h-dvh text-ink">
      <header className="relative overflow-hidden border-b-[3px] border-ink bg-paper">
        <div className="speed-lines pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] opacity-[0.12]" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-5 px-5 py-8 sm:px-8 sm:py-12 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-sfx text-[clamp(3rem,11vw,6.5rem)] leading-[0.85] tracking-wide [text-shadow:5px_5px_0_var(--accent)]">
              <motion.span
                className="inline-block"
                initial={reduce ? false : { y: -40, rotate: -12, opacity: 0 }}
                animate={{ y: 0, rotate: -2, opacity: 1 }}
                transition={{ type: "spring", stiffness: 380, damping: 14 }}
              >
                Todo
              </motion.span>{" "}
              <motion.span
                className="inline-block"
                initial={reduce ? false : { y: -40, rotate: 10, opacity: 0 }}
                animate={{ y: 0, rotate: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.12 }}
              >
                Universe
              </motion.span>
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink/75">
              Each universe is a topic. Plan its tasks as a tree, a list or a calendar.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <MangaButton variant="primary" onClick={() => setCreating(true)}>
              <Plus size={18} strokeWidth={3} /> New universe
            </MangaButton>
            <MangaButton onClick={() => openSettings("connections")}>Import</MangaButton>
            <MangaButton size="icon" onClick={() => openSettings()} aria-label="Settings" title="Settings">
              <Settings2 size={19} strokeWidth={2.5} />
            </MangaButton>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        {!ready ? (
          <p className="font-sfx text-2xl">Loading…</p>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:gap-8">
            {list.map((u) => (
              <UniverseCard
                key={u.id}
                universe={u}
                nodes={nodesByUniverse.get(u.id) ?? []}
                onEdit={() => setEditing(u)}
                onDelete={() => setDeleting(u)}
              />
            ))}
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="tone-hatch group flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border-[3px] border-dashed border-ink/60 bg-paper/60 text-ink/70 transition hover:border-ink hover:text-ink"
            >
              <span className="grid h-14 w-14 place-items-center rounded-full border-[3px] border-ink bg-paper shadow-ink-sm transition-transform group-hover:rotate-90">
                <Plus size={28} strokeWidth={3} />
              </span>
              <span className="font-sfx text-2xl tracking-wide">{list.length ? "Start a new universe" : "Start your first universe"}</span>
            </button>
          </div>
        )}
      </section>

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
            toast("Universe saved", "success");
          } else {
            const id = await createUniverse(draft);
            router.push(`/u/${id}`);
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Delete universe?"
        message={`“${deleting?.name}” and every task and note inside it will be deleted. This can’t be undone.`}
        confirmLabel="Delete universe"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await deleteUniverse(deleting.id);
          toast("Universe deleted");
        }}
      />
    </main>
  );
}
