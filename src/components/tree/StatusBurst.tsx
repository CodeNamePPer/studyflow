"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useSettings } from "@/store/useSettings";

/**
 * The one loud moment, used only with Settings → Animations → Lively:
 * a full-screen manga SFX when a task is done. "Ready" stays a small banner.
 */
export function StatusBurst() {
  const burst = useUniverseStore((s) => s.burst);
  const nodes = useUniverseStore((s) => s.nodes);
  const motionLevel = useSettings((s) => s.motion);
  const reduce = useReducedMotion();

  const names = burst?.nodeIds.map((id) => nodes[id]?.title).filter(Boolean) ?? [];
  const big = burst?.kind === "done" && motionLevel === "full";
  const ready = burst?.kind === "ready";

  return (
    <>
      <AnimatePresence>
        {big && burst && (
          <motion.div
            key={burst.id}
            aria-live="assertive"
            className="pointer-events-none fixed inset-0 z-40 grid place-items-center overflow-hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
          >
            <motion.div
              className="speed-lines absolute h-[180vmax] w-[180vmax] opacity-40"
              initial={reduce ? false : { scale: 0.6, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
            />
            <motion.div
              className="relative flex flex-col items-center px-6 text-center"
              initial={reduce ? false : { scale: 0.3, rotate: -14 }}
              animate={{ scale: 1, rotate: -4 }}
              transition={{ type: "spring", stiffness: 520, damping: 16 }}
            >
              <div className="burst-shape absolute -inset-x-16 -inset-y-24 bg-done opacity-95" />
              <p className="sfx relative text-[clamp(3rem,13vw,7.5rem)] leading-[0.85] text-accent">Done!</p>
              {names[0] && (
                <p className="relative mt-3 max-w-xs rounded-md border-[2.5px] border-ink bg-paper px-3 py-1 text-base font-extrabold text-ink shadow-ink-sm">
                  {names[0]}
                </p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {ready && burst && (
          <motion.div
            key={burst.id}
            role="status"
            className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-center px-4"
            initial={{ y: -20, opacity: 0, rotate: -3 }}
            animate={{ y: 0, opacity: 1, rotate: -1.5 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 22 }}
          >
            <p className="rounded-lg border-[3px] border-ink bg-paper px-4 py-2 text-sm font-extrabold text-ink shadow-ink">
              <span className="mr-2 font-sfx text-xl tracking-wide text-accent">Ready!</span>
              {names.length > 1 ? `${names.length} tasks can start now` : `“${names[0]}” can start now`}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
