"use client";

import { AnimatePresence, motion } from "motion/react";
import { useToast } from "@/store/useToast";

const tone = {
  info: "bg-paper text-ink",
  success: "bg-ink text-paper",
  error: "bg-danger text-white",
};

/** Short confirmations, above the bottom nav on phones. */
export function Toaster() {
  const toasts = useToast((s) => s.toasts);
  const dismiss = useToast((s) => s.dismiss);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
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
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
