import { blocksToPlainText } from "./notes.ts";
import type { Note, TaskNode, Universe } from "./types";

/*
  Search across tasks, notes and spaces, in the browser.

  Everything the app shows is already in memory (and in IndexedDB), so searching here works
  signed out and offline, and answers on every keystroke. Thai has no spaces between words, so
  matching is by substring (what a trigram index would also find), not by whole words.

  Pure, no "@/" imports, so `node --test` can load this file directly.
*/

export type SearchKind = "task" | "note" | "space";

export interface SearchDoc {
  kind: SearchKind;
  id: string;
  title: string;
  /** longer text: a task's page and checklist, a note's text, a space's description */
  body: string;
  /** short extra text that names the item: a subject's code, teacher and room */
  keywords: string;
  /** the space a task or note is in (null = Inbox / not filed); a space's own id for a space */
  spaceId: string | null;
  updatedAt: string;
  /** a finished task (ranked lower) */
  done: boolean;
}

export interface SearchHit {
  doc: SearchDoc;
  score: number;
  /** where the best match was: shows a snippet of the body when the title didn't match */
  matchedIn: "title" | "keywords" | "body" | "space";
}

export interface SearchOptions {
  kinds?: SearchKind[];
  /** only items in this space (and the space itself) */
  spaceId?: string | null;
  /** include finished tasks (default true; they rank lower) */
  includeDone?: boolean;
  /** ms since epoch, for the recency boost (default Date.now()) */
  now?: number;
  limit?: number;
}

export interface SearchResult {
  hits: SearchHit[];
  /** matches before `limit` */
  total: number;
}

const ZERO_WIDTH = /[­​-‍⁠﻿]/g;
const LATIN_MARKS = /[̀-ͯ]/g;
/** a Thai tone mark typed before the vowel it sits with (looks the same on screen) */
const THAI_TONE_FIRST = /([่-์])([ัิ-ื็])/g;

/**
 * Text as search compares it: lowercase, accents off ("café" = "cafe"), invisible characters
 * gone, "ำ" and "ํา" the same, and a Thai tone mark typed before its vowel put after it.
 */
