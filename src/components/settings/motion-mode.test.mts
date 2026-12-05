// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveReducedMotionMode } from "./motion-mode.ts";

describe("resolveReducedMotionMode", () => {
  it("forces MotionConfig reducedMotion='always' when user turns animations off", () => {
    assert.equal(resolveReducedMotionMode("off"), "always");
  });

  it("respects OS prefers-reduced-motion ('user') when animations are enabled", () => {
    assert.equal(resolveReducedMotionMode("subtle"), "user");
    assert.equal(resolveReducedMotionMode("full"), "user");
  });
});
