"use client";

import { useId } from "react";
import { Check } from "lucide-react";
import { Icon, ICONS } from "@/lib/icons";
import { UNIVERSE_COLORS } from "@/lib/seed";
import type { CardShape } from "@/lib/types";
import { useT } from "@/lib/i18n/useT";

export function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t("Icon")} className="grid grid-cols-8 gap-1 sm:grid-cols-12">
      {ICONS.map((icon) => (
        <button
          key={icon}
          type="button"
          role="radio"
          aria-checked={value === icon}
          aria-label={icon}
          title={icon}
          onClick={() => onChange(icon)}
          className={`grid aspect-square place-items-center rounded-md border text-lg transition ${
            value === icon ? "border-ink bg-sunken" : "border-transparent hover:bg-ink/5"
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
  const t = useT();
  const isCustom = custom && value && !colors.includes(value);
  return (
    <div role="radiogroup" aria-label={t(label)} className="flex flex-wrap items-center gap-2">
      {colors.map((c) => (
        <button
          key={c || "default"}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c || t("Theme default")}
          title={c || t("Theme default")}
          onClick={() => onChange(c)}
          style={c ? { background: c } : undefined}
          className={`relative grid h-8 w-8 place-items-center rounded-full border border-line transition ${
            c ? "" : "tone-hatch bg-paper"
          } ${value === c ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "hover:opacity-85"}`}
        >
          {value === c && <Check size={14} strokeWidth={4} className="text-paper mix-blend-difference" />}
        </button>
      ))}
      {custom && (
        <label
          title={t("Pick any color")}
          className={`relative grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-line transition ${
            isCustom ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "hover:opacity-85"
          }`}
          style={{ background: isCustom ? value : "conic-gradient(#ff2e4d, #f5b800, #22b573, #1e9bff, #6c5cff, #ff4fb3, #ff2e4d)" }}
        >
          <span className="sr-only">{t("Custom color")}</span>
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
  const t = useT();
  const options: { id: CardShape | null; label: string }[] = allowDefault ? [{ id: null, label: "Default" }, ...SHAPES] : SHAPES;
  return (
    <div
      role="radiogroup"
      aria-label={t("Card shape")}
      className={`grid gap-2 ${allowDefault ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4"}`}
    >
      {options.map((o) => {
        const active = value === o.id;
        return (
          <button
            key={o.id ?? "default"}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.id)}
            className={`flex flex-col items-center gap-1.5 rounded-[8px] border px-2 py-2.5 text-[11.5px] font-medium transition-colors duration-150 ${
              active
                ? "border-ink bg-sunken/70 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
                : "border-line/85 bg-paper text-muted hover:border-ink/30 hover:text-ink"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-7 w-12 items-center gap-1.5 border border-line bg-paper px-1.5 ${
                o.id ? `shape-${o.id}` : "tone-hatch rounded-[6px] border-dashed"
              }`}
            >
              {o.id && (
                <>
                  <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                  <span className="flex flex-1 flex-col gap-1">
                    <span className="h-1 w-full rounded-full bg-ink/30" />
                    <span className="h-1 w-2/3 rounded-full bg-ink/15" />
                  </span>
                </>
              )}
            </span>
            <span>{t(o.label)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

/** Tactile pill switch control matching StudyFlow's quiet surface craft. */
export function Switch({
  checked,
  onChange,
  ariaLabel,
  id,
  disabled = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-45 ${
        checked ? "bg-ink" : "bg-ink/20 hover:bg-ink/28"
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none block h-[18px] w-[18px] rounded-full bg-paper shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150 ${
          checked ? "translate-x-[20px]" : "translate-x-[2px]"
        }`}
      />
    </button>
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
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-snug text-muted">{hint}</span>}
      </label>
      <Switch id={id} checked={checked} onChange={onChange} />
    </div>
  );
}

/** Segmented control — sunken track with elevated paper active pill (matches Sidebar nav). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex max-w-full flex-wrap items-center rounded-[8px] border border-line/80 bg-sunken p-0.5"
    >
      {options.map((o) => {
        const active = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.id)}
            className={`rounded-[6px] font-medium transition-colors duration-150 ${
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1 text-[13px]"
            } ${
              active
                ? "bg-paper text-ink ring-1 ring-inset ring-ink/[0.06] shadow-[0_1px_2px_rgb(0_0_0/0.06)]"
                : "text-muted hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const inputClass =
  "w-full rounded-[6px] border border-line bg-paper px-3 py-2 text-[14px] font-medium text-ink outline-none transition-colors focus:border-ink/40 focus:ring-2 focus:ring-focus/20";
