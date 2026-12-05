"use client";

import { ArrowRight, CheckCircle2, Circle, Minus, Plus } from "lucide-react";
import { useState } from "react";
import type { ChecklistItemDiff, FieldDiff, HistoryAction, HistoryEntityType } from "@/lib/history";
import { useT } from "@/lib/i18n/useT";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { fieldLabel, formatScalarValue, isLongTextField, type FormattedValue } from "./format";

function ValuePill({ formatted, strikethrough }: { formatted: FormattedValue; strikethrough?: boolean }) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 break-words [overflow-wrap:anywhere] ${
        strikethrough
          ? "text-muted line-through decoration-muted/60"
          : formatted.empty
            ? "italic text-muted"
            : "font-medium text-ink"
      }`}
    >
      {(formatted.dotColor || formatted.dotClass) && (
        <span
          aria-hidden
          className={`h-2 w-2 shrink-0 rounded-full ${formatted.dotClass ?? ""}`}
          style={formatted.dotColor ? { background: formatted.dotColor } : undefined}
        />
      )}
      <span>{formatted.text}</span>
    </span>
  );
}

function ChecklistDiffRows({ diffs }: { diffs: ChecklistItemDiff[] }) {
  const t = useT();
  return (
    <ul className="space-y-1 text-[13px] leading-snug">
      {diffs.map((item, idx) => {
        const key = `${item.id}-${item.kind}-${idx}`;
        if (item.kind === "added") {
          return (
            <li key={key} className="flex items-start gap-1.5 text-ink">
              <Plus size={13} strokeWidth={2.2} className="mt-0.5 shrink-0 text-success" aria-hidden />
              <span className="sr-only">{t("Added")}: </span>
              <ins className="break-words no-underline [overflow-wrap:anywhere]">{item.afterText ?? item.text}</ins>
            </li>
          );
        }
        if (item.kind === "removed") {
          return (
            <li key={key} className="flex items-start gap-1.5 text-muted">
              <Minus size={13} strokeWidth={2.2} className="mt-0.5 shrink-0 text-danger" aria-hidden />
              <span className="sr-only">{t("Removed")}: </span>
              <del className="break-words decoration-muted/60 [overflow-wrap:anywhere]">{item.beforeText ?? item.text}</del>
            </li>
          );
        }
        if (item.kind === "toggled") {
          const done = Boolean(item.afterDone);
          return (
            <li key={key} className="flex items-start gap-1.5 text-ink">
              {done ? (
                <CheckCircle2 size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-success" aria-hidden />
              ) : (
                <Circle size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-muted" aria-hidden />
              )}
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                {item.text}{" "}
                <span className="text-xs text-muted">({done ? t("Checked") : t("Unchecked")})</span>
              </span>
            </li>
          );
        }
        return (
          <li key={key} className="flex flex-wrap items-center gap-1.5">
            <span className="sr-only">{t("Before")}: </span>
            <del className="break-words text-muted decoration-muted/60 [overflow-wrap:anywhere]">{item.beforeText ?? ""}</del>
            <ArrowRight size={12} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
            <span className="sr-only">{t("After")}: </span>
            <ins className="break-words font-medium text-ink no-underline [overflow-wrap:anywhere]">{item.afterText ?? item.text}</ins>
          </li>
        );
      })}
    </ul>
  );
}

function LongTextDiff({ before, after }: { before: unknown; after: unknown }) {
  const t = useT();
  const prev = typeof before === "string" ? before.trim() : "";
  const next = typeof after === "string" ? after.trim() : "";

  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      <div className="border-l-2 border-danger/50 bg-paper px-2.5 py-1.5">
        <span className="mr-1.5 font-medium text-muted">{t("Before")}:</span>
        {prev ? (
          <del className="line-clamp-2 break-words text-muted no-underline [overflow-wrap:anywhere]">{prev}</del>
        ) : (
          <span className="italic text-muted">{t("Empty")}</span>
        )}
      </div>
      <div className="border-l-2 border-success/60 bg-paper px-2.5 py-1.5">
        <span className="mr-1.5 font-medium text-ink">{t("After")}:</span>
        {next ? (
          <ins className="line-clamp-2 break-words text-ink no-underline [overflow-wrap:anywhere]">{next}</ins>
        ) : (
          <span className="italic text-muted">{t("Empty")}</span>
        )}
      </div>
    </div>
  );
}

export function HistoryDiffView({
  diffs,
  entityType,
  tone = "neutral",
  maxVisible = 3,
  className = "mt-2",
}: {
  diffs: FieldDiff[];
  entityType: HistoryEntityType;
  tone?: HistoryAction | "neutral";
  maxVisible?: number;
  className?: string;
}) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const universes = useUniverseStore((s) => s.universes);
  const semesters = useUniverseStore((s) => s.semesters);
  const [expanded, setExpanded] = useState(false);

  if (diffs.length === 0) return null;

  const limit = expanded ? diffs.length : maxVisible;
  const visible = diffs.slice(0, limit);
  const hiddenCount = diffs.length - visible.length;

  const containerTone =
    tone === "revert"
      ? "border-l-2 border-accent bg-accent/12"
      : tone === "delete"
        ? "border-l-2 border-danger/60 bg-danger/5"
        : "border-l-2 border-line bg-sunken/70";

  const ctx = { t, use24h, universes, semesters, entityType };

  return (
    <div className={`${className} px-3 py-2 ${containerTone}`}>
      <dl className="space-y-1.5">
        {visible.map((diff) => {
          const label = fieldLabel(diff.field, entityType, t);
          const isChecklist = diff.field === "checklist" && Array.isArray(diff.checklistDiffs) && diff.checklistDiffs.length > 0;
          const isLong = isLongTextField(diff.field);
          const isTabular = diff.field === "date" || diff.field === "startsOn" || diff.field === "endsOn" || diff.field === "startTime" || diff.field === "endTime" || diff.field === "estimateMin";

          if (isChecklist) {
            return (
              <div key={diff.field} className="space-y-1">
                <dt className="text-xs font-medium text-muted">{label}</dt>
                <dd>
                  <ChecklistDiffRows diffs={diff.checklistDiffs!} />
                </dd>
              </div>
            );
          }

          if (isLong) {
            return (
              <div key={diff.field} className="space-y-1">
                <dt className="text-xs font-medium text-muted">{label}</dt>
                <dd>
                  <LongTextDiff before={diff.before} after={diff.after} />
                </dd>
              </div>
            );
          }

          const beforeVal = formatScalarValue(diff.field, diff.before, ctx);
          const afterVal = formatScalarValue(diff.field, diff.after, ctx);

          return (
            <div
              key={diff.field}
              className="grid grid-cols-1 gap-x-2.5 gap-y-0.5 min-[380px]:grid-cols-[80px_minmax(0,1fr)]"
            >
              <dt className="truncate text-xs font-medium leading-5 text-muted">{label}</dt>
              <dd className={`flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] leading-5 ${isTabular ? "tabular" : ""}`}>
                {diff.kind === "added" ? (
                  <>
                    <span className="sr-only">{t("Added")}: </span>
                    <ins className="no-underline">
                      <ValuePill formatted={afterVal} />
                    </ins>
                  </>
                ) : diff.kind === "removed" ? (
                  <>
                    <span className="sr-only">{t("Removed")}: </span>
                    <del className="no-underline">
                      <ValuePill formatted={beforeVal} strikethrough />
                    </del>
                    <ArrowRight size={12} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
                    <span className="italic text-muted">{t("None")}</span>
                  </>
                ) : (
                  <>
                    <span className="sr-only">{t("Before")}: </span>
                    <del className="no-underline">
                      <ValuePill formatted={beforeVal} strikethrough />
                    </del>
                    <ArrowRight size={12} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
                    <span className="sr-only">{t("After")}: </span>
                    <ins className="no-underline">
                      <ValuePill formatted={afterVal} />
                    </ins>
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>

      {(hiddenCount > 0 || (expanded && diffs.length > maxVisible)) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          {expanded
            ? t("Show fewer")
            : hiddenCount === 1
              ? t("Show 1 more change")
              : t("Show {n} more changes", { n: hiddenCount })}
        </button>
      )}
    </div>
  );
}
