"use client";

import { CheckCircle2, Circle, FileText, FolderKanban, GraduationCap, NotebookPen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useMemo } from "react";
import { kindLabel } from "@/components/notes/parts";
import { useT } from "@/lib/i18n/useT";
import {
  highlightRanges,
  queryTerms,
  search,
  snippet,
  type Range,
  type SearchHit,
  type SearchKind,
  type SearchOptions,
} from "@/lib/search";
import { subjectLabel } from "@/lib/study";
import { describeWhen } from "@/lib/time";
import type { Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

/** Results for `query`, recomputed after typing settles (the input itself never waits). */
export function useSearchResults(
  query: string,
  opts: Pick<SearchOptions, "spaceId" | "includeDone" | "limit"> & { kind?: SearchKind } = {},
) {
  const universes = useUniverseStore((s) => s.universes);
  const nodes = useUniverseStore((s) => s.nodes);
  const notes = useUniverseStore((s) => s.notes);
  const deferred = useDeferredValue(query);
  const { kind, spaceId, includeDone, limit } = opts;
  const result = useMemo(
    () => search({ universes, nodes, notes }, deferred, { kinds: kind ? [kind] : undefined, spaceId, includeDone, limit }),
    [universes, nodes, notes, deferred, kind, spaceId, includeDone, limit],
  );
  const terms = useMemo(() => queryTerms(deferred), [deferred]);
  return { ...result, terms, pending: deferred !== query };
}

/** Where a space lives: subjects have their own page in student mode. */
export const spaceHref = (u: Pick<Universe, "id" | "type">, studentMode: boolean) =>
  u.type === "subject" && studentMode ? `/subjects/${u.id}` : `/projects/${u.id}`;

/** Opens a result: notes and spaces are pages, a task opens in a panel over the current page. */
export function useOpenHit() {
  const router = useRouter();
  const studentMode = useSettings((s) => s.studentMode);
  const peekTask = useUI((s) => s.peekTask);
  return useCallback(
    (hit: SearchHit) => {
      const { doc } = hit;
      if (doc.kind === "note") router.push(`/notes/${doc.id}`);
      else if (doc.kind === "space") {
        const u = useUniverseStore.getState().universes[doc.id];
        if (u) router.push(spaceHref(u, studentMode));
      } else peekTask(doc.id);
    },
    [router, studentMode, peekTask],
  );
}

/** Text with the matched parts marked. */
export function Highlight({ text, ranges }: { text: string; ranges: Range[] }) {
  if (!ranges.length) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let at = 0;
  ranges.forEach(([a, b], i) => {
    if (a > at) out.push(text.slice(at, a));
    out.push(
      <mark key={i} className="rounded-[2px] bg-accent/45 text-ink">
        {text.slice(a, b)}
      </mark>,
    );
    at = b;
  });
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

/** Icon, highlighted title, a snippet when the match was in the text, and where the item lives. */
export function ResultRow({ hit, terms, active, dense = false }: { hit: SearchHit; terms: string[]; active?: boolean; dense?: boolean }) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const universes = useUniverseStore((s) => s.universes);
  const node = useUniverseStore((s) => (hit.doc.kind === "task" ? s.nodes[hit.doc.id] : undefined));
  const note = useUniverseStore((s) => (hit.doc.kind === "note" ? s.notes[hit.doc.id] : undefined));
  const { doc } = hit;
  const space = doc.kind === "space" ? universes[doc.id] : doc.spaceId ? universes[doc.spaceId] : undefined;

  const title = doc.title || (doc.kind === "note" ? t("Untitled note") : t("Untitled"));
  const titleRanges = useMemo(() => (doc.title ? highlightRanges(doc.title, terms) : []), [doc.title, terms]);
  const showBody = hit.matchedIn === "body" || (doc.kind === "note" && !dense);
  const body = useMemo(() => (showBody && doc.body ? snippet(doc.body, terms, dense ? 90 : 160) : null), [showBody, doc.body, terms, dense]);

  const meta: string[] = [];
  if (doc.kind === "task") {
    meta.push(space ? subjectLabel(space) : t("Inbox"));
    const when = node ? describeWhen(node, use24h) : null;
    if (when) meta.push(when.label);
  } else if (doc.kind === "note") {
    if (space) meta.push(subjectLabel(space));
    if (note) meta.push(note.format === "notebook" ? t("Notebook") : kindLabel(note.kind, t));
  } else if (space) {
    meta.push(space.type === "subject" ? t("Subject") : t("Project"));
    if (space.code) meta.push(space.code);
  }

  const Icon =
    doc.kind === "task"
      ? doc.done
        ? CheckCircle2
        : Circle
      : doc.kind === "note"
        ? note?.format === "notebook"
          ? NotebookPen
          : FileText
        : space?.type === "subject"
          ? GraduationCap
          : FolderKanban;

  return (
    <div className={`flex min-w-0 items-start gap-3 rounded-md px-3 ${dense ? "py-2" : "py-2.5"} ${active ? "bg-sunken" : ""}`}>
      <span className={`mt-0.5 shrink-0 ${doc.done ? "text-success" : "text-muted"}`} aria-hidden>
        {doc.kind === "space" && space ? (
          <span className="grid h-4 w-4 place-items-center">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: space.color }} />
          </span>
        ) : (
          <Icon size={16} strokeWidth={2} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm ${doc.done ? "text-muted line-through decoration-muted/50" : "text-ink"}`}>
          <Highlight text={title} ranges={titleRanges} />
        </span>
        {body && body.text && (
          <span className={`block text-[13px] text-muted ${dense ? "truncate" : "line-clamp-2"}`}>
            <Highlight text={body.text} ranges={body.ranges} />
          </span>
        )}
      </span>
      {meta.length > 0 && (
        <span className="mt-0.5 flex max-w-[40%] shrink-0 items-center gap-1.5 truncate text-xs text-muted">
          {space && doc.kind !== "space" && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: space.color }} />}
          <span className="truncate">{meta.join(" · ")}</span>
        </span>
      )}
    </div>
  );
}

export const KIND_ORDER = ["task", "note", "space"] as const;

export function useKindLabels() {
  const t = useT();
  const studentMode = useSettings((s) => s.studentMode);
  return {
    task: t("Tasks"),
    note: t("Notes"),
    space: studentMode ? t("Subjects & projects") : t("Projects"),
  } as const;
}
