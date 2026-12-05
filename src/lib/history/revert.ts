import { computeEntityDiffs, getEntityParentId, getEntitySubtype, getEntityTitle, truncateTitle } from "./diff.ts";
import { sortHistoryNewestFirst } from "./query.ts";
import type {
  EntitySnapshot,
  EntitySnapshotMap,
  HistoryEntry,
  HistoryEntityType,
  HistoryRelatedData,
  LiveEntityState,
  Note,
  RestoredParentSummary,
  RevertMutations,
  RevertOptions,
  RevertParentStrategy,
  RevertPlan,
  RevertPreview,
  RevertWarning,
  Semester,
  StudyEvent,
  TaskNode,
  Universe,
} from "./types.ts";

/*
  Pure Revert Preview & Plan Engine.
  - Non-destructive: reverting always generates a brand-new `revert` HistoryEntry and never erases history.
  - Safe deleted-parent handling: supports restoring a missing parent from history (in FK order) or detaching nullable parents.
  - Cascade-aware: preserves structural integrity (e.g. a Universe's main node & children, task edges/noteLinks for surviving endpoints).
*/

function cloneSnapshot<T>(value: T): T {
  if (value === null || value === undefined) return value;
  return structuredClone(value);
}

export function getLiveSnapshot<T extends HistoryEntityType>(
  entityType: T,
  entityId: string,
  liveState: LiveEntityState,
): EntitySnapshotMap[T] | null {
  switch (entityType) {
    case "task":
      return (liveState.nodes[entityId] ?? null) as EntitySnapshotMap[T] | null;
    case "universe":
      return (liveState.universes[entityId] ?? null) as EntitySnapshotMap[T] | null;
    case "note":
      return (liveState.notes[entityId] ?? null) as EntitySnapshotMap[T] | null;
    case "semester":
      return (liveState.semesters[entityId] ?? null) as EntitySnapshotMap[T] | null;
    case "event":
      return (liveState.events[entityId] ?? null) as EntitySnapshotMap[T] | null;
  }
}

interface ParentRequirement {
  parentType: "universe" | "semester";
  parentId: string;
  nullable: boolean;
}

function getParentRequirement(entityType: HistoryEntityType, target: EntitySnapshot | null): ParentRequirement | null {
  if (!target) return null;
  switch (entityType) {
    case "task": {
      const id = (target as TaskNode).universeId;
      return id ? { parentType: "universe", parentId: id, nullable: true } : null;
    }
    case "note": {
      const id = (target as Note).spaceId;
      return id ? { parentType: "universe", parentId: id, nullable: true } : null;
    }
    case "event": {
      const id = (target as StudyEvent).spaceId;
      return id ? { parentType: "universe", parentId: id, nullable: false } : null;
    }
    case "universe": {
      const id = (target as Universe).semesterId;
      return id ? { parentType: "semester", parentId: id, nullable: true } : null;
    }
    case "semester":
      return null;
  }
}

function isParentLive(req: ParentRequirement, liveState: LiveEntityState): boolean {
  return req.parentType === "universe" ? Boolean(liveState.universes[req.parentId]) : Boolean(liveState.semesters[req.parentId]);
}

interface FoundParentSnapshot {
  entry: HistoryEntry;
  snapshot: Universe | Semester;
}

function findLatestParentSnapshot(
  parentType: "universe" | "semester",
  parentId: string,
  allHistory: HistoryEntry[],
): FoundParentSnapshot | null {
  const sorted = sortHistoryNewestFirst(allHistory);
  // Prefer the most recent deletion snapshot (`delete`, or a `revert` that deleted the parent) so the latest pre-deletion state + cascade metadata wins.
  for (const h of sorted) {
    if (
      h.entityType === parentType &&
      h.entityId === parentId &&
      (h.action === "delete" || (h.action === "revert" && h.after === null)) &&
      h.before
    ) {
      return { entry: h, snapshot: cloneSnapshot(h.before) as Universe | Semester };
    }
  }
  // Fallback: most recent entry with any non-null snapshot (`after` first, then `before`).
  for (const h of sorted) {
    if (h.entityType !== parentType || h.entityId !== parentId) continue;
    const snap = h.after ?? h.before;
    if (snap) return { entry: h, snapshot: cloneSnapshot(snap) as Universe | Semester };
  }
  return null;
}

