"use client";

import { AnimatePresence, motion } from "motion/react";
import { useToast } from "@/store/useToast";

const tone = {
  info: "bg-paper text-ink",
  success: "bg-done text-ink",
  error: "bg-accent text-on-accent",
};

/** Toasts look like manga speech bubbles. */
export function Toaster() {
  const toasts = useToast((s) => s.toasts);
  const dismiss = useToast((s) => s.dismiss);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => dismiss(t.id)}
            initial={{ opacity: 0, y: 16, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className={`pointer-events-auto relative max-w-sm rounded-2xl border-[2.5px] border-ink px-4 py-2.5 text-left text-sm font-bold shadow-ink ${tone[t.tone]}`}
          >
            {t.message}
            <span
              aria-hidden
              className={`absolute -bottom-[9px] left-8 h-4 w-4 rotate-45 border-b-[2.5px] border-r-[2.5px] border-ink ${tone[t.tone]}`}
            />
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
