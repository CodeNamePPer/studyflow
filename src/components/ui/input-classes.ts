/** Shared input chrome without width, vertical padding, or font-size so callers can size freely without Tailwind v4 cascade clashes. */
export const inputBaseClass =
  "rounded-[6px] border border-line bg-paper px-3 font-medium text-ink outline-none transition-colors focus:border-ink/40 focus:ring-2 focus:ring-focus/20";

/** Default full-width input class used by standard form fields. */
export const inputClass = `${inputBaseClass} w-full py-2 text-[14px]`;
