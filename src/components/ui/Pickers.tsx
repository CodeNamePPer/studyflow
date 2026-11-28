"use client";

import { Check } from "lucide-react";
import { Icon, ICONS } from "@/lib/icons";
import { UNIVERSE_COLORS } from "@/lib/seed";
import type { CardShape } from "@/lib/types";

export function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Icon" className="grid grid-cols-8 gap-1 sm:grid-cols-12">
      {ICONS.map((icon) => (
        <button
          key={icon}
          type="button"
          role="radio"
          aria-checked={value === icon}
          aria-label={icon}
          title={icon}
          onClick={() => onChange(icon)}
          className={`grid aspect-square place-items-center rounded-md border-2 text-lg transition ${
            value === icon ? "border-ink bg-done shadow-ink-sm" : "border-transparent hover:bg-ink/5"
          }`}
        >
          <Icon name={icon} size={18} />
        </button>
      ))}
    </div>
  );
}

/** Color dots. "" means "theme default" and is drawn as a crossed-out swatch. */
export function ColorPicker({
  value,
  onChange,
  colors = UNIVERSE_COLORS,
  custom = false,
  label = "Color",
}: {
  value: string;
  onChange: (color: string) => void;
  colors?: string[];
  custom?: boolean;
  label?: string;
}) {
  const isCustom = custom && value && !colors.includes(value);
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      {colors.map((c) => (
        <button
          key={c || "default"}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c || "Theme default"}
          title={c || "Theme default"}
          onClick={() => onChange(c)}
          style={c ? { background: c } : undefined}
          className={`relative grid h-8 w-8 place-items-center rounded-full border-[2.5px] border-ink transition ${
            c ? "" : "tone-hatch bg-paper"
          } ${value === c ? "scale-110 shadow-ink-sm" : "hover:scale-105"}`}
        >
          {value === c && <Check size={14} strokeWidth={4} className="text-paper mix-blend-difference" />}
        </button>
      ))}
      {custom && (
        <label
          title="Pick any color"
          className={`relative grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full border-[2.5px] border-ink transition ${
            isCustom ? "scale-110 shadow-ink-sm" : "hover:scale-105"
          }`}
          style={{ background: isCustom ? value : "conic-gradient(#ff2e4d, #f5b800, #22b573, #1e9bff, #6c5cff, #ff4fb3, #ff2e4d)" }}
        >
          <span className="sr-only">Custom color</span>
          <input
            type="color"
            value={isCustom ? value : "#ff2e4d"}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      )}
    </div>
  );
}

export const SHAPES: { id: CardShape; label: string }[] = [
  { id: "rounded", label: "Rounded" },
  { id: "sharp", label: "Sharp" },
  { id: "pill", label: "Pill" },
  { id: "bubble", label: "Bubble" },
];

/** Card shape choices, each drawn as a tiny card. */
export function ShapePicker({
  value,
  onChange,
  allowDefault = false,
}: {
  value: CardShape | null;
  onChange: (s: CardShape | null) => void;
  allowDefault?: boolean;
}) {
  const options: { id: CardShape | null; label: string }[] = allowDefault ? [{ id: null, label: "Default" }, ...SHAPES] : SHAPES;
  return (
    <div role="radiogroup" aria-label="Card shape" className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id ?? "default"}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`flex flex-col items-center gap-1 rounded-md border-2 px-2 py-1.5 text-[11px] font-bold transition ${
            value === o.id ? "border-ink bg-done" : "border-transparent hover:bg-ink/5"
          }`}
        >
          <span
            className={`block h-6 w-10 border-[2.5px] border-ink bg-paper ${
              o.id ? `shape-${o.id}` : "tone-hatch rounded-md border-dashed"
            }`}
          />
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-bold">{label}</span>
      {children}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1">
      <span>
        <span className="block text-sm font-bold">{label}</span>
        {hint && <span className="block text-xs leading-snug text-ink/60">{hint}</span>}
      </span>
      <span className="relative mt-0.5 shrink-0">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="block h-7 w-12 rounded-full border-[2.5px] border-ink bg-tone transition peer-checked:bg-accent peer-focus-visible:outline-3 peer-focus-visible:outline-accent" />
        <span className="absolute left-1 top-1 h-5 w-5 rounded-full border-2 border-ink bg-paper transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/** Segmented control */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex overflow-hidden rounded-md border-[2.5px] border-ink">
      {options.map((o, i) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`px-3 py-1.5 text-sm font-bold transition ${i ? "border-l-2 border-ink" : ""} ${
            value === o.id ? "bg-ink text-paper" : "bg-paper hover:bg-ink/5"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const inputClass =
  "w-full rounded-md border-[2.5px] border-ink bg-paper px-3 py-2 text-[15px] font-medium text-ink outline-none focus:shadow-ink-sm";
