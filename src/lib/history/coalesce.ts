import { computeEntityDiffs } from "./diff.ts";
import { COALESCE_WINDOW_MS, type HistoryEntry, type HistoryEntityType } from "./types.ts";

/*
  Rapid-edit coalescing rules:
  - Only consecutive `update` entries on the same (entityType, entityId) within COALESCE_WINDOW_MS merge.
  - Never coalesce across `create`, `delete`, or `revert` actions.
  - If a coalesced sequence returns to the original `before` snapshot (diffs.length === 0),
    `mergeCoalescedEntry` returns `null` so the caller removes the self-cancelled entry from store & repo.
*/

export { COALESCE_WINDOW_MS };

export function canCoalesceEntry(
  latest: HistoryEntry | undefined,
  incoming: HistoryEntry,
  windowMs: number = COALESCE_WINDOW_MS,
): boolean {
  if (!latest) return false;
  if (latest.action !== "update" || incoming.action !== "update") return false;
  if (latest.entityType !== incoming.entityType || latest.entityId !== incoming.entityId) return false;

  const prevMs = Date.parse(latest.timestamp);
  const nextMs = Date.parse(incoming.timestamp);
  if (Number.isNaN(prevMs) || Number.isNaN(nextMs)) return false;

  const delta = nextMs - prevMs;
  return delta >= 0 && delta <= windowMs;
}

export function mergeCoalescedEntry<T extends HistoryEntityType>(
  latest: HistoryEntry<T>,
  incoming: HistoryEntry<T>,
): HistoryEntry<T> | null {
  const diffs = computeEntityDiffs(latest.entityType, latest.before, incoming.after);
  if (diffs.length === 0) return null;

  const prevCount = latest.metadata?.coalescedCount ?? 1;
  const addCount = incoming.metadata?.coalescedCount ?? 1;

  return {
    ...latest,
    timestamp: incoming.timestamp,
    updatedAt: incoming.updatedAt,
    entityTitle: incoming.entityTitle,
    parentId: incoming.parentId,
    after: incoming.after,
    diffs,
    metadata: {
      ...latest.metadata,
      ...incoming.metadata,
      coalescedCount: prevCount + addCount,
    },
  };
}
