"use client";

import { AnimatePresence, motion } from "motion/react";
import { useToast } from "@/store/useToast";

const tone = {
  info: "bg-paper text-ink",
  success: "bg-ink text-paper",
  error: "bg-danger text-white",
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
            className={`pointer-events-auto relative max-w-sm rounded-lg px-4 py-2.5 text-left text-sm font-medium shadow-ink ${tone[t.tone]}`}
          >
            {t.message}
            <span
              aria-hidden
              className={`absolute -bottom-[9px] left-8 h-4 w-4 rotate-45 border-b border-r border-line ${tone[t.tone]}`}
            />
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
