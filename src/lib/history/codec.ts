import { truncateTitle } from "./diff.ts";
import {
  HISTORY_ACTIONS,
  HISTORY_ENTITY_TYPES,
  type FieldDiff,
  type HistoryAction,
  type HistoryEntry,
  type HistoryEntityType,
  type HistoryMetadata,
} from "./types.ts";

/*
  Normalizer & Supabase row mappers for HistoryEntry.
  Pure relative imports so `node --test` can test codec round-trips directly.
*/

const ACTION_SET = new Set<string>(HISTORY_ACTIONS);
const ENTITY_SET = new Set<string>(HISTORY_ENTITY_TYPES);

function iso(value: unknown): string {
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
}

function normalizeDiffs(raw: unknown): FieldDiff[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d): d is Record<string, unknown> => !!d && typeof d === "object" && typeof (d as { field?: unknown }).field === "string")
    .map((d) => {
      const kind = d.kind === "added" || d.kind === "removed" ? d.kind : "changed";
      const diff: FieldDiff = {
        field: String(d.field),
        kind,
        before: d.before ?? null,
        after: d.after ?? null,
      };
      if (Array.isArray(d.checklistDiffs)) {
        diff.checklistDiffs = d.checklistDiffs as FieldDiff["checklistDiffs"];
      }
      return diff;
    });
}

export function normalizeHistoryEntry(raw: Record<string, unknown>): HistoryEntry {
  const action: HistoryAction = ACTION_SET.has(String(raw.action)) ? (raw.action as HistoryAction) : "update";
  const entityType: HistoryEntityType = ENTITY_SET.has(String(raw.entityType))
    ? (raw.entityType as HistoryEntityType)
    : "task";
  const timestamp = iso(raw.timestamp);
  const updatedAt = raw.updatedAt ? iso(raw.updatedAt) : timestamp;
  const entry: HistoryEntry = {
    id: String(raw.id),
    timestamp,
    updatedAt,
    action,
    entityType,
    entityId: String(raw.entityId ?? ""),
    entityTitle: truncateTitle(typeof raw.entityTitle === "string" ? raw.entityTitle : ""),
    parentId: typeof raw.parentId === "string" && raw.parentId ? raw.parentId : null,
    before: (raw.before && typeof raw.before === "object" ? raw.before : null) as HistoryEntry["before"],
    after: (raw.after && typeof raw.after === "object" ? raw.after : null) as HistoryEntry["after"],
    diffs: normalizeDiffs(raw.diffs),
  };
  if (typeof raw.revertedFromId === "string" && raw.revertedFromId) {
    entry.revertedFromId = raw.revertedFromId;
  } else if (raw.revertedFromId === null) {
    entry.revertedFromId = null;
  }
  if (raw.metadata && typeof raw.metadata === "object" && !Array.isArray(raw.metadata)) {
    entry.metadata = raw.metadata as HistoryMetadata;
  }
  return entry;
}

export function toHistoryRow(entry: HistoryEntry): Record<string, unknown> {
  return {
    id: entry.id,
    timestamp: entry.timestamp,
    updated_at: entry.updatedAt || entry.timestamp,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    entity_title: truncateTitle(entry.entityTitle ?? ""),
    parent_id: entry.parentId ?? null,
    before_snapshot: entry.before ?? null,
    after_snapshot: entry.after ?? null,
    diffs: entry.diffs ?? [],
    reverted_from_id: entry.revertedFromId ?? null,
    metadata: entry.metadata ?? null,
  };
}

export function fromHistoryRow(row: Record<string, unknown>): HistoryEntry {
  return normalizeHistoryEntry({
    id: row.id,
    timestamp: row.timestamp,
    updatedAt: row.updated_at ?? row.timestamp,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    entityTitle: row.entity_title,
    parentId: row.parent_id ?? null,
    before: row.before_snapshot ?? null,
    after: row.after_snapshot ?? null,
    diffs: row.diffs,
    revertedFromId: row.reverted_from_id ?? null,
    metadata: row.metadata ?? undefined,
  });
}
