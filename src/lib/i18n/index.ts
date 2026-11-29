import { TH } from "./th.ts";

/*
  UI language. The English text is the key: t("Add task") shows "Add task" in English and
  TH["Add task"] in Thai. A missing Thai entry falls back to English (and fails `npm test`).
  Placeholders use {name}: t("{n} due today", { n: 3 }).
*/

export type Lang = "en" | "th";

export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: "en", label: "English", short: "EN" },
  { id: "th", label: "ไทย", short: "TH" },
];

export type Vars = Record<string, string | number>;

export function translate(lang: Lang, key: string, vars?: Vars) {
  const text = lang === "th" ? (TH[key] ?? key) : key;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

/** Locale for dates and times: Thai uses the Buddhist year, English uses day-month order. */
export const dateLocaleFor = (lang: Lang) => (lang === "th" ? "th-TH" : "en-GB");

/** First visit: follow the browser. */
export const detectLang = (): Lang =>
  typeof navigator !== "undefined" && /^th\b/i.test(navigator.language) ? "th" : "en";

export const normalizeLang = (v: unknown): Lang | null => (v === "th" || v === "en" ? v : null);
