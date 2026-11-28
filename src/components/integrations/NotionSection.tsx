"use client";

import { ArrowLeft, ChevronDown, Loader2, NotebookText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { MangaButton } from "@/components/ui/MangaButton";
import { inputClass, Segmented, Toggle } from "@/components/ui/Pickers";
import { fetchRows, fetchSources, guessStatus, rowToTask, type NotionSource } from "@/lib/integrations/notion-client";
import type { TaskStatus } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { NEW_UNIVERSE, resolveUniverse, UniversePicker } from "./UniversePicker";
import { Icon, toIconName } from "@/lib/icons";

const NONE = "";

function NotionMark() {
  return (
    <span className="grid h-10 w-10 place-items-center rounded-lg border-[2.5px] border-ink bg-white text-black">
      <NotebookText size={20} strokeWidth={2.5} />
    </span>
  );
}

export function NotionSection() {
  const token = useSettings((s) => s.notionToken);
  const set = useSettings((s) => s.set);
  const [draftToken, setDraftToken] = useState(token);
  const [loading, setLoading] = useState(false);
  const [showHelp, setShowHelp] = useState(!token);
  const [sources, setSources] = useState<NotionSource[] | null>(null);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<NotionSource | null>(null);

  const load = async (tok = token, q = query) => {
    setLoading(true);
    try {
      setSources(await fetchSources(tok, q));
    } catch (e) {
      toast((e as Error).message, "error");
      setSources(null);
    } finally {
      setLoading(false);
    }
  };

  const saveToken = async () => {
    set({ notionToken: draftToken.trim() });
    await load(draftToken.trim(), "");
  };

  return (
    <section className="rounded-xl border-[2.5px] border-ink p-4">
      <header className="mb-3 flex items-center gap-3">
        <NotionMark />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-extrabold">Notion</h3>
          <p className="text-xs text-ink/60">Import a Notion database as tasks. Importing again updates them instead of duplicating.</p>
        </div>
        <span className={`h-3 w-3 rounded-full border-2 border-ink ${token ? "bg-[#22b573]" : "bg-tone"}`} aria-hidden />
      </header>

      {/* step 1: secret */}
      {!sources && !source && (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-extrabold">Integration secret</span>
            <input
              type="password"
              autoComplete="off"
              value={draftToken}
              placeholder="ntn_…"
              onChange={(e) => setDraftToken(e.target.value)}
              className={`${inputClass} font-mono text-xs`}
            />
            <span className="block text-[11px] text-ink/55">Saved only in this browser and sent only to this app’s own server.</span>
          </label>
          <button type="button" onClick={() => setShowHelp((v) => !v)} className="flex items-center gap-1 text-xs font-bold underline underline-offset-2">
            Where do I find it? <ChevronDown size={14} className={showHelp ? "rotate-180" : ""} />
          </button>
          {showHelp && (
            <ol className="list-decimal space-y-1 rounded-lg bg-ink/5 py-3 pl-8 pr-3 text-xs leading-relaxed">
              <li>
                Go to{" "}
                <a className="font-bold underline" href="https://www.notion.so/profile/integrations" target="_blank" rel="noreferrer">
                  notion.so/profile/integrations
                </a>{" "}
                and create a new <b>internal</b> integration with “Read content”.
              </li>
              <li>Copy its <b>Internal Integration Secret</b> and paste it above.</li>
              <li>
                In Notion, open the database you want, click <b>•••</b> → <b>Connections</b> and add your integration.
              </li>
            </ol>
          )}
          <MangaButton variant="primary" size="sm" disabled={!draftToken.trim() || loading} onClick={saveToken}>
            {loading && <Loader2 size={16} className="animate-spin" />} {token ? "Show my databases" : "Save and connect"}
          </MangaButton>
        </div>
      )}

      {/* step 2: pick a database */}
      {sources && !source && (
        <div className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              load();
            }}
          >
            <div className="flex flex-1 items-center gap-2 rounded-md border-[2.5px] border-ink px-2.5">
              <Search size={15} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search databases" className="h-9 w-full bg-transparent text-sm outline-none" />
            </div>
            <MangaButton size="sm" type="submit" disabled={loading}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : "Search"}
            </MangaButton>
          </form>
          {sources.length === 0 ? (
            <p className="rounded-lg bg-ink/5 p-3 text-xs leading-relaxed">
              No databases found. In Notion, open a database, click <b>•••</b> → <b>Connections</b> and add your integration, then search again.
            </p>
          ) : (
            <ul className="max-h-64 space-y-1.5 overflow-y-auto">
              {sources.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSource(s)}
                    className="flex w-full items-center gap-2 rounded-md border-2 border-ink px-3 py-2 text-left text-sm font-bold transition hover:-translate-y-px hover:shadow-ink-sm"
                  >
                    <Icon name="database" size={16} />
                    <span className="truncate">{s.title}</span>
                    <span className="ml-auto shrink-0 text-xs font-medium text-ink/50">{s.properties.length} columns</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="text-xs font-bold underline"
            onClick={() => {
              setSources(null);
              setDraftToken(token);
            }}
          >
            Change secret
          </button>
        </div>
      )}

      {/* step 3: map & import */}
      {source && <NotionMapping source={source} token={token} onBack={() => setSource(null)} />}
    </section>
  );
}

