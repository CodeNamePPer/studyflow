"use client";

import { AnimatePresence, motion } from "motion/react";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

/** A small, calm notice when finishing a task opens up the next one. */
export function StatusBurst() {
  const t = useT();
  const burst = useUniverseStore((s) => s.burst);
  const nodes = useUniverseStore((s) => s.nodes);
  const names = burst?.nodeIds.map((id) => nodes[id]?.title).filter(Boolean) ?? [];
  const ready = burst?.kind === "ready";

  return (
    <AnimatePresence>
      {ready && burst && (
        <motion.div
          key={burst.id}
          role="status"
          style={{ top: "calc(var(--mobile-top) + 4rem)" }}
          className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
          initial={{ y: -8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -6, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
        >
          <p className="rounded-lg bg-ink px-4 py-2 text-sm text-paper shadow-ink-lg">
            {names.length > 1 ? t("{n} tasks are ready to start", { n: names.length }) : t("“{title}” is ready to start", { title: names[0] ?? "" })}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
