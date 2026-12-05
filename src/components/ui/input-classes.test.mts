// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inputBaseClass, inputClass } from "./input-classes.ts";

describe("input class tokens", () => {
  it("inputBaseClass omits width, vertical padding, and font-size tokens so custom inputs are never overridden by Tailwind v4 cascade", () => {
    const tokens = inputBaseClass.split(/\s+/);
    assert.ok(!tokens.some((t) => /^w-/.test(t)), `inputBaseClass must not set width: ${inputBaseClass}`);
    assert.ok(!tokens.some((t) => /^py-/.test(t)), `inputBaseClass must not set py-*: ${inputBaseClass}`);
    assert.ok(!tokens.some((t) => /^text-(xs|sm|base|lg|\[)/.test(t)), `inputBaseClass must not set font-size: ${inputBaseClass}`);
  });

  it("inputClass composes inputBaseClass with default w-full, py-2, and text-[14px]", () => {
    const tokens = inputClass.split(/\s+/);
    assert.ok(inputClass.startsWith(inputBaseClass));
    assert.ok(tokens.includes("w-full"));
    assert.ok(tokens.includes("py-2"));
    assert.ok(tokens.includes("text-[14px]"));
  });
});