function detachParent<T extends HistoryEntityType>(entityType: T, target: EntitySnapshotMap[T]): EntitySnapshotMap[T] {
  const copy = cloneSnapshot(target);
  if (entityType === "task") {
    (copy as TaskNode).universeId = null;
  } else if (entityType === "note") {
    (copy as Note).spaceId = null;
  } else if (entityType === "universe") {
    (copy as Universe).semesterId = null;
  }
  return copy;
}

function countCascadeChildren(related: HistoryRelatedData | undefined): number {
  if (!related) return 0;
  // Don't double-count the synthetic Main node in the user-facing child count.
  const taskCount = (related.nodes ?? []).filter((n) => n.kind !== "main").length;
  const noteCount = (related.notes ?? []).length;
  const eventCount = (related.events ?? []).length;
  return taskCount + noteCount + eventCount;
}

function emptyMutations(): RevertMutations {
  return {
    putSemesters: [],
    putUniverses: [],
    putNodes: [],
    putEdges: [],
    putEvents: [],
    putNotes: [],
    putNoteLinks: [],
    deleteSemesters: [],
    deleteUniverses: [],
    deleteNodes: [],
    deleteEvents: [],
    deleteNotes: [],
  };
}

interface InternalAnalysis {
  preview: RevertPreview;
  chosenStrategy?: RevertParentStrategy;
  foundParent?: FoundParentSnapshot | null;
  parentReq?: ParentRequirement | null;
  parentTitle?: string;
}

