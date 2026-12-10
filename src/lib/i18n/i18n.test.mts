// Run with: npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { DIAGRAM_COLORS, EDGE_COLORS, SHAPE_CATALOG, SHAPE_CATEGORIES } from "../diagram/palette.ts";
import { SHADOW_OPTIONS, SHAPE_SIZE_PRESETS, STROKE_WIDTH_OPTIONS } from "../diagram/shape-style.ts";
import { DIAGRAM_TEMPLATES } from "../diagram/templates.ts";
import { SUBMISSION_STEPS, WEEKDAYS, WEEKDAYS_SHORT } from "../study.ts";
import { HIGHLIGHTERS, THEMES } from "../themes.ts";
import { NOTE_COVERS, NOTE_KINDS, PAPER_COLORS, PAPER_TEMPLATES, PRIORITIES, STATUS_LABEL } from "../types.ts";
import { dateLocaleFor, normalizeLang, translate } from "./index.ts";
import { TH } from "./th.ts";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.mts")) out.push(full);
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translate", () => {
  it("returns English key in en mode and Thai value in th mode", () => {
    assert.equal(translate("en", "Add task"), "Add task");
    assert.equal(translate("th", "Add task"), TH["Add task"]);
    assert.notEqual(TH["Add task"], "Add task");
  });

  it("substitutes placeholders in both languages", () => {
    assert.equal(translate("en", "Moved {n} tasks to {name}", { n: 3, name: "SE101" }), "Moved 3 tasks to SE101");
    assert.ok(translate("th", "Moved {n} tasks to {name}", { n: 3, name: "SE101" }).includes("3"));
    assert.ok(translate("th", "Moved {n} tasks to {name}", { n: 3, name: "SE101" }).includes("SE101"));
  });

  it("normalizes language codes and locales", () => {
    assert.equal(normalizeLang("th"), "th");
    assert.equal(normalizeLang("en"), "en");
    assert.equal(normalizeLang("fr"), null);
    assert.equal(dateLocaleFor("th"), "th-TH");
    assert.equal(dateLocaleFor("en"), "en-GB");
  });
});

describe("Thai dictionary coverage", () => {
  it("has a Thai translation with matching placeholders for every UI key in src/", () => {
    const callRe = /\b(?:t|tr)\(\s*("(?:[^"\\]|\\.)*")/g;
    const ternaryRe = /\b(?:t|tr)\(\s*[^()?]+?\?\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")/g;
    const pluralRe = /\bplural\(\s*t\s*,[^,()]+,\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")/g;

    const keys = new Set<string>([
      ...THEMES.map((x) => x.name),
      ...HIGHLIGHTERS.map((x) => x.name),
      ...PRIORITIES.map((x) => x.label),
      ...NOTE_KINDS.map((x) => x.label),
      ...PAPER_TEMPLATES.map((x) => x.label),
      ...PAPER_COLORS.map((x) => x.label),
      ...NOTE_COVERS.map((x) => x.label),
      ...Object.values(STATUS_LABEL),
      ...WEEKDAYS,
      ...WEEKDAYS_SHORT,
      ...SUBMISSION_STEPS,
      ...DIAGRAM_COLORS.map((x) => x.label),
      ...EDGE_COLORS.map((x) => x.label),
      ...SHAPE_CATEGORIES.map((x) => x.label),
      ...SHAPE_CATALOG.flatMap((x) => [x.label, x.defaultTitle]),
      ...SHAPE_SIZE_PRESETS.map((x) => x.label),
      ...STROKE_WIDTH_OPTIONS.map((x) => x.label),
      ...SHADOW_OPTIONS.map((x) => x.label),
      ...DIAGRAM_TEMPLATES.flatMap((x) => [x.title, x.description]),
    ]);

    for (const file of walk("src")) {
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(callRe)) keys.add(JSON.parse(m[1]));
      for (const m of src.matchAll(ternaryRe)) {
        keys.add(JSON.parse(m[1]));
        keys.add(JSON.parse(m[2]));
      }
      for (const m of src.matchAll(pluralRe)) {
        keys.add(JSON.parse(m[1]));
        keys.add(JSON.parse(m[2]));
      }
    }

    const missing: string[] = [];
    const badVars: string[] = [];

    for (const k of keys) {
      const th = TH[k];
      if (!th || !th.trim()) {
        missing.push(k);
        continue;
      }
      const enVars = placeholders(k);
      const thVars = placeholders(th);
      if (JSON.stringify(enVars) !== JSON.stringify(thVars)) {
        badVars.push(`${k} -> ${th}`);
      }
    }

    assert.deepEqual(missing, [], `Missing Thai translations:\n${missing.join("\n")}`);
    assert.deepEqual(badVars, [], `Mismatched placeholders:\n${badVars.join("\n")}`);
  });
});
