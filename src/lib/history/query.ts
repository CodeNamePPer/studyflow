import type { FieldDiff, HistoryEntry, HistoryFilter } from "./types.ts";

/*
  Filtering and search helpers for HistoryEntry timelines.
  Case-insensitive, multi-word, Thai-safe matching across title, entity type, action, parent name, and diff details.
*/

function stringifyDiffValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          return [obj.text, obj.title, obj.url].filter((x) => typeof x === "string").join(" ");
        }
        return stringifyDiffValue(item);
      })
      .join(" ");
  }
  return "";
}

function diffSearchText(diffs: FieldDiff[]): string {
  const parts: string[] = [];
  for (const d of diffs) {
    parts.push(d.field);
    if (d.checklistDiffs?.length) {
      for (const c of d.checklistDiffs) {
        parts.push(c.kind, c.text, c.beforeText ?? "", c.afterText ?? "");
      }
    } else {
      parts.push(stringifyDiffValue(d.before), stringifyDiffValue(d.after));
    }
  }
  return parts.join(" ");
}

export function entryMatchesQuery(entry: HistoryEntry, query: string): boolean {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = [
    entry.entityTitle,
    entry.entityType,
    entry.action,
    entry.metadata?.subtype ?? "",
    entry.metadata?.parentTitle ?? "",
    diffSearchText(entry.diffs),
  ]
    .join("\n")
    .toLowerCase();
  return words.every((w) => haystack.includes(w));
}

export function sortHistoryNewestFirst(entries: HistoryEntry[]): HistoryEntry[] {
  return [...entries].sort((a, b) => {
    const cmp = b.timestamp.localeCompare(a.timestamp);
    return cmp !== 0 ? cmp : b.id.localeCompare(a.id);
  });
}

export function filterHistoryEntries(entries: HistoryEntry[], filter?: HistoryFilter): HistoryEntry[] {
  if (!filter) return sortHistoryNewestFirst(entries);

  const entityTypeSet = filter.entityTypes?.length ? new Set(filter.entityTypes) : null;
  const actionSet = filter.actions?.length ? new Set(filter.actions) : null;
  const fromMs = filter.fromIso ? Date.parse(filter.fromIso) : NaN;
  const toMs = filter.toIso ? Date.parse(filter.toIso) : NaN;
  const query = filter.query?.trim() ?? "";

  const matched = entries.filter((entry) => {
    if (entityTypeSet && !entityTypeSet.has(entry.entityType)) return false;
    if (actionSet && !actionSet.has(entry.action)) return false;
    if (filter.entityId && entry.entityId !== filter.entityId) return false;
    if (filter.parentId !== undefined && entry.parentId !== filter.parentId) return false;

    if (!Number.isNaN(fromMs) || !Number.isNaN(toMs)) {
      const ts = Date.parse(entry.timestamp);
      if (!Number.isNaN(fromMs) && ts < fromMs) return false;
      if (!Number.isNaN(toMs) && ts > toMs) return false;
    }

    if (query && !entryMatchesQuery(entry, query)) return false;
    return true;
  });

  return sortHistoryNewestFirst(matched);
}