function analyzeRevert(
  entry: HistoryEntry,
  liveState: LiveEntityState,
  allHistory: HistoryEntry[],
  options?: RevertOptions,
): InternalAnalysis {
  const current = getLiveSnapshot(entry.entityType, entry.entityId, liveState);
  let target: EntitySnapshot | null = entry.before ? cloneSnapshot(entry.before) : null;
  const warnings: RevertWarning[] = [];
  let canRevert = true;
  let availableParentStrategies: RevertParentStrategy[] | undefined;
  let recommendedParentStrategy: RevertParentStrategy | undefined;
  let chosenStrategy: RevertParentStrategy | undefined;
  let willRestoreParents: RestoredParentSummary[] | undefined;
  let foundParent: FoundParentSnapshot | null = null;
  let parentTitle: string | undefined;

  // Guard: never allow deleting a Universe's Main node via task-level revert.
  if (entry.entityType === "task" && !target && current && (current as TaskNode).kind === "main") {
    canRevert = false;
  }

  const parentReq = getParentRequirement(entry.entityType, target);
  if (target && parentReq && !isParentLive(parentReq, liveState)) {
    foundParent = findLatestParentSnapshot(parentReq.parentType, parentReq.parentId, allHistory);
    parentTitle = foundParent
      ? getEntityTitle(parentReq.parentType, foundParent.snapshot as never) || entry.metadata?.parentTitle || parentReq.parentId
      : entry.metadata?.parentTitle || parentReq.parentId;

    if (foundParent) {
      availableParentStrategies = parentReq.nullable ? ["restore_parent", "detach_to_inbox"] : ["restore_parent"];
      recommendedParentStrategy = "restore_parent";
      chosenStrategy =
        options?.parentStrategy && availableParentStrategies.includes(options.parentStrategy)
          ? options.parentStrategy
          : recommendedParentStrategy;

      warnings.push({
        code: parentReq.parentType === "semester" ? "missing_parent_semester" : "missing_parent_universe",
        severity: "warning",
        parentType: parentReq.parentType,
        parentId: parentReq.parentId,
        parentTitle,
        canRestoreParent: true,
      });

      if (chosenStrategy === "restore_parent") {
        willRestoreParents = [
          {
            entityType: parentReq.parentType,
            entityId: parentReq.parentId,
            title: parentTitle,
          },
        ];
      } else {
        target = detachParent(entry.entityType, target as never);
      }
    } else if (parentReq.nullable) {
      availableParentStrategies = ["detach_to_inbox"];
      recommendedParentStrategy = "detach_to_inbox";
      chosenStrategy = "detach_to_inbox";

      warnings.push({
        code: parentReq.parentType === "semester" ? "missing_parent_semester" : "missing_parent_universe",
        severity: "warning",
        parentType: parentReq.parentType,
        parentId: parentReq.parentId,
        parentTitle,
        canRestoreParent: false,
      });
      target = detachParent(entry.entityType, target as never);
    } else {
      canRevert = false;
      warnings.push({
        code: "missing_parent_unrecoverable",
        severity: "blocking",
        parentType: parentReq.parentType,
        parentId: parentReq.parentId,
        parentTitle,
        canRestoreParent: false,
      });
    }
  }

  const diffs = computeEntityDiffs(entry.entityType, current as never, target as never);

  let effect: RevertPreview["effect"];
  if (!current && !target) {
    effect = "noop";
  } else if (!current && target) {
    effect = "restore";
  } else if (current && !target) {
    effect = "delete";
  } else if (diffs.length === 0) {
    effect = "noop";
  } else {
    effect = "update";
  }

  if (effect === "noop") {
    canRevert = false;
    warnings.push({ code: "no_changes_needed", severity: "info" });
  } else if (effect === "delete") {
    warnings.push({ code: "will_delete_entity", severity: "warning" });
  } else if (effect === "restore") {
    warnings.push({ code: "will_restore_entity", severity: "info" });
    if (entry.entityType === "universe") {
      const childCount = countCascadeChildren(entry.metadata?.related);
      if (childCount > 0) {
        warnings.push({
          code: "will_restore_cascade_children",
          severity: "info",
          affectedCount: childCount,
        });
      }
    }
    if (entry.entityType === "note" && (target as Note | null)?.format === "notebook") {
      warnings.push({ code: "partial_notebook_assets", severity: "warning" });
    }
  }

  const entityTitle =
    truncateTitle(
      entry.entityTitle ||
        getEntityTitle(entry.entityType, (target ?? current) as never),
    );

  const preview: RevertPreview = {
    entryId: entry.id,
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityTitle,
    effect,
    isNoOp: effect === "noop",
    canRevert,
    currentSnapshot: current ? cloneSnapshot(current) : null,
    targetSnapshot: target ? cloneSnapshot(target) : null,
    diffs,
    warnings,
    ...(availableParentStrategies ? { availableParentStrategies } : {}),
    ...(recommendedParentStrategy ? { recommendedParentStrategy } : {}),
    ...(willRestoreParents ? { willRestoreParents } : {}),
  };

  return { preview, chosenStrategy, foundParent, parentReq, parentTitle };
}

/**
 * Pure preview calculation for reverting a history entry against current live state.
 */
export function buildRevertPreview(
  entry: HistoryEntry,
  liveState: LiveEntityState,
  allHistory: HistoryEntry[],
  options?: RevertOptions,
): RevertPreview {
  return analyzeRevert(entry, liveState, allHistory, options).preview;
}

function defaultId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeMainNode(universe: Universe, id: string, ts: string): TaskNode {
  return {
    id,
    universeId: universe.id,
    kind: "main",
    taskType: "task",
    title: universe.name,
    icon: universe.icon,
    color: "",
    shape: null,
    status: "todo",
    priority: 0,
    estimateMin: null,
    checklist: [],
    date: null,
    startTime: null,
    endTime: null,
    content: null,
    links: [],
    position: { x: 0, y: 0 },
    collapsed: false,
    gcalEventId: null,
    source: null,
    createdAt: ts,
    updatedAt: ts,
  };
}

