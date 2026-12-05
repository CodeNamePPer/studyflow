"use client";

import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useT } from "@/lib/i18n/useT";

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  subheader,
  bodyClassName = "px-5 py-4",
  size = "md",
  fixedHeight = false,
  zIndex = "z-50",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** optional pinned bar between header and scrollable body (e.g. underline tabs) */
  subheader?: ReactNode;
  /** override scrollable body padding/background when needed */
  bodyClassName?: string;
  size?: "md" | "lg";
  /** keeps the dialog height constant across tab switches so only the inner content scrolls */
  fixedHeight?: boolean;
  zIndex?: string;
}) {
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={`fixed inset-0 ${zIndex} flex items-end justify-center bg-black/55 sm:items-center sm:p-4`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-xl border border-line bg-paper text-ink shadow-ink-lg sm:rounded-xl ${
              size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"
            } ${fixedHeight ? "h-[85dvh] sm:h-[580px]" : ""}`}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 6, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              className={`flex items-center justify-between px-5 ${
                subheader ? "pb-2 pt-3.5" : "border-b border-line py-3"
              }`}
            >
              <h2 className="font-sfx text-lg">{title}</h2>
              <button
                type="button"
                aria-label={t("Close")}
                onClick={onClose}
                className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors hover:bg-ink/5 hover:text-ink"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>
            {subheader && <div className="shrink-0 border-b border-line bg-paper">{subheader}</div>}
            <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>{children}</div>
            {footer && <div className="pb-safe flex justify-end gap-2 border-t border-line bg-paper px-5 pt-3">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
