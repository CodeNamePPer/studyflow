"use client";

import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

const PAGE_EASE: [number, number, number, number] = [0.2, 0, 0, 1];
const PAGE_TRANSITION = { duration: 0.16, ease: PAGE_EASE };

/**
 * Quiet route-change crossfade matching docs/product/06-design-system.md.
 * Skips initial animation on first SSR/hydration mount (no flash or hydration warning).
 * Uses opacity-only on `/projects/[id]` so React Flow canvas coordinates/transforms stay untouched.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [nav, setNav] = useState<{ prev: string; navigated: boolean }>({
    prev: pathname,
    navigated: false,
  });

  if (nav.prev !== pathname) {
    setNav({ prev: pathname, navigated: true });
  }

  const isCanvas = pathname.startsWith("/projects/") && pathname !== "/projects";

  return (
    <motion.div
      key={pathname}
      initial={nav.navigated ? (isCanvas ? { opacity: 0 } : { opacity: 0, y: 4 }) : false}
      animate={isCanvas ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={PAGE_TRANSITION}
    >
      {children}
    </motion.div>
  );
}
