import { HISTORY_RETENTION_DAYS, type HistoryEntry } from "./types.ts";

/*
  30-day auto-prune helpers. Pure date math so boundary cases are deterministic in unit tests.
*/

export { HISTORY_RETENTION_DAYS };

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getPruneCutoffIso(nowMs: number = Date.now(), retentionDays: number = HISTORY_RETENTION_DAYS): string {
  return new Date(nowMs - retentionDays * MS_PER_DAY).toISOString();
}

export function isEntryExpired(
  entry: Pick<HistoryEntry, "timestamp">,
  cutoffMs: number,
): boolean {
  const ts = Date.parse(entry.timestamp);
  if (Number.isNaN(ts)) return false;
  return ts < cutoffMs;
}

export function findPrunableEntryIds(
  entries: Pick<HistoryEntry, "id" | "timestamp">[],
  nowMs: number = Date.now(),
  retentionDays: number = HISTORY_RETENTION_DAYS,
): string[] {
  const cutoffMs = nowMs - retentionDays * MS_PER_DAY;
  return entries.filter((e) => isEntryExpired(e, cutoffMs)).map((e) => e.id);
}

export function partitionPrunableEntries(
  entries: HistoryEntry[],
  nowMs: number = Date.now(),
  retentionDays: number = HISTORY_RETENTION_DAYS,
): { keep: HistoryEntry[]; pruneIds: string[] } {
  const cutoffMs = nowMs - retentionDays * MS_PER_DAY;
  const keep: HistoryEntry[] = [];
  const pruneIds: string[] = [];
  for (const entry of entries) {
    if (isEntryExpired(entry, cutoffMs)) pruneIds.push(entry.id);
    else keep.push(entry);
  }
  return { keep, pruneIds };
}
