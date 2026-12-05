"use client";

import { motion } from "motion/react";
import { useLinkStatus } from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

interface PendingStore {
  setPending: (id: string, pending: boolean) => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => boolean;
  getServerSnapshot: () => boolean;
}

function createPendingStore(): PendingStore {
  const activeIds = new Set<string>();
  const listeners = new Set<() => void>();
  let isPending = false;

  return {
    setPending(id, pending) {
      const had = activeIds.has(id);
      if (pending === had) return;
      if (pending) {
        activeIds.add(id);
      } else {
        activeIds.delete(id);
      }
      const next = activeIds.size > 0;
      if (next !== isPending) {
        isPending = next;
        for (const listener of listeners) {
          listener();
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return isPending;
    },
    getServerSnapshot() {
      return false;
    },
  };
}

const NavigationPendingContext = createContext<PendingStore | null>(null);

const NOOP_SUBSCRIBE = () => () => {};
const FALSE_SNAPSHOT = () => false;

/**
 * Tracks how many active Next.js `<Link>` descendants currently report `pending === true`.
 * Uses an external store so pending state changes only re-render subscribers (like `TopProgressBar`),
 * never the entire shell subtree.
 */
export function NavigationPendingProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createPendingStore);
  return <NavigationPendingContext.Provider value={store}>{children}</NavigationPendingContext.Provider>;
}

function useNavigationPending(): boolean {
  const store = useContext(NavigationPendingContext);
  return useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    store ? store.getSnapshot : FALSE_SNAPSHOT,
    store ? store.getServerSnapshot : FALSE_SNAPSHOT,
  );
}

function useReportLinkPending(pending: boolean) {
  const store = useContext(NavigationPendingContext);
  const id = useId();

  useEffect(() => {
    if (!store) return;
    store.setPending(id, pending);
  }, [store, id, pending]);

  useEffect(() => {
    if (!store) return;
    return () => {
      store.setPending(id, false);
    };
  }, [store, id]);
}

/**
 * Invisible reporter placed inside a Next.js `<Link>` so its `useLinkStatus()` pending state
 * feeds `TopProgressBar`. Renders nothing.
 */
export function LinkPendingReporter() {
  const { pending } = useLinkStatus();
  useReportLinkPending(pending);
  return null;
}

/**
 * Fixed-size inline highlighter dot placed inside a Next.js `<Link>`.
 * Stays `opacity-0` (zero layout shift) when idle and reveals a subtle pulsing dot
 * after a 120ms CSS delay when navigation is pending, so instant prefetched routes never flicker.
 */
export function LinkPendingDot({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  useReportLinkPending(pending);
  return (
    <span
      aria-hidden="true"
      data-pending={pending ? "true" : undefined}
      className={`link-pending-dot pointer-events-none inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent ${
        pending ? "is-pending" : ""
      } ${className}`}
    />
  );
}

type BarPhase = "idle" | "running" | "finishing";

const SHOW_DELAY_MS = 120;
const FINISH_DURATION_MS = 380;

/**
 * Sticky 2px highlighter bar at the very top of `<main>`.
 * Waits ~120ms before sweeping across so fast/prefetched transitions never flash,
 * holds below 100% until navigation completes, then finishes to 100% and fades out cleanly.
 */
export function TopProgressBar() {
  const isPending = useNavigationPending();
  const [bar, setBar] = useState<{ phase: BarPhase; runId: number }>({
    phase: "idle",
    runId: 0,
  });
  const phaseRef = useRef<BarPhase>("idle");
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearTimers = () => {
      if (showTimerRef.current !== null) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (finishTimerRef.current !== null) {
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
    };

    if (isPending) {
      clearTimers();
      if (phaseRef.current !== "running") {
        showTimerRef.current = setTimeout(() => {
          phaseRef.current = "running";
          setBar((prev) => ({ phase: "running", runId: prev.runId + 1 }));
        }, SHOW_DELAY_MS);
      }
    } else {
      if (showTimerRef.current !== null) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (phaseRef.current === "running") {
        finishTimerRef.current = setTimeout(() => {
          phaseRef.current = "finishing";
          setBar((prev) => ({ ...prev, phase: "finishing" }));
          finishTimerRef.current = setTimeout(() => {
            phaseRef.current = "idle";
            setBar((prev) => ({ ...prev, phase: "idle" }));
          }, FINISH_DURATION_MS);
        }, 0);
      } else if (phaseRef.current === "finishing") {
        finishTimerRef.current = setTimeout(() => {
          phaseRef.current = "idle";
          setBar((prev) => ({ ...prev, phase: "idle" }));
        }, FINISH_DURATION_MS);
      }
    }

    return clearTimers;
  }, [isPending]);

  if (bar.phase === "idle") return null;

  const isFinishing = bar.phase === "finishing";

  return (
    <div aria-hidden="true" className="pointer-events-none sticky top-0 z-50 h-0 w-full overflow-visible">
      <motion.div
        key={bar.runId}
        initial={{ scaleX: 0.04, opacity: 0 }}
        animate={isFinishing ? { scaleX: 1, opacity: 0 } : { scaleX: 0.86, opacity: 1 }}
        transition={
          isFinishing
            ? {
                scaleX: { duration: 0.16, ease: [0.2, 0, 0, 1] },
                opacity: { duration: 0.2, delay: 0.14, ease: "easeOut" },
              }
            : {
                scaleX: { duration: 6, ease: [0.08, 0.82, 0.17, 1] },
                opacity: { duration: 0.14, ease: "easeOut" },
              }
        }
        className="nav-progress-bar absolute inset-x-0 top-0 h-[2px] origin-left bg-accent"
      />
    </div>
  );
}
