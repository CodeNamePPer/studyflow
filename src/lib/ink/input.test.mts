// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  collectPointerSamples,
  filterPredictedSamples,
  isPalmContact,
  secondTouchAction,
  shouldRecoverStaleActive,
} from "./input.ts";

describe("ink input guards", () => {
  it("detects large palm contacts while allowing normal fingertips", () => {
    assert.equal(isPalmContact(20, 20), false);
    assert.equal(isPalmContact(55, 55), false);
    assert.equal(isPalmContact(56, 20), true);
    assert.equal(isPalmContact(20, 72), true);
  });

  it("ignores palm touches, aborts tiny early dots for pinch, and commits drawn strokes", () => {
    // Large palm brushing the screen during finger drawing must never cut the stroke
    assert.equal(secondTouchAction({ elapsedMs: 50, movedPx: 2, secondIsPalm: true }), "ignore");
    assert.equal(secondTouchAction({ elapsedMs: 600, movedPx: 80, secondIsPalm: true }), "ignore");

    // Quick two-finger pinch/tap before a real stroke formed aborts the accidental dot
    assert.equal(secondTouchAction({ elapsedMs: 60, movedPx: 4, secondIsPalm: false }), "abort");

    // Once the user has already dragged a real stroke, a second finger commits instead of deleting it
    assert.equal(secondTouchAction({ elapsedMs: 80, movedPx: 24, secondIsPalm: false }), "commit");
    assert.equal(secondTouchAction({ elapsedMs: 300, movedPx: 5, secondIsPalm: false }), "commit");
  });

  it("collects coalesced samples once and drops invalid or bogus (0,0) outliers", () => {
    const primary = { clientX: 240, clientY: 180, pressure: 0.6 };
    const samples = collectPointerSamples(primary, [
      { clientX: 220, clientY: 170, pressure: 0.5 },
      { clientX: 0, clientY: 0, pressure: 0 }, // bogus outlier when primary is far from origin
      { clientX: Number.NaN, clientY: 175, pressure: 0.5 },
      { clientX: 240, clientY: 180, pressure: 0.6 },
    ]);
    assert.deepEqual(samples, [
      { clientX: 220, clientY: 170, pressure: 0.5 },
      { clientX: 240, clientY: 180, pressure: 0.6 },
    ]);
  });

  it("falls back to the primary event when coalesced list is empty or unusable", () => {
    const primary = { clientX: 100, clientY: 120, pressure: 0.5 };
    assert.deepEqual(collectPointerSamples(primary, []), [primary]);
    assert.deepEqual(collectPointerSamples(primary, undefined), [primary]);
    assert.deepEqual(collectPointerSamples(primary, [{ clientX: 0, clientY: 0, pressure: 0 }]), [primary]);
  });

  it("keeps legitimate points near the top-left corner", () => {
    const primary = { clientX: 4, clientY: 6, pressure: 0.5 };
    const samples = collectPointerSamples(primary, [
      { clientX: 0, clientY: 0, pressure: 0.5 },
      { clientX: 4, clientY: 6, pressure: 0.5 },
    ]);
    assert.equal(samples.length, 2);
  });

  it("filters wild or invalid predicted points so live preview never spikes", () => {
    const primary = { clientX: 300, clientY: 300, pressure: 0.5 };
    const filtered = filterPredictedSamples(primary, [
      { clientX: 308, clientY: 305, pressure: 0.5 },
      { clientX: 0, clientY: 0, pressure: 0 },
      { clientX: 315, clientY: 310, pressure: 0.5 },
      { clientX: 325, clientY: 315, pressure: 0.5 },
    ]);
    assert.deepEqual(filtered, [
      { clientX: 308, clientY: 305, pressure: 0.5 },
      { clientX: 315, clientY: 310, pressure: 0.5 },
    ]);
  });

  it("recovers stale active strokes when a new pointerdown arrives for mouse or pen", () => {
    assert.equal(shouldRecoverStaleActive("mouse", "mouse"), true);
    assert.equal(shouldRecoverStaleActive("pen", "pen"), true);
    assert.equal(shouldRecoverStaleActive("touch", "pen"), true);
    assert.equal(shouldRecoverStaleActive("mouse", "pen"), true);
    assert.equal(shouldRecoverStaleActive("pen", "mouse"), false);
  });
});
