"use client";

import { ArrowLeft, ChevronDown, Loader2, NotebookText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { inputBaseClass, Segmented, Toggle } from "@/components/ui/Pickers";
import { fetchRows, fetchSources, guessStatus, rowToTask, type NotionSource } from "@/lib/integrations/notion-client";
import type { TaskStatus } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { NEW_UNIVERSE, resolveUniverse, UniversePicker } from "./UniversePicker";
import { Icon, toIconName } from "@/lib/icons";
import { plural, useT } from "@/lib/i18n/useT";

const NONE = "";

function NotionMark() {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-line bg-sunken text-ink">
      <NotebookText size={18} strokeWidth={1.9} aria-hidden="true" />
    </span>
  );
}

export function NotionSection() {
  const t = useT();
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
    <section className="overflow-hidden rounded-[10px] border border-line bg-paper">
      <header className="flex items-center gap-3 px-4 py-3.5">
        <NotionMark />
        <div className="min-w-0 flex-1">
          <h3 className="text-[14.5px] font-semibold leading-snug text-ink">{t("Notion")}</h3>
          <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
            {t("Import a Notion database as tasks. Importing again updates them instead of duplicating.")}
          </p>
        </div>
        {token ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-0.5 text-[11.5px] font-medium text-ink ring-1 ring-inset ring-success/30">
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
            {t("Connected")}
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center rounded-full bg-sunken px-2.5 py-0.5 text-[11.5px] font-medium text-muted">
            {t("Not connected")}
          </span>
        )}
      </header>

      <div className="border-t border-line px-4 py-3.5">
        {/* step 1: secret */}
        {!sources && !source && (
          <div className="space-y-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink">{t("Integration secret")}</span>
              <input
                type="password"
                autoComplete="off"
                value={draftToken}
                placeholder={t("ntn_…")}
                onChange={(e) => setDraftToken(e.target.value)}
                className={`${inputBaseClass} w-full py-2 font-mono text-xs`}
              />
              <span className="block text-[11.5px] leading-snug text-muted">
                {t("Kept only until you close this tab, and sent only to this app’s own server.")}
              </span>
            </label>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              {t("Where do I find it?")}
              <ChevronDown size={14} className={`transition-transform duration-150 ${showHelp ? "rotate-180" : ""}`} />
            </button>
            {showHelp && (
              <ol className="list-decimal space-y-1.5 rounded-[8px] border border-line/80 bg-desk/80 py-3 pl-7 pr-3 text-xs leading-relaxed text-ink/85">
                <li>
                  {t("Go to")}{" "}
                  <a className="font-medium underline underline-offset-2" href="https://www.notion.so/profile/integrations" target="_blank" rel="noreferrer">
                    {t("notion.so/profile/integrations")}
                  </a>{" "}
                  {t("and create a new")} <b>{t("internal")}</b> {t("integration with “Read content”.")}
                </li>
                <li>{t("Copy its")} <b>{t("Internal Integration Secret")}</b> {t("and paste it above.")}</li>
                <li>
                  {t("In Notion, open the database you want, click")} <b>•••</b> → <b>{t("Connections")}</b> {t("and add your integration.")}
                </li>
              </ol>
            )}
            <div>
              <Button variant="primary" size="sm" disabled={!draftToken.trim() || loading} onClick={saveToken}>
                {loading && <Loader2 size={15} className="animate-spin" />} {token ? t("Show my databases") : t("Save and connect")}
              </Button>
            </div>
          </div>
        )}

        {/* step 2: pick a database */}
        {sources && !source && (
          <div className="space-y-3.5">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                load();
              }}
            >
              <div className="flex h-9 flex-1 items-center gap-2 rounded-[6px] border border-line bg-paper px-2.5 focus-within:border-ink/40 focus-within:ring-2 focus-within:ring-focus/20">
                <Search size={15} className="shrink-0 text-muted" aria-hidden="true" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("Search databases")}
                  className="h-full w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
                />
              </div>
              <Button size="sm" type="submit" disabled={loading}>
                {loading ? <Loader2 size={15} className="animate-spin" /> : t("Search")}
              </Button>
            </form>
            {sources.length === 0 ? (
              <p className="rounded-[8px] border border-line/80 bg-desk/80 p-3 text-xs leading-relaxed text-ink/85">
                {t("No databases found. In Notion, open a database, click")} <b>•••</b> → <b>{t("Connections")}</b> {t("and add your integration, then search again.")}
              </p>
            ) : (
              <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-[8px] border border-line bg-desk/40">
                {sources.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setSource(s)}
                      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-medium text-ink transition-colors hover:bg-paper"
                    >
                      <Icon name="database" size={15} className="shrink-0 text-muted" />
                      <span className="truncate">{s.title}</span>
                      <span className="tabular ml-auto shrink-0 text-xs font-normal text-muted">
                        {t("{n} columns", { n: s.properties.length })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              className="text-xs font-medium text-muted underline underline-offset-2 transition-colors hover:text-ink"
              onClick={() => {
                setSources(null);
                setDraftToken(token);
              }}
            >
              {t("Change secret")}
            </button>
          </div>
        )}

        {/* step 3: map & import */}
        {source && <NotionMapping source={source} token={token} onBack={() => setSource(null)} />}
      </div>
    </section>
  );
}

function NotionMapping({ source, token, onBack }: { source: NotionSource; token: string; onBack: () => void }) {
  const t = useT();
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
        `${plural(t, r.added, "Imported {n} new task", "Imported {n} new tasks")}${r.updated ? t(", updated {updated}", { updated: r.updated }) : ""}${truncated ? t(" (first 500 rows)") : ""}`,
        "success",
      );
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const select = (value: string, onChange: (v: string) => void, cols: typeof source.properties, allowNone: boolean, label: string) => (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-ink">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputBaseClass} w-full py-1.5 text-sm`}>
        {allowNone && <option value={NONE}>{t("Don’t import")}</option>}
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
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft size={14} /> {t("Other databases")}
        </button>
        <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
          <Icon name="database" size={15} className="shrink-0 text-muted" />
          <span className="truncate">{source.title}</span>
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {select(titleProp, setTitleProp, titleCols, false, t("Task name"))}
        {select(statusProp, (v) => (setStatusProp(v), setOverrides({})), statusCols, true, t("Status"))}
        {select(dateProp, setDateProp, dateCols, true, t("Date"))}
      </div>

      {values.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted">{t("Status mapping")}</p>
          <div className="divide-y divide-line overflow-hidden rounded-[8px] border border-line bg-desk/40">
            {values.map((v) => (
              <div key={v} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-medium text-ink">{v === "__checked" ? t("Checked") : v === "__unchecked" ? t("Unchecked") : v}</span>
                <Segmented<TaskStatus>
                  label={t("Map {v}", { v })}
                  size="sm"
                  value={statusMap[v]}
                  onChange={(s) => setOverrides({ ...overrides, [v]: s })}
                  options={[
                    { id: "todo", label: t("To do") },
                    { id: "doing", label: t("Doing") },
                    { id: "done", label: t("Done") },
                  ]}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <Toggle
        checked={includeContent}
        onChange={setIncludeContent}
        label={t("Bring page content into notes")}
        hint={t("Text, headings, lists and to-dos. Slower for big databases (first 60 pages).")}
      />
      <UniversePicker value={target} onChange={setTarget} newName={source.title} />
      <Button variant="primary" size="sm" disabled={!titleProp || busy} onClick={run}>
        {busy && <Loader2 size={15} className="animate-spin" />} {busy ? t("Importing…") : t("Import tasks")}
      </Button>
    </div>
  );
}