function collectDeleteRelated(
  entityType: HistoryEntityType,
  entityId: string,
  liveState: LiveEntityState,
): HistoryRelatedData | undefined {
  if (entityType === "universe") {
    const nodes = Object.values(liveState.nodes).filter((n) => n.universeId === entityId);
    const edges = Object.values(liveState.edges).filter((e) => e.universeId === entityId);
    const events = Object.values(liveState.events).filter((e) => e.spaceId === entityId);
    const notes = Object.values(liveState.notes).filter((n) => n.spaceId === entityId);
    const nodeIds = new Set(nodes.map((n) => n.id));
    const noteIds = new Set(notes.map((n) => n.id));
    const noteLinks = Object.values(liveState.noteLinks).filter((l) => nodeIds.has(l.taskId) || noteIds.has(l.noteId));
    return {
      nodes: cloneSnapshot(nodes),
      edges: cloneSnapshot(edges),
      events: cloneSnapshot(events),
      notes: cloneSnapshot(notes),
      noteLinks: cloneSnapshot(noteLinks),
    };
  }
  if (entityType === "task") {
    const edges = Object.values(liveState.edges).filter((e) => e.source === entityId || e.target === entityId);
    const noteLinks = Object.values(liveState.noteLinks).filter((l) => l.taskId === entityId);
    if (!edges.length && !noteLinks.length) return undefined;
    return { edges: cloneSnapshot(edges), noteLinks: cloneSnapshot(noteLinks) };
  }
  if (entityType === "note") {
    const noteLinks = Object.values(liveState.noteLinks).filter((l) => l.noteId === entityId);
    if (!noteLinks.length) return undefined;
    return { noteLinks: cloneSnapshot(noteLinks) };
  }
  if (entityType === "semester") {
    const affectedUniverseIds = Object.values(liveState.universes)
      .filter((u) => u.semesterId === entityId)
      .map((u) => u.id);
    if (!affectedUniverseIds.length) return undefined;
    return { affectedUniverseIds };
  }
  return undefined;
}

/**
 * Pure planner that computes the exact FK-ordered mutations and brand-new `revert` HistoryEntry records
 * needed to safely revert `entry` without erasing any prior history.
 */
