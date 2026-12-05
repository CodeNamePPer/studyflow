export {
  COALESCE_WINDOW_MS,
  HISTORY_ACTIONS,
  HISTORY_ENTITY_TYPES,
  HISTORY_RETENTION_DAYS,
  HISTORY_TITLE_MAX,
  type ChecklistItemDiff,
  type DiffChangeKind,
  type EntitySnapshot,
  type EntitySnapshotMap,
  type FieldDiff,
  type HistoryAction,
  type HistoryEntry,
  type HistoryEntityType,
  type HistoryFilter,
  type HistoryMetadata,
  type HistoryRelatedData,
  type HistoryRepoPort,
  type LiveEntityState,
  type RestoredParentSummary,
  type RevertMutations,
  type RevertOptions,
  type RevertParentStrategy,
  type RevertPlan,
  type RevertPreview,
  type RevertResult,
  type RevertWarning,
  type RevertWarningCode,
} from "./types.ts";

export {
  computeEntityDiffs,
  diffChecklists,
  getEntityParentId,
  getEntitySubtype,
  getEntityTitle,
  truncateTitle,
} from "./diff.ts";

export { canCoalesceEntry, mergeCoalescedEntry } from "./coalesce.ts";
export { entryMatchesQuery, filterHistoryEntries, sortHistoryNewestFirst } from "./query.ts";
export { findPrunableEntryIds, getPruneCutoffIso, isEntryExpired, partitionPrunableEntries } from "./prune.ts";
export { buildRevertPreview, computeRevertPlan, getLiveSnapshot } from "./revert.ts";
export { fromHistoryRow, normalizeHistoryEntry, toHistoryRow } from "./codec.ts";
export {
  createHistoryController,
  type HistoryController,
  type HistoryControllerDeps,
  type RecordHistoryInput,
} from "./controller.ts";
