"use client";

import { useCallback } from "react";
import { getSettings, useSettings } from "@/store/useSettings";
import { dateLocaleFor, translate, type Vars } from "./index";

export type T = (key: string, vars?: Vars) => string;

/** Translator for the current language. Components that call it re-render when the language changes. */
export function useT(): T {
  const lang = useSettings((s) => s.language);
  return useCallback((key: string, vars?: Vars) => translate(lang, key, vars), [lang]);
}

/** Same, outside React (toasts, store actions). Reads the language at call time. */
export const tr: T = (key, vars) => translate(getSettings().language, key, vars);

/** "1 task" / "3 tasks" in English; Thai has no plural, so both keys share one translation. */
export const plural = (t: T, n: number, one: string, many: string) => t(n === 1 ? one : many, { n });

/** Locale string for toLocaleDateString / Intl, following the UI language. */
export const dateLocale = () => dateLocaleFor(getSettings().language);