export function computeRevertPlan(
  entry: HistoryEntry,
  liveState: LiveEntityState,
  allHistory: HistoryEntry[],
  options?: RevertOptions,
  deps?: { id?: () => string; now?: () => string },
): RevertPlan {
  const analysis = analyzeRevert(entry, liveState, allHistory, options);
  const { preview, chosenStrategy, foundParent, parentReq, parentTitle } = analysis;
  const mutations = emptyMutations();

  if (!preview.canRevert) {
    const blocking = preview.warnings.find((w) => w.severity === "blocking");
    return {
      ok: false,
      reason: blocking?.code ?? (preview.isNoOp ? "no_changes_needed" : "cannot_revert"),
      preview,
      mutations,
      newEntries: [],
    };
  }

  const nextId = deps?.id ?? defaultId;
  const ts = (deps?.now ?? (() => new Date().toISOString()))();
  const newEntries: HistoryEntry[] = [];
  let restoredParentEntryId: string | undefined;

  // Step 1: If restoring a deleted parent first, queue parent mutations in strict FK order.
  if (chosenStrategy === "restore_parent" && parentReq && foundParent) {
    if (parentReq.parentType === "semester") {
      const restoredSem: Semester = { ...(cloneSnapshot(foundParent.snapshot) as Semester), updatedAt: ts };
      mutations.putSemesters.push(restoredSem);
      restoredParentEntryId = nextId();
      newEntries.push({
        id: restoredParentEntryId,
        timestamp: ts,
        updatedAt: ts,
        action: "revert",
        entityType: "semester",
        entityId: restoredSem.id,
        entityTitle: getEntityTitle("semester", restoredSem),
        parentId: null,
        before: null,
        after: restoredSem,
        diffs: computeEntityDiffs("semester", null, restoredSem),
        revertedFromId: foundParent.entry.id,
      });
    } else if (parentReq.parentType === "universe") {
      const rawUni = cloneSnapshot(foundParent.snapshot) as Universe;
      // Guarantee FK validity if the parent universe's semester no longer exists.
      const semExists = !rawUni.semesterId || Boolean(liveState.semesters[rawUni.semesterId]);
      const restoredUni: Universe = {
        ...rawUni,
        semesterId: semExists ? rawUni.semesterId : null,
        updatedAt: ts,
      };
      mutations.putUniverses.push(restoredUni);

      // Ensure the restored universe has its Main node (reuse original if preserved in delete metadata).
      const preservedMain = foundParent.entry.metadata?.related?.nodes?.find((n) => n.kind === "main");
      const mainNode: TaskNode = preservedMain
        ? { ...cloneSnapshot(preservedMain), universeId: restoredUni.id, updatedAt: ts }
        : makeMainNode(restoredUni, nextId(), ts);
      mutations.putNodes.push(mainNode);

      restoredParentEntryId = nextId();
      newEntries.push({
        id: restoredParentEntryId,
        timestamp: ts,
        updatedAt: ts,
        action: "revert",
        entityType: "universe",
        entityId: restoredUni.id,
        entityTitle: getEntityTitle("universe", restoredUni),
        parentId: restoredUni.semesterId,
        before: null,
        after: restoredUni,
        diffs: computeEntityDiffs("universe", null, restoredUni),
        revertedFromId: foundParent.entry.id,
        metadata: {
          subtype: restoredUni.type,
        },
      });
    }
  }

  // Step 2: Apply main target entity mutation.
  let finalAfter: EntitySnapshot | null = null;
  let deleteRelatedForNewEntry: HistoryRelatedData | undefined;

  if (preview.effect === "delete") {
    deleteRelatedForNewEntry = collectDeleteRelated(entry.entityType, entry.entityId, liveState);
    switch (entry.entityType) {
      case "task":
        mutations.deleteNodes.push(entry.entityId);
        break;
      case "universe":
        mutations.deleteUniverses.push(entry.entityId);
        break;
      case "note":
        mutations.deleteNotes.push(entry.entityId);
        break;
      case "semester":
        mutations.deleteSemesters.push(entry.entityId);
        break;
      case "event":
        mutations.deleteEvents.push(entry.entityId);
        break;
    }
  } else if (preview.targetSnapshot) {
    const stamped = { ...cloneSnapshot(preview.targetSnapshot), updatedAt: ts } as EntitySnapshot;
    finalAfter = stamped;

    switch (entry.entityType) {
      case "task": {
        const task = stamped as TaskNode;
        mutations.putNodes.push(task);
        if (preview.effect === "restore" && entry.metadata?.related) {
          const survivingNodeIds = new Set([...Object.keys(liveState.nodes), ...mutations.putNodes.map((n) => n.id)]);
          const survivingNoteIds = new Set([...Object.keys(liveState.notes), ...mutations.putNotes.map((n) => n.id)]);
          if (task.universeId) {
            for (const edge of entry.metadata.related.edges ?? []) {
              if (
                edge.universeId === task.universeId &&
                survivingNodeIds.has(edge.source) &&
                survivingNodeIds.has(edge.target)
              ) {
                mutations.putEdges.push(cloneSnapshot(edge));
              }
            }
          }
          for (const link of entry.metadata.related.noteLinks ?? []) {
            if (link.taskId === task.id && survivingNoteIds.has(link.noteId)) {
              mutations.putNoteLinks.push(cloneSnapshot(link));
            }
          }
        }
        break;
      }
      case "universe": {
        const uni = stamped as Universe;
        mutations.putUniverses.push(uni);
        if (preview.effect === "restore") {
          const related = entry.metadata?.related;
          const relatedNodes: TaskNode[] = (related?.nodes ?? []).map((n) => ({
            ...cloneSnapshot(n),
            universeId: uni.id,
            updatedAt: ts,
          }));
          const hasMain =
            relatedNodes.some((n) => n.kind === "main") ||
            Object.values(liveState.nodes).some((n) => n.universeId === uni.id && n.kind === "main");
          if (!hasMain) {
            relatedNodes.unshift(makeMainNode(uni, nextId(), ts));
          }
          mutations.putNodes.push(...relatedNodes);

          const survivingNodeIds = new Set([...Object.keys(liveState.nodes), ...mutations.putNodes.map((n) => n.id)]);
          for (const edge of related?.edges ?? []) {
            if (survivingNodeIds.has(edge.source) && survivingNodeIds.has(edge.target)) {
              mutations.putEdges.push(cloneSnapshot(edge));
            }
          }
          for (const ev of related?.events ?? []) {
            mutations.putEvents.push({ ...cloneSnapshot(ev), spaceId: uni.id, updatedAt: ts });
          }
          for (const note of related?.notes ?? []) {
            mutations.putNotes.push({ ...cloneSnapshot(note), spaceId: uni.id, updatedAt: ts });
          }
          const survivingNoteIds = new Set([...Object.keys(liveState.notes), ...mutations.putNotes.map((n) => n.id)]);
          for (const link of related?.noteLinks ?? []) {
            if (survivingNoteIds.has(link.noteId) && survivingNodeIds.has(link.taskId)) {
              mutations.putNoteLinks.push(cloneSnapshot(link));
            }
          }
        }
        break;
      }
      case "note": {
        const note = stamped as Note;
        mutations.putNotes.push(note);
        if (preview.effect === "restore" && entry.metadata?.related) {
          const survivingNodeIds = new Set([...Object.keys(liveState.nodes), ...mutations.putNodes.map((n) => n.id)]);
          for (const link of entry.metadata.related.noteLinks ?? []) {
            if (link.noteId === note.id && survivingNodeIds.has(link.taskId)) {
              mutations.putNoteLinks.push(cloneSnapshot(link));
            }
          }
        }
        break;
      }
      case "semester": {
        const sem = stamped as Semester;
        mutations.putSemesters.push(sem);
        if (preview.effect === "restore" && entry.metadata?.related?.affectedUniverseIds?.length) {
          for (const uid of entry.metadata.related.affectedUniverseIds) {
            const u = liveState.universes[uid];
            if (u && u.semesterId === null) {
              mutations.putUniverses.push({ ...cloneSnapshot(u), semesterId: sem.id, updatedAt: ts });
            }
          }
        }
        break;
      }
      case "event": {
        const ev = stamped as StudyEvent;
        mutations.putEvents.push(ev);
        break;
      }
    }
  }

  // Step 3: Append the brand-new `revert` history entry (append-only, never erasing history).
  const revertEntryId = nextId();
  const mainParentId = getEntityParentId(entry.entityType, (finalAfter ?? preview.currentSnapshot) as never);
  const resolvedParentTitle =
    parentTitle ??
    (mainParentId
      ? entry.entityType === "universe"
        ? liveState.semesters[mainParentId]?.name
        : liveState.universes[mainParentId]?.name
      : undefined) ??
    entry.metadata?.parentTitle;

  const revertEntry: HistoryEntry = {
    id: revertEntryId,
    timestamp: ts,
    updatedAt: ts,
    action: "revert",
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityTitle: preview.entityTitle,
    parentId: mainParentId,
    before: preview.currentSnapshot,
    after: finalAfter,
    diffs: preview.diffs,
    revertedFromId: entry.id,
    metadata: {
      ...(getEntitySubtype(entry.entityType, (finalAfter ?? preview.currentSnapshot) as never)
        ? { subtype: getEntitySubtype(entry.entityType, (finalAfter ?? preview.currentSnapshot) as never) }
        : {}),
      ...(resolvedParentTitle ? { parentTitle: resolvedParentTitle } : {}),
      ...(deleteRelatedForNewEntry ? { related: deleteRelatedForNewEntry } : {}),
      ...(chosenStrategy === "restore_parent" && parentReq ? { restoredParentId: parentReq.parentId } : {}),
      ...(chosenStrategy === "detach_to_inbox" ? { detachedFromMissingParent: true } : {}),
    },
  };
  newEntries.push(revertEntry);

  return {
    ok: true,
    preview,
    mutations,
    newEntries,
    revertEntryId,
    ...(restoredParentEntryId ? { restoredParentEntryId } : {}),
  };
}
