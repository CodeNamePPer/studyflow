"use client";

import { Search, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useModKey } from "@/lib/hooks";
import { useT } from "@/lib/i18n/useT";
import type { SearchKind } from "@/lib/search";
import { subjectLabel } from "@/lib/study";
import { useUniverseStore } from "@/store/useUniverseStore";
import { KIND_ORDER, ResultRow, useKindLabels, useOpenHit, useSearchResults } from "./parts";

const PAGE = 50;
type KindFilter = "all" | SearchKind;

/** Full search page (/search?q=…): the phone's way in, and "See all results" from the palette. */
export function SearchView() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const ready = useUniverseStore((s) => s.ready);
  const universes = useUniverseStore((s) => s.universes);
  const openHit = useOpenHit();
  const labels = useKindLabels();
  const mod = useModKey();

  const kindParam = params.get("kind");
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [kind, setKind] = useState<KindFilter>(() =>
    kindParam === "task" || kindParam === "note" || kindParam === "space" ? kindParam : "all",
  );
  const [space, setSpace] = useState<string>("all");
  const [includeDone, setIncludeDone] = useState(true);
  const [shown, setShown] = useState(PAGE);

  // a new ?q= from outside (the palette's "See all results" while already here) replaces the box
  const paramQ = params.get("q") ?? "";
  const [prevParamQ, setPrevParamQ] = useState(paramQ);
  if (paramQ !== prevParamQ) {
    setPrevParamQ(paramQ);
    if (paramQ !== query.trim()) setQuery(paramQ);
  }

  // keep the address in step (so Back and a shared link come back to the same search)
  useEffect(() => {
    const timer = setTimeout(() => {
      const sp = new URLSearchParams();
      if (query.trim()) sp.set("q", query.trim());
      if (kind !== "all") sp.set("kind", kind);
      const next = sp.toString();
      if (next !== params.toString()) router.replace(next ? `/search?${next}` : "/search", { scroll: false });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, kind, params, router]);

  const { hits, terms, pending } = useSearchResults(query, {
    spaceId: space === "all" ? undefined : space === "none" ? null : space,
    includeDone,
  });
  const counts = useMemo(() => {
    const c: Record<SearchKind, number> = { task: 0, note: 0, space: 0 };
    for (const h of hits) c[h.doc.kind] += 1;
    return c;
  }, [hits]);
  const filtered = useMemo(() => (kind === "all" ? hits : hits.filter((h) => h.doc.kind === kind)), [hits, kind]);

  // a new search shows the first page again
  const resetKey = `${query}|${kind}|${space}|${includeDone}`;
  const [prevKey, setPrevKey] = useState(resetKey);
  if (prevKey !== resetKey) {
    setPrevKey(resetKey);
    setShown(PAGE);
  }

  const spaces = useMemo(
    () =>
      Object.values(universes).sort((a, b) => (a.type === b.type ? subjectLabel(a).localeCompare(subjectLabel(b)) : a.type === "subject" ? -1 : 1)),
    [universes],
  );
  const hasQuery = terms.length > 0 || query.trim() !== "";

  const chip = (id: KindFilter, label: string, n?: number) => (
    <button
      key={id}
      type="button"
      aria-pressed={kind === id}
      onClick={() => setKind(id)}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors ${
        kind === id ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink hover:bg-sunken"
      }`}
    >
      {label}
      {n !== undefined && hasQuery && <span className={`tabular text-xs ${kind === id ? "text-paper/70" : "text-muted"}`}>{n}</span>}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-12 sm:px-8 lg:pt-14">
      <h1 className="mb-4 text-[28px] font-semibold leading-tight tracking-[-0.02em]">{t("Search")}</h1>

      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (filtered[0]) openHit(filtered[0]);
        }}
        className="mb-4"
      >
        <label className="flex h-12 items-center gap-2.5 rounded-lg border border-line bg-paper px-3.5 focus-within:border-ink">
          <Search size={18} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
          <input
            autoFocus
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search tasks, notes, subjects…")}
            aria-label={t("Search")}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label={t("Clear search")}
              onClick={() => setQuery("")}
              className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-sunken hover:text-ink"
            >
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </label>
      </form>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {chip("all", t("All"), hits.length)}
        {KIND_ORDER.map((k) => chip(k, labels[k], counts[k]))}
        <span className="flex-1" />
        <select
          value={space}
          onChange={(e) => setSpace(e.target.value)}
          aria-label={t("Filter by subject or project")}
          className="h-9 max-w-[14rem] rounded-md border border-line bg-paper px-2 text-[13px] outline-none focus:border-ink"
        >
          <option value="all">{t("Everywhere")}</option>
          <option value="none">{t("Inbox / not filed")}</option>
          {spaces.map((u) => (
            <option key={u.id} value={u.id}>
              {subjectLabel(u)}
            </option>
          ))}
        </select>
        <label className="inline-flex h-9 items-center gap-2 text-[13px] text-muted">
          <input type="checkbox" checked={includeDone} onChange={(e) => setIncludeDone(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />
          {t("Show finished tasks")}
        </label>
      </div>

      {!hasQuery ? (
        <div className="rounded-lg border border-dashed border-line px-5 py-10 text-center text-sm text-muted">
          <p>{t("Find any task, note, subject or project. Thai and English both work.")}</p>
          <p className="mt-2 hidden lg:block">
            {t("Tip: press {key} on any page to search without leaving it.", { key: `${mod} K` })}
          </p>
        </div>
      ) : !ready ? null : filtered.length === 0 ? (
        <p className={`py-10 text-center text-sm text-muted ${pending ? "opacity-60" : ""}`}>{t("Nothing matches “{q}”.", { q: query.trim() })}</p>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">
            {t("{n} results", { n: filtered.length })}
          </p>
          <ul className={`-mx-3 space-y-0.5 transition-opacity ${pending ? "opacity-60" : ""}`}>
            {filtered.slice(0, shown).map((hit) => (
              <li key={`${hit.doc.kind}:${hit.doc.id}`}>
                <button
                  type="button"
                  onClick={() => openHit(hit)}
                  className="block w-full rounded-md text-left transition-colors hover:bg-sunken focus-visible:bg-sunken"
                >
                  <ResultRow hit={hit} terms={terms} />
                </button>
              </li>
            ))}
          </ul>
          {filtered.length > shown && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setShown((n) => n + PAGE)}
                className="h-9 rounded-md border border-line bg-paper px-3.5 text-sm hover:bg-sunken"
              >
                {t("Show {n} more", { n: Math.min(PAGE, filtered.length - shown) })}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
