import { canCoalesceEntry, COALESCE_WINDOW_MS, mergeCoalescedEntry } from "./coalesce.ts";
import { computeEntityDiffs, getEntityParentId, getEntitySubtype, getEntityTitle } from "./diff.ts";
import { getPruneCutoffIso, HISTORY_RETENTION_DAYS, partitionPrunableEntries } from "./prune.ts";
import { filterHistoryEntries, sortHistoryNewestFirst } from "./query.ts";
import { buildRevertPreview, computeRevertPlan } from "./revert.ts";
import type {
  EntitySnapshotMap,
  HistoryAction,
  HistoryEntry,
  HistoryEntityType,
  HistoryFilter,
  HistoryMetadata,
  HistoryRepoPort,
  LiveEntityState,
  Note,
  RevertOptions,
  RevertPlan,
  RevertPreview,
  RevertResult,
} from "./types.ts";

/*
  DI-friendly History Controller / Executor.
  Zero "@/" runtime imports so `node --test` can run end-to-end controller + mock-repo integration tests directly.
*/

const PRUNE_THROTTLE_MS = 60 * 60 * 1000;

export interface RecordHistoryInput<T extends HistoryEntityType = HistoryEntityType> {
  action: HistoryAction;
  entityType: T;
  entityId: string;
  before: EntitySnapshotMap[T] | null;
  after: EntitySnapshotMap[T] | null;
  revertedFromId?: string | null;
  metadata?: HistoryMetadata;
}

export interface HistoryControllerDeps {
  repo: () => HistoryRepoPort;
  getState: () => LiveEntityState & { history: HistoryEntry[] };
  setHistory: (history: HistoryEntry[]) => void;
  applyRevertMutations: (plan: RevertPlan) => void;
  now?: () => string;
  id?: () => string;
  onError?: (err: unknown) => void;
  coalesceWindowMs?: number;
  retentionDays?: number;
}

export interface HistoryController {
  record: <T extends HistoryEntityType>(input: RecordHistoryInput<T>) => Promise<HistoryEntry<T> | null>;
  loadAndPrune: () => Promise<HistoryEntry[]>;
  prune: (nowMs?: number) => Promise<number>;
  query: (filter?: HistoryFilter) => HistoryEntry[];
  previewRevert: (entryId: string, options?: RevertOptions) => RevertPreview | null;
  revert: (entryId: string, options?: RevertOptions) => Promise<RevertResult>;
}

