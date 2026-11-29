/*
  Page order keys. Pages sort by a number; inserting between two pages takes the midpoint,
  so a move or insert rewrites one page, not every page after it. After many inserts in the
  same gap the numbers get too close; then `rebalance` spreads them out again.
*/

export const ORDER_STEP = 1024;
const MIN_GAP = 1e-6;

/** A key between `before` and `after` (either may be missing: start or end of the list). */
export function orderBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return ORDER_STEP;
  if (before === undefined) return (after as number) - ORDER_STEP;
  if (after === undefined) return before + ORDER_STEP;
  return (before + after) / 2;
}

export function needsRebalance(sorted: { order: number }[]) {
  for (let i = 1; i < sorted.length; i++) if (sorted[i].order - sorted[i - 1].order < MIN_GAP) return true;
  return false;
}

/** New evenly spaced keys for pages already in display order. Only changed ones are returned. */
export function rebalance<T extends { id: string; order: number }>(sorted: T[]): T[] {
  const changed: T[] = [];
  sorted.forEach((p, i) => {
    const order = (i + 1) * ORDER_STEP;
    if (p.order !== order) changed.push({ ...p, order });
  });
  return changed;
}

export const byOrder = (a: { order: number; id: string }, b: { order: number; id: string }) => a.order - b.order || a.id.localeCompare(b.id);

/** Where a page lands when moved to `toIndex` of the list without it. */
export function orderForMove<T extends { id: string; order: number }>(sorted: T[], id: string, toIndex: number): number {
  const rest = sorted.filter((p) => p.id !== id);
  const i = Math.max(0, Math.min(rest.length, toIndex));
  return orderBetween(rest[i - 1]?.order, rest[i]?.order);
}