function NotionMapping({ source, token, onBack }: { source: NotionSource; token: string; onBack: () => void }) {
  const importTasks = useUniverseStore((s) => s.importTasks);
  const titleCols = source.properties.filter((p) => p.type === "title" || p.type === "rich_text");
  const statusCols = source.properties.filter((p) => ["status", "select", "checkbox"].includes(p.type));
  const dateCols = source.properties.filter((p) => p.type === "date");

  const [titleProp, setTitleProp] = useState(titleCols.find((p) => p.type === "title")?.name ?? titleCols[0]?.name ?? "");
  const [statusProp, setStatusProp] = useState(statusCols.find((p) => p.type === "status")?.name ?? statusCols[0]?.name ?? NONE);
  const [dateProp, setDateProp] = useState(dateCols[0]?.name ?? NONE);
  const [includeContent, setIncludeContent] = useState(true);
  const [target, setTarget] = useState(NEW_UNIVERSE);
  const [busy, setBusy] = useState(false);

  const statusCol = statusCols.find((p) => p.name === statusProp);
  const values = useMemo(
    () => (statusCol?.type === "checkbox" ? ["__checked", "__unchecked"] : (statusCol?.options ?? [])),
    [statusCol],
  );
  const [overrides, setOverrides] = useState<Record<string, TaskStatus>>({});
  const statusMap = useMemo(
    () => Object.fromEntries(values.map((v) => [v, overrides[v] ?? guessStatus(v)])) as Record<string, TaskStatus>,
    [values, overrides],
  );

  const run = async () => {
    setBusy(true);
    try {
      const { rows, truncated } = await fetchRows(token, {
        dataSourceId: source.id,
        titleProp,
        statusProp: statusProp || null,
        dateProp: dateProp || null,
        includeContent,
      });
      const uid = await resolveUniverse(target, source.title, toIconName(source.icon));
      const r = await importTasks(
        uid,
        { key: `db:${source.id}`, title: source.title, icon: "database", type: "notion" },
        rows.map((row) => rowToTask(row, statusMap)),
      );
      toast(
        `Imported ${r.added} new task${r.added === 1 ? "" : "s"}${r.updated ? `, updated ${r.updated}` : ""}${truncated ? " (first 500 rows)" : ""}`,
        "success",
      );
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const select = (value: string, onChange: (v: string) => void, cols: typeof source.properties, allowNone: boolean, label: string) => (
    <label className="block space-y-1">
      <span className="text-xs font-extrabold">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} text-sm`}>
        {allowNone && <option value={NONE}>Don’t import</option>}
        {cols.map((c) => (
          <option key={c.name} value={c.name}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-xs font-bold underline">
        <ArrowLeft size={14} /> Other databases
      </button>
      <p className="text-sm font-extrabold">
        <Icon name="database" size={16} className="mr-1 inline -translate-y-px" />{source.title}
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        {select(titleProp, setTitleProp, titleCols, false, "Task name")}
        {select(statusProp, (v) => (setStatusProp(v), setOverrides({})), statusCols, true, "Status")}
        {select(dateProp, setDateProp, dateCols, true, "Date")}
      </div>

      {values.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-extrabold">Status mapping</p>
          {values.map((v) => (
            <div key={v} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-bold">{v === "__checked" ? "Checked" : v === "__unchecked" ? "Unchecked" : v}</span>
              <Segmented<TaskStatus>
                label={`Map ${v}`}
                value={statusMap[v]}
                onChange={(s) => setOverrides({ ...overrides, [v]: s })}
                options={[
                  { id: "todo", label: "To do" },
                  { id: "doing", label: "Doing" },
                  { id: "done", label: "Done" },
                ]}
              />
            </div>
          ))}
        </div>
      )}

      <Toggle
        checked={includeContent}
        onChange={setIncludeContent}
        label="Bring page content into notes"
        hint="Text, headings, lists and to-dos. Slower for big databases (first 60 pages)."
      />
      <UniversePicker value={target} onChange={setTarget} newName={source.title} />
      <MangaButton variant="primary" disabled={!titleProp || busy} onClick={run}>
        {busy && <Loader2 size={16} className="animate-spin" />} {busy ? "Importing…" : "Import tasks"}
      </MangaButton>
    </div>
  );
}