export function fold(text: string): string {
  return text
    .normalize("NFKD")
    .replace(LATIN_MARKS, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(ZERO_WIDTH, "")
    .replace(THAI_TONE_FIRST, "$2$1");
}

/** The words of a query, folded; empty words dropped. */
export function queryTerms(query: string): string[] {
  return fold(query)
    .split(/\s+/)
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Index: folded text, cached per source object. The store replaces an object when it changes,
// so a WeakMap keeps the cache right without any invalidation.

interface Entry {
  doc: SearchDoc;
  fTitle: string;
  fKeywords: string;
  fBody: string;
}

const cache = new WeakMap<object, Entry>();

function entryFor(source: object, make: () => SearchDoc): Entry {
  let e = cache.get(source);
  if (!e) {
    const doc = make();
    e = { doc, fTitle: fold(doc.title), fKeywords: fold(doc.keywords), fBody: fold(doc.body) };
    cache.set(source, e);
  }
  return e;
}

export function taskDoc(n: TaskNode): SearchDoc {
  const checklist = n.checklist.map((c) => c.text).join("\n");
  const page = blocksToPlainText(n.content);
  return {
    kind: "task",
    id: n.id,
    title: n.title,
    body: checklist && page ? `${checklist}\n${page}` : checklist || page,
    keywords: n.links.map((l) => l.title).join(" "),
    spaceId: n.universeId,
    updatedAt: n.updatedAt,
    done: n.status === "done",
  };
}

export function noteDoc(n: Note): SearchDoc {
  return {
    kind: "note",
    id: n.id,
    title: n.title,
    body: n.plainText ?? "",
    keywords: "",
    spaceId: n.spaceId,
    updatedAt: n.updatedAt,
    done: false,
  };
}

export function spaceDoc(u: Universe): SearchDoc {
  return {
    kind: "space",
    id: u.id,
    title: u.name,
    body: u.description,
    keywords: [u.code, u.teacher, u.room].filter(Boolean).join(" "),
    spaceId: u.id,
    updatedAt: u.updatedAt,
    done: false,
  };
}

export interface SearchSource {
  universes: Record<string, Universe> | Universe[];
  nodes: Record<string, TaskNode> | TaskNode[];
  notes: Record<string, Note> | Note[];
}

const list = <T,>(x: Record<string, T> | T[]) => (Array.isArray(x) ? x : Object.values(x));

/** Is the character before `i` a word break (start, space, punctuation)? Thai never is. */
const atWordStart = (s: string, i: number) => i === 0 || !/[\p{L}\p{N}\p{M}]/u.test(s[i - 1]);

const DAY = 86_400_000;

/**
 * Every word of the query must appear in the item (title, keywords, body) or in the name of its
 * space, and at least one in the item itself. Title matches rank first, then keywords, then body.
 */
export function search(source: SearchSource, query: string, opts: SearchOptions = {}): SearchResult {
  const terms = queryTerms(query);
  if (!terms.length) return { hits: [], total: 0 };
  const whole = terms.join(" ");
  const now = opts.now ?? Date.now();
  const kinds = opts.kinds?.length ? new Set(opts.kinds) : null;
  const includeDone = opts.includeDone ?? true;

  const spaces = list(source.universes);
  const spaceText = new Map<string, string>();
  for (const u of spaces) {
    const e = entryFor(u, () => spaceDoc(u));
    spaceText.set(u.id, `${e.fTitle} ${e.fKeywords}`);
  }

  const entries: Entry[] = [];
  if (!kinds || kinds.has("space")) for (const u of spaces) entries.push(entryFor(u, () => spaceDoc(u)));
  if (!kinds || kinds.has("task"))
    for (const n of list(source.nodes)) if (n.kind === "task") entries.push(entryFor(n, () => taskDoc(n)));
  if (!kinds || kinds.has("note")) for (const n of list(source.notes)) entries.push(entryFor(n, () => noteDoc(n)));

  const hits: SearchHit[] = [];
  for (const e of entries) {
    const { doc } = e;
    if (doc.done && !includeDone) continue;
    if (opts.spaceId !== undefined && doc.spaceId !== opts.spaceId) continue;
    const inSpace = doc.kind !== "space" && doc.spaceId ? (spaceText.get(doc.spaceId) ?? "") : "";

    let score = 0;
    let own = false;
    let best: SearchHit["matchedIn"] = "space";
    const rank = { title: 3, keywords: 2, body: 1, space: 0 };
    let ok = true;
    for (const term of terms) {
      const ti = e.fTitle.indexOf(term);
      let s: number;
      let where: SearchHit["matchedIn"];
      if (ti >= 0) {
        s = ti === 0 ? 40 : atWordStart(e.fTitle, ti) ? 30 : 20;
        where = "title";
      } else if (e.fKeywords.includes(term)) {
        s = 16;
        where = "keywords";
      } else {
        const bi = e.fBody.indexOf(term);
        if (bi >= 0) {
          s = atWordStart(e.fBody, bi) ? 8 : 6;
          where = "body";
        } else if (inSpace.includes(term)) {
          s = 2;
          where = "space";
        } else {
          ok = false;
          break;
        }
      }
      if (where !== "space") own = true;
      if (rank[where] > rank[best]) best = where;
      score += s;
    }
    if (!ok || !own) continue;

    if (e.fTitle === whole) score += 60;
    else if (e.fTitle.startsWith(whole)) score += 20;
    if (doc.kind === "space") score += 8;
    if (doc.done) score -= 15;
    const age = (now - Date.parse(doc.updatedAt)) / DAY;
    if (Number.isFinite(age)) score += 4 * Math.exp(-Math.max(0, age) / 30);

    hits.push({ doc, score, matchedIn: best });
  }

  hits.sort((a, b) => b.score - a.score || b.doc.updatedAt.localeCompare(a.doc.updatedAt));
  return { hits: opts.limit ? hits.slice(0, opts.limit) : hits, total: hits.length };
}

// ---------------------------------------------------------------------------
// Highlighting: only for the few results on screen, so it can afford a character map.

/** [start, end) in the original text */
export type Range = [number, number];

/** Folds `text` one character at a time, remembering which original index each folded unit came from. */
function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = "";
  const map: number[] = [];
  let i = 0;
  for (const ch of text) {
    const f = ch
      .normalize("NFKD")
      .replace(LATIN_MARKS, "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(ZERO_WIDTH, "");
    for (let k = 0; k < f.length; k++) map.push(i);
    folded += f;
    i += ch.length;
  }
  map.push(i);
  // same tone/vowel swap as fold(), on the folded string and its map together
  const chars = folded.split("");
  for (let k = 0; k + 1 < chars.length; k++) {
    if (/[่-์]/.test(chars[k]) && /[ัิ-ื็]/.test(chars[k + 1])) {
      [chars[k], chars[k + 1]] = [chars[k + 1], chars[k]];
      [map[k], map[k + 1]] = [map[k + 1], map[k]];
      k++;
    }
  }
  return { folded: chars.join(""), map };
}

/** Where the query's words appear in `text` (sorted, overlaps merged). */
export function highlightRanges(text: string, terms: string[]): Range[] {
  if (!text || !terms.length) return [];
  const { folded, map } = foldWithMap(text);
  const raw: Range[] = [];
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const i = folded.indexOf(term, from);
      if (i < 0) break;
      const start = Math.min(map[i], map[i + term.length - 1]);
      const end = Math.max(map[i], map[i + term.length - 1]);
      // end: the original index after the last matched character
      raw.push([start, end + (text.codePointAt(end)! > 0xffff ? 2 : 1)]);
      from = i + term.length;
    }
  }
  raw.sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of raw) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** A one-line piece of `text` around the first match, with its highlight ranges. */
export function snippet(text: string, terms: string[], max = 140): { text: string; ranges: Range[] } {
  const ranges = highlightRanges(text, terms);
  if (!ranges.length) {
    const flat = text.replace(/\s+/g, " ").trim();
    return { text: flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat, ranges: [] };
  }
  const first = ranges[0][0];
  let start = Math.max(0, first - Math.floor(max / 3));
  // start at a line or space break near there when there is one
  const brk = Math.max(text.lastIndexOf("\n", first), text.lastIndexOf(" ", first - 1));
  if (brk >= start && brk < first) start = brk + 1;
  const end = Math.min(text.length, start + max);
  const piece = text.slice(start, end);
  // one line: newlines become spaces (same length, so ranges stay put)
  const line = piece.replace(/[\r\n\t]/g, " ");
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  const shift = prefix.length - start;
  const inside = ranges
    .filter(([a, b]) => a < end && b > start)
    .map(([a, b]): Range => [Math.max(a, start) + shift, Math.min(b, end) + shift]);
  return { text: `${prefix}${line}${suffix}`, ranges: inside };
}
