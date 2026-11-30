"use client";

import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string, serverValue = false) {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

export const useIsDesktop = () => useMediaQuery("(min-width: 1024px)", true);
export const useIsMobile = () => useMediaQuery("(max-width: 639px)", false);

let nowCache = 0;
const readNow = () => {
  const minute = Math.floor(Date.now() / 60_000) * 60_000;
  if (minute !== nowCache) nowCache = minute;
  return nowCache;
};

/**
 * Current time (minute resolution) that only exists in the browser.
 * Returns null while prerendering, so the server never bakes in a stale date.
 */
export function useNow(): number | null {
  return useSyncExternalStore(
    (cb) => {
      const t = setInterval(cb, 30_000);
      return () => clearInterval(t);
    },
    readNow,
    () => null,
  );
}

const noop = () => () => {};

/** "⌘" on Apple devices, "Ctrl" elsewhere, for shortcut hints ("Ctrl" while prerendering). */
export function useModKey(): string {
  return useSyncExternalStore(
    noop,
    () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl"),
    () => "Ctrl",
  );
}
