import type { Note } from "./types";

/*
  Pure helpers for notes. No imports with "@/" so `node --test` can load this file directly.
*/

/** Longest plain text kept per note (it's for previews and search, not a second copy of the note). */
export const PLAIN_TEXT_MAX = 20_000;

/** Text of one inline-content array (text, links, table cells…): every `text` field, in order. */
function inlineText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(inlineText).join("");
  if (!value || typeof value !== "object") return "";
  const v = value as Record<string, unknown>;
  if (typeof v.text === "string") return v.text;
  // links and table cells keep their text in `content`; tables keep rows -> cells
  if (v.type === "tableContent" && Array.isArray(v.rows)) {
    return v.rows
      .map((r) => (Array.isArray((r as { cells?: unknown }).cells) ? (r as { cells: unknown[] }).cells.map(inlineText).join(" ") : ""))
      .join("\n");
  }
  return inlineText(v.content);
}

/**
 * Plain text of a BlockNote document: one line per block (children after their parent),
 * empty blocks skipped. Unknown shapes are ignored instead of throwing.
 */
export function blocksToPlainText(doc: unknown): string {
  const lines: string[] = [];
  const walk = (blocks: unknown) => {
    if (!Array.isArray(blocks)) return;
    for (const b of blocks) {
      if (!b || typeof b !== "object") continue;
      const block = b as { content?: unknown; children?: unknown };
      const line = inlineText(block.content).trim();
      if (line) lines.push(line);
      walk(block.children);
    }
  };
  walk(doc);
  return lines.join("\n").slice(0, PLAIN_TEXT_MAX);
}

/** First `max` characters of the text on one line, with an ellipsis when cut. */
export function excerpt(text: string, max = 160) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/** "Lecture · 28 Nov" (or "Lecture · 28 พ.ย." with a Thai locale and label). */
export function lectureTitle(label: string, date: Date, locale: string) {
  return `${label} · ${date.toLocaleDateString(locale, { day: "numeric", month: "short" })}`;
}

/** The same note and task always make the same link id, so linking twice never duplicates. */
export const noteLinkId = (noteId: string, taskId: string) => `${noteId}_${taskId}`;

/** Does the note's title or text contain every word of the query? (case-insensitive, Thai-safe) */
export function noteMatches(note: Pick<Note, "title" | "plainText">, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = `${note.title}\n${note.plainText}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Most recently edited first. */
export const byRecent = (a: Pick<Note, "updatedAt">, b: Pick<Note, "updatedAt">) => b.updatedAt.localeCompare(a.updatedAt);