function defaultId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `hist_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function resolveParentTitle(
  entityType: HistoryEntityType,
  parentId: string | null,
  state: LiveEntityState,
): string | undefined {
  if (!parentId) return undefined;
  if (entityType === "universe") return state.semesters[parentId]?.name;
  if (entityType === "task" || entityType === "note" || entityType === "event") {
    return state.universes[parentId]?.name;
  }
  return undefined;
}

export function createHistoryController(deps: HistoryControllerDeps): HistoryController {
  const now = deps.now ?? (() => new Date().toISOString());
  const nextId = deps.id ?? defaultId;
  const onError = deps.onError ?? ((err) => console.error(err));
  const coalesceWindowMs = deps.coalesceWindowMs ?? COALESCE_WINDOW_MS;
  const retentionDays = deps.retentionDays ?? HISTORY_RETENTION_DAYS;
  let lastPruneMs = 0;

  const prune = async (nowMs?: number): Promise<number> => {
    const refMs = nowMs ?? Date.parse(now());
    lastPruneMs = refMs;
    const cutoff = getPruneCutoffIso(refMs, retentionDays);
    const { keep, pruneIds: localPruneIds } = partitionPrunableEntries(deps.getState().history, refMs, retentionDays);
    if (localPruneIds.length) {
      deps.setHistory(sortHistoryNewestFirst(keep));
    }
    try {
      const deletedIds = await deps.repo().pruneHistoryBefore(cutoff);
      return Math.max(localPruneIds.length, deletedIds.length);
    } catch (err) {
      onError(err);
      return localPruneIds.length;
    }
  };

  const maybeLazyPrune = () => {
    const refMs = Date.parse(now());
    if (refMs - lastPruneMs >= PRUNE_THROTTLE_MS) {
      void prune(refMs);
    }
  };

  const record = async <T extends HistoryEntityType>(input: RecordHistoryInput<T>): Promise<HistoryEntry<T> | null> => {
    const diffs = computeEntityDiffs(input.entityType, input.before, input.after);
    // Skip no-op updates
    if (input.action === "update" && diffs.length === 0) return null;

    const ts = now();
    const state = deps.getState();
    const refSnap = (input.after ?? input.before) as EntitySnapshotMap[T] | null;
    const parentId = getEntityParentId(input.entityType, refSnap);
    const parentTitle = input.metadata?.parentTitle ?? resolveParentTitle(input.entityType, parentId, state);
    const subtype = input.metadata?.subtype ?? getEntitySubtype(input.entityType, refSnap);

    const incoming: HistoryEntry<T> = {
      id: nextId(),
      timestamp: ts,
      updatedAt: ts,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      entityTitle: getEntityTitle(input.entityType, refSnap),
      parentId,
      before: input.before ? structuredClone(input.before) : null,
      after: input.after ? structuredClone(input.after) : null,
      diffs,
      ...(input.revertedFromId !== undefined ? { revertedFromId: input.revertedFromId } : {}),
      metadata: {
        ...input.metadata,
        ...(subtype ? { subtype } : {}),
        ...(parentTitle ? { parentTitle } : {}),
      },
    };

    const currentHistory = state.history;
    // Find the latest entry for this exact (entityType, entityId).
    const latestIdx = currentHistory.findIndex(
      (h) => h.entityType === input.entityType && h.entityId === input.entityId,
    );
    const latest = latestIdx >= 0 ? (currentHistory[latestIdx] as HistoryEntry<T>) : undefined;

    if (canCoalesceEntry(latest, incoming, coalesceWindowMs) && latest) {
      const merged = mergeCoalescedEntry(latest, incoming);
      if (merged === null) {
        // Rapid edit sequence self-cancelled (A -> B -> A): remove from memory AND repository/outbox.
        const nextList = currentHistory.filter((h) => h.id !== latest.id);
        deps.setHistory(nextList);
        try {
          await deps.repo().deleteHistoryEntries([latest.id]);
        } catch (err) {
          onError(err);
        }
        return null;
      }

      const nextList = sortHistoryNewestFirst([
        merged,
        ...currentHistory.filter((h) => h.id !== latest.id),
      ]);
      deps.setHistory(nextList);
      try {
        await deps.repo().putHistoryEntry(merged);
      } catch (err) {
        onError(err);
      }
      maybeLazyPrune();
      return merged;
    }

    const nextList = sortHistoryNewestFirst([incoming, ...currentHistory]);
    deps.setHistory(nextList);
    try {
      await deps.repo().putHistoryEntry(incoming);
    } catch (err) {
      onError(err);
    }
    maybeLazyPrune();
    return incoming;
  };

  const loadAndPrune = async (): Promise<HistoryEntry[]> => {
    const refMs = Date.parse(now());
    lastPruneMs = refMs;
    const cutoff = getPruneCutoffIso(refMs, retentionDays);
    try {
      await deps.repo().pruneHistoryBefore(cutoff);
    } catch (err) {
      onError(err);
    }
    const raw = await deps.repo().listHistory();
    const { keep } = partitionPrunableEntries(raw, refMs, retentionDays);
    const sorted = sortHistoryNewestFirst(keep);
    deps.setHistory(sorted);
    return sorted;
  };

  const query = (filter?: HistoryFilter): HistoryEntry[] => {
    return filterHistoryEntries(deps.getState().history, filter);
  };

  const previewRevert = (entryId: string, options?: RevertOptions): RevertPreview | null => {
    const state = deps.getState();
    const entry = state.history.find((h) => h.id === entryId);
    if (!entry) return null;
    return buildRevertPreview(entry, state, state.history, options);
  };

  const revert = async (entryId: string, options?: RevertOptions): Promise<RevertResult> => {
    const state = deps.getState();
    const entry = state.history.find((h) => h.id === entryId);
    if (!entry) return { ok: false, reason: "entry_not_found" };

    // Hydrate full note content from repo so the new `revert` entry's `before` snapshot preserves BlockNote content.
    let hydratedState: LiveEntityState = state;
    if (entry.entityType === "note" && state.notes[entry.entityId]) {
      const fullNote: Note | undefined = await deps.repo().getNote(entry.entityId);
      if (fullNote) {
        hydratedState = {
          ...state,
          notes: { ...state.notes, [fullNote.id]: fullNote },
        };
      }
    } else if (entry.entityType === "universe" && !entry.before && state.universes[entry.entityId]) {
      const spaceNotes = Object.values(state.notes).filter((n) => n.spaceId === entry.entityId);
      if (spaceNotes.length) {
        const fullNotes = await Promise.all(spaceNotes.map((n) => deps.repo().getNote(n.id)));
        const notesCopy = { ...state.notes };
        for (const fn of fullNotes) if (fn) notesCopy[fn.id] = fn;
        hydratedState = { ...state, notes: notesCopy };
      }
    }

    const plan = computeRevertPlan(entry, hydratedState, state.history, options, { id: nextId, now });
    if (!plan.ok) {
      return { ok: false, reason: plan.reason };
    }

    // Persist in strict FK order BEFORE mutating in-memory state, so a failed persist leaves UI consistent for retry.
    const r = deps.repo();
    const { mutations } = plan;
    try {
      // Upserts in strict FK dependency order: semesters -> universes -> nodes -> edges / events / notes -> noteLinks
      for (const sem of mutations.putSemesters) await r.putSemester(sem);
      for (const uni of mutations.putUniverses) await r.putUniverse(uni);
      if (mutations.putNodes.length) await r.putNodes(mutations.putNodes);
      if (mutations.putEdges.length) await r.putEdges(mutations.putEdges);
      if (mutations.putEvents.length) await r.putEvents(mutations.putEvents);
      if (mutations.putNotes.length) await r.putNotes(mutations.putNotes);
      if (mutations.putNoteLinks.length) await r.putNoteLinks(mutations.putNoteLinks);

      // Deletes
      if (mutations.deleteNotes.length) await r.deleteNotes(mutations.deleteNotes);
      if (mutations.deleteEvents.length) await r.deleteEvents(mutations.deleteEvents);
      if (mutations.deleteNodes.length) await r.deleteNodes(mutations.deleteNodes);
      for (const uid of mutations.deleteUniverses) await r.deleteUniverse(uid);
      for (const sid of mutations.deleteSemesters) await r.deleteSemester(sid);

      // Persist brand-new `revert` history entries
      for (const h of plan.newEntries) await r.putHistoryEntry(h);
    } catch (err) {
      onError(err);
      return { ok: false, reason: "persist_failed" };
    }

    deps.applyRevertMutations(plan);
    const nextHistory = sortHistoryNewestFirst([...plan.newEntries, ...deps.getState().history]);
    deps.setHistory(nextHistory);

    return {
      ok: true,
      revertEntryId: plan.revertEntryId,
      ...(plan.restoredParentEntryId ? { restoredParentEntryId: plan.restoredParentEntryId } : {}),
    };
  };

  return { record, loadAndPrune, prune, query, previewRevert, revert };
}
