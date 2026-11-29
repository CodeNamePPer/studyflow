"use client";

import { Check, X } from "lucide-react";
import { useEffect } from "react";
import { useT } from "@/lib/i18n/useT";
import { PAPER_COLORS, PAPER_TEMPLATES, type PaperColor, type PaperTemplate } from "@/lib/types";
import { paperPreviewStyle } from "./paper";

export const templateLabel = (template: PaperTemplate) => PAPER_TEMPLATES.find((x) => x.value === template)?.label ?? "Blank";

/** Compact miniature page swatch showing both the paper colour and pattern. */
export function PaperPreviewIcon({ template, paperColor = "white" }: { template: PaperTemplate; paperColor?: PaperColor }) {
  return (
    <span
      aria-hidden
      className="inline-block h-6 w-5 shrink-0 rounded-[3px] border border-slate-500/40 shadow-[0_1px_2px_rgba(15,23,42,0.14)]"
      style={paperPreviewStyle(template, paperColor)}
    />
  );
}

interface DialogProps {
  open: boolean;
  template: PaperTemplate;
  paperColor: PaperColor;
  onSelect: (patch: { template?: PaperTemplate; paperColor?: PaperColor }) => void;
  onApplyAll?: () => void;
  onClose: () => void;
}

/** Responsive bottom-sheet / modal picker with illustrated previews for paper template and colour. */
export function PaperPickerDialog({ open, template, paperColor, onSelect, onApplyAll, onClose }: DialogProps) {
  const t = useT();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Paper style")}
        className="pb-safe max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-paper p-4 shadow-ink-lg sm:max-w-[420px] sm:rounded-2xl sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">{t("Paper style")}</h2>
          <button
            type="button"
            aria-label={t("Close")}
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <section aria-labelledby="paper-colour-heading" className="mb-5">
          <p id="paper-colour-heading" className="mb-2 text-xs font-semibold text-muted">
            {t("Paper colour")}
          </p>
          <div role="radiogroup" aria-label={t("Paper colour")} className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {PAPER_COLORS.map((c) => {
              const active = c.value === paperColor;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelect({ paperColor: c.value })}
                  className={`flex min-h-[62px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2 transition-colors ${
                    active ? "border-ink bg-sunken/80" : "border-line hover:border-ink/40"
                  }`}
                >
                  <span
                    className="grid h-7 w-7 place-items-center rounded-full border border-slate-400/50 shadow-sm"
                    style={{ backgroundColor: c.bg }}
                  >
                    {active && <Check size={14} strokeWidth={2.5} className={c.value === "dark" ? "text-white" : "text-slate-900"} />}
                  </span>
                  <span className="line-clamp-1 text-center text-[11px] font-medium leading-tight text-ink">{t(c.label)}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="paper-template-heading" className="mb-5">
          <p id="paper-template-heading" className="mb-2 text-xs font-semibold text-muted">
            {t("Paper template")}
          </p>
          <div role="radiogroup" aria-label={t("Paper template")} className="grid grid-cols-2 gap-3">
            {PAPER_TEMPLATES.map((tpl) => {
              const active = tpl.value === template;
              return (
                <button
                  key={tpl.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelect({ template: tpl.value })}
                  className={`flex flex-col overflow-hidden rounded-xl border-2 text-left transition-all ${
                    active ? "border-ink shadow-ink" : "border-line hover:border-ink/40"
                  }`}
                >
                  <div className="w-full bg-[#d8dde6] p-2.5 dark:bg-[#0d0f14]">
                    <div
                      className="h-24 w-full rounded-[4px] ring-1 ring-slate-900/15 shadow-sm sm:h-28"
                      style={paperPreviewStyle(tpl.value, paperColor)}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-paper px-3 py-2">
                    <span className="text-[13px] font-medium text-ink">{t(tpl.label)}</span>
                    {active && (
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-paper">
                        <Check size={12} strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          {onApplyAll && (
            <button
              type="button"
              onClick={() => {
                onApplyAll();
                onClose();
              }}
              className="mr-auto rounded-md px-2.5 py-2 text-[13px] font-medium text-muted hover:bg-ink/5 hover:text-ink"
            >
              {t("Apply to all pages")}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-md bg-ink px-4 text-sm font-medium text-paper transition-colors hover:bg-ink/90"
          >
            {t("Done")}
          </button>
        </div>
      </div>
    </div>
  );
}
