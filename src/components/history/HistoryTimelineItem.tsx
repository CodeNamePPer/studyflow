"use client";

import { RotateCcw } from "lucide-react";
import type { HistoryEntry } from "@/lib/history";
import { useT } from "@/lib/i18n/useT";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { EntityTypeIcon } from "./EntityTypeIcon";
import {
  actionLabel,
  entityLabel,
  fallbackEntityTitle,
  formatExactTimestamp,
  formatRelativeTimestamp,
} from "./format";
import { HistoryDiffView } from "./HistoryDiffView";

export function HistoryTimelineItem({
  entry,
  nowMs,
  isFirstInDay,
  isLastInDay,
  onSelectRevert,
}: {
  entry: HistoryEntry;
  nowMs: number;
  isFirstInDay: boolean;
  isLastInDay: boolean;
  onSelectRevert: (entry: HistoryEntry) => void;
}) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const universes = useUniverseStore((s) => s.universes);

  const subtype = entry.metadata?.subtype;
  const title = entry.entityTitle || fallbackEntityTitle(entry.entityType, subtype, t);
  const typeText = entityLabel(entry.entityType, subtype, t);
  const actText = actionLabel(entry.action, t);
  const relTime = formatRelativeTimestamp(entry.timestamp, nowMs, use24h, t);
  const exactTime = formatExactTimestamp(entry.timestamp, use24h);
  const coalesced = entry.metadata?.coalescedCount ?? 1;

  const parentSpaceName =
    entry.parentId && universes[entry.parentId]
      ? universes[entry.parentId].name
      : entry.metadata?.parentTitle;

  const isCreate = entry.action === "create";
  const ctaText = isCreate ? t("Undo…") : t("Restore…");
  const ctaAriaLabel = isCreate
    ? t("Undo creation of “{title}”", { title })
    : t("Restore “{title}”", { title });

  const pipClass =
    entry.action === "create"
      ? "h-2 w-2 bg-ink"
      : entry.action === "delete"
        ? "h-2 w-2 bg-danger"
        : entry.action === "revert"
          ? "h-[9px] w-[9px] bg-accent ring-2 ring-accent/35"
          : "h-2 w-2 border-[1.5px] border-muted bg-paper";

  const actionBadgeClass =
    entry.action === "create"
      ? "rounded-full bg-ink/8 px-2 py-0.5 text-[11px] font-medium text-ink"
      : entry.action === "delete"
        ? "rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-medium text-danger"
        : entry.action === "revert"
          ? "rounded-full border border-accent/60 bg-accent/25 px-2 py-0.5 text-[11px] font-medium text-ink"
          : "text-[11px] font-medium text-muted";

  return (
    <li className="relative flex gap-3 px-4 py-3 transition-colors hover:bg-sunken/45">
      {/* Notebook revision margin spine (flush top/bottom across consecutive items) */}
      <div className="relative -my-3 flex w-4 shrink-0 justify-center" aria-hidden>
        {!isFirstInDay && <span className="absolute left-1/2 top-0 h-[18px] w-px -translate-x-1/2 bg-line" />}
        {!isLastInDay && <span className="absolute bottom-0 left-1/2 top-[22px] w-px -translate-x-1/2 bg-line" />}
        <span className={`relative z-10 mt-[18px] shrink-0 rounded-full ${pipClass}`} />
      </div>

      {/* Entry body */}
      <div className="min-w-0 flex-1">
        {/* Line 1: Entity icon + title + relative timestamp */}
        <div className="flex items-start gap-2">
          <EntityTypeIcon entityType={entry.entityType} subtype={subtype} size={14} className="mt-[4px] shrink-0 text-muted" />
          <p className="min-w-0 flex-1 truncate text-sm font-medium leading-snug text-ink">{title}</p>
          <time
            dateTime={entry.timestamp}
            title={exactTime}
            aria-label={exactTime}
            className="tabular shrink-0 pt-0.5 text-xs text-muted"
          >
            {relTime}
          </time>
        </div>

        {/* Line 2: Entity pill + action badge + coalesced cue + always-visible CTA */}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted">
            {typeText}
          </span>
          <span className={actionBadgeClass}>{actText}</span>
          {coalesced > 1 && (
            <span className="tabular text-[11px] text-muted">
              {t("{n} edits combined", { n: coalesced })}
            </span>
          )}
          <button
            type="button"
            aria-label={ctaAriaLabel}
            onClick={() => onSelectRevert(entry)}
            className="ml-auto inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-sunken hover:text-ink active:opacity-85"
          >
            <RotateCcw size={12} strokeWidth={2} aria-hidden />
            <span>{ctaText}</span>
          </button>
        </div>

        {/* Line 3: Calm create context OR scannable field diffs */}
        {isCreate ? (
          parentSpaceName ? (
            <p className="mt-1.5 truncate text-xs text-muted">
              {t("In {space}", { space: parentSpaceName })}
            </p>
          ) : null
        ) : (
          entry.diffs.length > 0 && (
            <HistoryDiffView
              diffs={entry.diffs}
              entityType={entry.entityType}
              tone={entry.action}
              maxVisible={3}
            />
          )
        )}
      </div>
    </li>
  );
}
