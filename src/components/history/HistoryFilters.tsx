"use client";

import { Search, X } from "lucide-react";
import type { RefObject } from "react";
import type { HistoryAction, HistoryEntityType } from "@/lib/history";
import { useT } from "@/lib/i18n/useT";
import { useSettings } from "@/store/useSettings";
import type { HistoryEntityFilter } from "@/store/useUI";
import { EntityTypeIcon } from "./EntityTypeIcon";
import { fallbackEntityTitle } from "./format";

export type EntityGroupId = "all" | "task" | "note" | "universe" | "schedule";

export function entityTypesForGroup(group: EntityGroupId): HistoryEntityType[] | undefined {
  switch (group) {
    case "all":
      return undefined;
    case "task":
      return ["task"];
    case "note":
      return ["note"];
    case "universe":
      return ["universe"];
    case "schedule":
      return ["event", "semester"];
  }
}

export function HistoryFilters({
  searchRef,
  query,
  onQueryChange,
  entityGroup,
  onEntityGroupChange,
  actionFilter,
  onActionFilterChange,
  scope,
  scopeTitle,
  onClearScope,
  hasActiveFilters,
  onResetFilters,
}: {
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (q: string) => void;
  entityGroup: EntityGroupId;
  onEntityGroupChange: (g: EntityGroupId) => void;
  actionFilter: HistoryAction | "all";
  onActionFilterChange: (a: HistoryAction | "all") => void;
  scope: HistoryEntityFilter | null;
  scopeTitle: string;
  onClearScope: () => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}) {
  const t = useT();
  const studentMode = useSettings((s) => s.studentMode);

  const pills: { id: EntityGroupId; label: string }[] = [
    { id: "all", label: t("All") },
    { id: "task", label: t("Tasks") },
    { id: "note", label: t("Notes") },
    { id: "universe", label: t("Spaces") },
    ...(studentMode ? [{ id: "schedule" as const, label: t("Schedule") }] : []),
  ];

  const resolvedScopeTitle = scope
    ? scopeTitle || fallbackEntityTitle(scope.entityType, undefined, t)
    : "";

  return (
    <div className="space-y-2.5 border-b border-line bg-paper/95 px-4 pb-3 pt-2.5 backdrop-blur">
      {/* Search field */}
      <div className="flex h-9 items-center gap-2 rounded-[6px] bg-sunken px-2.5 focus-within:ring-2 focus-within:ring-focus">
        <Search size={15} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label={t("Search history")}
          placeholder={t("Search title, field, or change…")}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label={t("Clear search")}
            className="grid h-6 w-6 shrink-0 place-items-center rounded text-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <X size={14} strokeWidth={2} />
          </button>
        )}
      </div>

      {/* Scope banner OR entity filter pills + action select */}
      {scope ? (
        <div className="flex items-center gap-2 rounded-[6px] bg-sunken px-2.5 py-1.5 text-xs">
          <EntityTypeIcon entityType={scope.entityType} size={14} />
          <span className="min-w-0 flex-1 truncate text-ink">
            {t("History for “{title}”", { title: resolvedScopeTitle })}
          </span>
          <button
            type="button"
            onClick={onClearScope}
            className="shrink-0 rounded px-1.5 py-0.5 font-medium text-muted transition-colors hover:bg-paper hover:text-ink"
          >
            {t("Show all")}
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {!scope && (
          <div
            role="group"
            aria-label={t("Filter by type")}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-1"
          >
            {pills.map((pill) => {
              const active = entityGroup === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onEntityGroupChange(pill.id)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-ink text-paper"
                      : "bg-sunken text-muted hover:text-ink"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        <div className={`flex items-center gap-1.5 ${scope ? "w-full justify-between" : "shrink-0"}`}>
          <select
            aria-label={t("Filter by action")}
            value={actionFilter}
            onChange={(e) => onActionFilterChange(e.target.value as HistoryAction | "all")}
            className={`h-7 min-w-0 rounded-[6px] border bg-paper px-2 text-xs font-medium outline-none transition-colors focus:border-ink ${
              actionFilter !== "all" ? "border-ink/50 text-ink" : "border-line text-muted hover:text-ink"
            }`}
          >
            <option value="all">{t("All actions")}</option>
            <option value="create">{t("Created")}</option>
            <option value="update">{t("Edited")}</option>
            <option value="delete">{t("Deleted")}</option>
            <option value="revert">{t("Restored")}</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="shrink-0 rounded px-1.5 py-1 text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              {t("Clear")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
