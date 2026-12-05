"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  CornerDownLeft,
  FilePlus2,
  FolderKanban,
  GraduationCap,
  History,
  Inbox,
  NotebookPen,
  Plus,
  Search,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useModKey } from "@/lib/hooks";
import { useT } from "@/lib/i18n/useT";
import { byRecent } from "@/lib/notes";
import { fold, noteDoc, queryTerms, taskDoc, type SearchHit } from "@/lib/search";
import { useSettings } from "@/store/useSettings";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { KIND_ORDER, ResultRow, useKindLabels, useOpenHit, useSearchResults } from "./parts";

const PER_GROUP = 5;

interface Command {
  id: string;
  label: string;
  /** English words too, so typing in either language finds it */
  words: string;
  Icon: LucideIcon;
  hint?: string;
  run: () => void;
}

type Item = { key: string; type: "hit"; hit: SearchHit } | { key: string; type: "command"; command: Command } | { key: string; type: "all" };

/** Ctrl/⌘+K from any page: find tasks, notes and spaces, or jump somewhere. */
export function CommandPalette() {
  const open = useUI((s) => s.searchOpen);
  const setOpen = useUI((s) => s.setSearchOpen);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="pt-safe fixed inset-0 z-[60] flex items-start justify-center bg-black/45 sm:px-4 sm:pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <Palette onClose={() => setOpen(false)} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const studentMode = useSettings((s) => s.studentMode);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const openHistory = useUI((s) => s.openHistory);
  const openSettings = useUI((s) => s.openSettings);
  const createNote = useUniverseStore((s) => s.createNote);
  const nodes = useUniverseStore((s) => s.nodes);
  const notes = useUniverseStore((s) => s.notes);
  const openHit = useOpenHit();
  const labels = useKindLabels();
  const mod = useModKey();

  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const { hits, total, terms } = useSearchResults(query);
  const hasQuery = queryTerms(query).length > 0;

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href);
    const list: Command[] = [
      { id: "today", label: t("Go to Today"), words: "today home", Icon: CalendarCheck2, run: go("/") },
      { id: "inbox", label: t("Go to Inbox"), words: "inbox", Icon: Inbox, run: go("/inbox") },
      { id: "calendar", label: t("Go to Calendar"), words: "calendar week day agenda", Icon: CalendarDays, run: go("/calendar") },
      { id: "notes", label: t("Go to Notes"), words: "notes", Icon: NotebookPen, run: go("/notes") },
      ...(studentMode
        ? [{ id: "subjects", label: t("Go to Subjects"), words: "subjects classes semester", Icon: GraduationCap, run: go("/subjects") }]
        : []),
      { id: "projects", label: t("Go to Projects"), words: "projects", Icon: FolderKanban, run: go("/projects") },
      { id: "add-task", label: t("Add task"), words: "add new task create capture", Icon: Plus, hint: "Q", run: () => setQuickAdd(true) },
      {
        id: "new-note",
        label: t("New note"),
        words: "new note create write",
        Icon: FilePlus2,
        run: () => void createNote({}).then((id) => router.push(`/notes/${id}`)),
      },
      { id: "history", label: t("History"), words: "history timeline undo restore revert changes", Icon: History, hint: "H", run: () => openHistory() },
      { id: "settings", label: t("Settings"), words: "settings preferences theme language", Icon: Settings2, run: () => openSettings() },
    ];
    return list;
  }, [t, router, studentMode, setQuickAdd, openHistory, openSettings, createNote]);

  // commands whose label (either language) contains every word typed
  const matchedCommands = useMemo(() => {
    if (!hasQuery) return commands;
    const terms = queryTerms(query);
    return commands.filter((c) => {
      const hay = fold(`${c.label} ${c.words}`);
      return terms.every((w) => hay.includes(w));
    });
  }, [commands, query, hasQuery]);

  // nothing typed: what was edited last
  const recent = useMemo<SearchHit[]>(() => {
    if (hasQuery) return [];
    const ns = Object.values(notes).sort(byRecent).slice(0, 3).map((n) => ({ doc: noteDoc(n), score: 0, matchedIn: "title" as const }));
    const ts = Object.values(nodes)
      .filter((n) => n.kind === "task" && n.status !== "done")
      .sort(byRecent)
      .slice(0, 3)
      .map((n) => ({ doc: taskDoc(n), score: 0, matchedIn: "title" as const }));
    return [...ts, ...ns].sort((a, b) => b.doc.updatedAt.localeCompare(a.doc.updatedAt)).slice(0, 5);
  }, [hasQuery, notes, nodes]);

  // groups in the order of their best match
  const groups = useMemo(() => {
    const out: { id: string; label: string; items: Item[] }[] = [];
    if (!hasQuery) {
      if (recent.length) out.push({ id: "recent", label: t("Recent"), items: recent.map((hit) => ({ key: `h:${hit.doc.id}`, type: "hit", hit })) });
      out.push({ id: "commands", label: t("Go to"), items: commands.map((command) => ({ key: `c:${command.id}`, type: "command", command })) });
      return out;
    }
    const byKind = KIND_ORDER.map((kind) => ({ kind, hits: hits.filter((h) => h.doc.kind === kind) }))
      .filter((g) => g.hits.length)
      .sort((a, b) => b.hits[0].score - a.hits[0].score);
    const commandGroup = matchedCommands.length
      ? { id: "commands", label: t("Actions"), items: matchedCommands.map((command): Item => ({ key: `c:${command.id}`, type: "command", command })) }
      : null;
    // a command whose name starts with what was typed ("inb", "cal") goes first
    const q = fold(query.trim());
    const commandFirst = matchedCommands.some((c) => fold(c.label).startsWith(q) || c.words.startsWith(q));
    if (commandGroup && commandFirst) out.push(commandGroup);
    for (const g of byKind) {
      out.push({
        id: g.kind,
        label: `${labels[g.kind]}${g.hits.length > PER_GROUP ? ` · ${g.hits.length}` : ""}`,
        items: g.hits.slice(0, PER_GROUP).map((hit) => ({ key: `h:${hit.doc.id}`, type: "hit", hit })),
      });
    }
    if (commandGroup && !commandFirst) out.push(commandGroup);
    if (total > 0) out.push({ id: "all", label: "", items: [{ key: "all", type: "all" }] });
    return out;
  }, [hasQuery, recent, commands, hits, matchedCommands, query, total, labels, t]);

  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const current = Math.min(active, Math.max(0, items.length - 1));

  // a new query starts again at the top
  const [prevQuery, setPrevQuery] = useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);
    setActive(0);
  }

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const seeAll = () => {
    onClose();
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  const choose = (item: Item | undefined) => {
    if (!item) return;
    if (item.type === "all") return seeAll();
    onClose();
    if (item.type === "command") item.command.run();
    else openHit(item.hit);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || (e.key === "n" && e.ctrlKey)) {
      e.preventDefault();
      setActive(items.length ? (current + 1) % items.length : 0);
    } else if (e.key === "ArrowUp" || (e.key === "p" && e.ctrlKey)) {
      e.preventDefault();
      setActive(items.length ? (current - 1 + items.length) % items.length : 0);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && hasQuery) seeAll();
      else choose(items[current]);
    }
  };

  const indexOf = new Map(items.map((item, i) => [item.key, i]));
  const activeKey = items[current]?.key;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={t("Search")}
      className="flex h-dvh w-full flex-col overflow-hidden border-line bg-paper text-ink shadow-ink-lg sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-xl sm:border"
      initial={{ y: -6, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -4, opacity: 0 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <Search size={18} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t("Search tasks, notes, subjects…")}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={activeKey ? `palette-${activeKey}` : undefined}
          aria-autocomplete="list"
          enterKeyHint="search"
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70"
        />
        <button
          type="button"
          onClick={onClose}
          className="h-7 shrink-0 rounded border border-line px-1.5 text-[11px] text-muted hover:text-ink"
          aria-label={t("Close")}
        >
          Esc
        </button>
      </div>

      <div ref={listRef} id="palette-list" role="listbox" aria-label={t("Results")} className="min-h-0 flex-1 overflow-y-auto p-2">
        {hasQuery && items.length === 0 && (
          <p className="px-3 py-8 text-center text-sm text-muted">{t("Nothing matches “{q}”.", { q: query.trim() })}</p>
        )}
        {groups.map((g) => (
          <div key={g.id} role="group" aria-label={g.label || undefined} className="mb-1 last:mb-0">
            {g.label && <div className="px-3 pb-1 pt-2 text-xs font-medium text-muted">{g.label}</div>}
            {g.items.map((item) => {
              const i = indexOf.get(item.key) ?? 0;
              const isActive = i === current;
              return (
                <div
                  key={item.key}
                  id={`palette-${item.key}`}
                  role="option"
                  aria-selected={isActive}
                  data-index={i}
                  onMouseMove={() => i !== current && setActive(i)}
                  onClick={() => choose(item)}
                  className="cursor-pointer"
                >
                  {item.type === "hit" ? (
                    <ResultRow hit={item.hit} terms={terms} active={isActive} dense />
                  ) : item.type === "command" ? (
                    <div className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm ${isActive ? "bg-sunken" : ""}`}>
                      <item.command.Icon size={16} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
                      <span className="flex-1 truncate">{item.command.label}</span>
                      {item.command.hint && (
                        <kbd className="rounded border border-line px-1.5 text-[11px] text-muted">{item.command.hint}</kbd>
                      )}
                    </div>
                  ) : (
                    <div className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted ${isActive ? "bg-sunken text-ink" : ""}`}>
                      <ArrowRight size={16} strokeWidth={2} className="shrink-0" aria-hidden />
                      <span className="flex-1 truncate">{t("See all {n} results", { n: total })}</span>
                      <kbd className="hidden rounded border border-line px-1.5 text-[11px] sm:inline">{mod} ↵</kbd>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="pb-safe hidden items-center gap-4 border-t border-line px-4 py-2 text-[11px] text-muted sm:flex">
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border border-line px-1">↑</kbd>
          <kbd className="rounded border border-line px-1">↓</kbd> {t("to move")}
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="inline-flex h-4 items-center rounded border border-line px-1">
            <CornerDownLeft size={10} strokeWidth={2} />
          </kbd>{" "}
          {t("to open")}
        </span>
        <span className="ml-auto">{t("Tasks open beside the page you’re on")}</span>
      </div>
    </motion.div>
  );
}
