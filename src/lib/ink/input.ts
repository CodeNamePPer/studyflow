/*
  Pure pointer / touch guard helpers for InkEngine.
  No DOM or "@/" imports so `node --test` can load this directly.
*/

export interface PointerSample {
  clientX: number;
  clientY: number;
  pressure: number;
}

/** Contact size (CSS px) above which a touch is treated as a resting palm rather than a fingertip. */
export const PALM_CONTACT_PX = 55;

export const isPalmContact = (width: number, height: number): boolean => width > PALM_CONTACT_PX || height > PALM_CONTACT_PX;

export type SecondTouchAction = "ignore" | "abort" | "commit";

/**
 * Decides what to do when a second touch lands while a finger-drawing stroke is active:
 * - ignore large palm contacts so the stroke keeps drawing uninterrupted
 * - abort a tiny initial dot (< 16 px & < 180 ms) so two-finger pinch/tap works cleanly
 * - commit once the user has already dragged a real stroke so it is never deleted mid-write
 */
export function secondTouchAction(opts: { elapsedMs: number; movedPx: number; secondIsPalm: boolean }): SecondTouchAction {
  if (opts.secondIsPalm) return "ignore";
  if (opts.movedPx < 16 && opts.elapsedMs < 180) return "abort";
  return "commit";
}

function isUsableSample(sample: PointerSample, primary: PointerSample): boolean {
  if (!Number.isFinite(sample.clientX) || !Number.isFinite(sample.clientY)) return false;
  // Guard against synthetic (0, 0) coalesced/predicted outliers reported by some WebKit/WebView builds
  if (sample.clientX === 0 && sample.clientY === 0 && Math.hypot(primary.clientX, primary.clientY) > 20) {
    return false;
  }
  return true;
}

/**
 * Returns the usable pointer samples for a pointermove event.
 * Always falls back to `[primary]` if coalesced samples are missing or unusable.
 */
export function collectPointerSamples<T extends PointerSample>(primary: T, coalesced?: readonly T[] | null): T[] {
  if (!coalesced || coalesced.length === 0) return [primary];
  const valid = coalesced.filter((ev) => isUsableSample(ev, primary));
  return valid.length ? valid : [primary];
}

/**
 * Filters up to `maxCount` predicted pointer events, dropping invalid or wildly jumping outliers.
 */
export function filterPredictedSamples<T extends PointerSample>(
  primary: T,
  predicted?: readonly T[] | null,
  maxCount = 2,
  maxJumpPx = 120,
): T[] {
  if (!predicted || predicted.length === 0) return [];
  const out: T[] = [];
  for (const ev of predicted) {
    if (out.length >= maxCount) break;
    if (!isUsableSample(ev, primary)) continue;
    if (Math.hypot(ev.clientX - primary.clientX, ev.clientY - primary.clientY) > maxJumpPx) continue;
    out.push(ev);
  }
  return out;
}

/**
 * Whether a fresh `pointerdown` of `incoming` should finish/replace a lingering `active` pointer
 * (e.g., missed `pointerup` outside the viewport, or pen taking over from a palm/touch stroke).
 */
export function shouldRecoverStaleActive(activeType: string, incomingType: string): boolean {
  if (incomingType === "pen") return true;
  if (incomingType === "mouse" && activeType === "mouse") return true;
  return false;
}
