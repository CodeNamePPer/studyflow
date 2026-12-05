"use client";

import { CalendarDays, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { inputBaseClass, Toggle } from "@/components/ui/Pickers";
import { importEvents, syncNow } from "@/lib/integrations/gcal-sync";
import { connectGoogle, disconnectGoogle, useGoogle, type GEvent } from "@/lib/integrations/google";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { NEW_UNIVERSE, resolveUniverse, UniversePicker } from "./UniversePicker";
import { dateLocale, plural, useT } from "@/lib/i18n/useT";

const ENV_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

export function GoogleCalendarSection() {
  const t = useT();
  const google = useSettings((s) => s.google);
  const setGoogle = useSettings((s) => s.setGoogle);
  const { token, busy, lastSync, error } = useGoogle();
  const connected = !!token;
  const clientId = google.clientId || ENV_CLIENT_ID;

  const [connecting, setConnecting] = useState(false);
  const [showHelp, setShowHelp] = useState(!clientId);
  const [external, setExternal] = useState<GEvent[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState(NEW_UNIVERSE);

  const connect = async () => {
    setConnecting(true);
    try {
      await connectGoogle(clientId);
      toast(t("Google Calendar connected"), "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setConnecting(false);
    }
  };

  const sync = async () => {
    try {
      const r = await syncNow();
      setExternal(r.external);
      setPicked(new Set());
      toast(t("Synced: {pushed} sent to Google, {pulled} updated from Google", { pushed: r.pushed, pulled: r.pulled }), "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const doImport = async () => {
    if (!external) return;
    const events = external.filter((e) => picked.has(e.id));
    const uid = await resolveUniverse(target, "Calendar", "calendar");
    const r = await importEvents(uid, events);
    setExternal(external.filter((e) => !picked.has(e.id)));
    setPicked(new Set());
    toast(plural(t, r.added, "Imported {n} event as a task", "Imported {n} events as tasks"), "success");
  };

  return (
    <section className="overflow-hidden rounded-[10px] border border-line bg-paper">
      <header className="flex items-center gap-3 px-4 py-3.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-line bg-sunken text-ink">
          <CalendarDays size={18} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14.5px] font-semibold leading-snug text-ink">{t("Google Calendar")}</h3>
          <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
            {connected
              ? lastSync
                ? t("Connected, last synced {time}", {
                    time: new Date(lastSync).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" }),
                  })
                : t("Connected")
              : t("Tasks with a date become calendar events, and calendar changes come back.")}
          </p>
        </div>
        {connected ? (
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

      {!connected && (
        <div className="space-y-3.5 border-t border-line px-4 py-3.5">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink">{t("OAuth Client ID")}</span>
            <input
              value={google.clientId}
              placeholder={ENV_CLIENT_ID || "1234…apps.googleusercontent.com"}
              onChange={(e) => setGoogle({ clientId: e.target.value.trim() })}
              className={`${inputBaseClass} w-full py-2 font-mono text-xs`}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            {t("How do I get a Client ID?")}
            <ChevronDown size={14} className={`transition-transform duration-150 ${showHelp ? "rotate-180" : ""}`} />
          </button>
          {showHelp && (
            <ol className="list-decimal space-y-1.5 rounded-[8px] border border-line/80 bg-desk/80 py-3 pl-7 pr-3 text-xs leading-relaxed text-ink/85">
              <li>
                {t("Open")}{" "}
                <a className="font-medium underline underline-offset-2" href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer">
                  {t("Google Cloud Console")}
                </a>
                {t(", create a project and enable the")} <b>{t("Google Calendar API")}</b>.
              </li>
              <li>
                {t("In")} <b>{t("OAuth consent screen")}</b>, {t("choose External and add your own Google account under Test users.")}
              </li>
              <li>
                {t("In")} <b>{t("Credentials")}</b>, {t("create an")} <b>{t("OAuth client ID")}</b> {t("of type")} <b>{t("Web application")}</b>.
              </li>
              <li>
                {t("Under Authorized JavaScript origins add")}{" "}
                <code className="rounded bg-paper px-1.5 py-0.5 text-[11px] ring-1 ring-inset ring-line">{typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}</code>.
              </li>
              <li>{t("Copy the Client ID, paste it above, then press Connect.")}</li>
            </ol>
          )}
          <div>
            <Button variant="primary" size="sm" disabled={!clientId || connecting} onClick={connect}>
              {connecting && <Loader2 size={15} className="animate-spin" />} {t("Connect Google Calendar")}
            </Button>
          </div>
        </div>
      )}

      {connected && (
        <div className="space-y-3.5 border-t border-line px-4 py-3.5">
          <Toggle
            checked={google.autoSync}
            onChange={(autoSync) => setGoogle({ autoSync })}
            label={t("Sync automatically")}
            hint={t("Adding, rescheduling, finishing or deleting a dated task updates its event.")}
          />
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink">{t("Calendar")}</span>
            <input
              value={google.calendarId}
              onChange={(e) => setGoogle({ calendarId: e.target.value.trim() || "primary" })}
              className={`${inputBaseClass} w-full py-2 text-sm`}
              aria-describedby="cal-hint"
            />
            <span id="cal-hint" className="block text-[11.5px] leading-snug text-muted">
              {t("“primary” is your main calendar. For another one, paste its Calendar ID from Google Calendar settings.")}
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" disabled={busy} onClick={sync}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} {t("Sync now")}
            </Button>
            <Button size="sm" variant="ghost" className="text-muted hover:text-danger" onClick={() => disconnectGoogle()}>
              {t("Disconnect")}
            </Button>
          </div>
          {error && <p className="text-xs font-medium text-danger">{error}</p>}

          {external && external.length > 0 && (
            <div className="rounded-[8px] border border-line bg-desk/60 p-3">
              <p className="mb-2 text-[13px] font-semibold text-ink">
                {plural(t, external.length, "{n} calendar event isn’t a task yet", "{n} calendar events aren’t tasks yet")}
              </p>
              <ul className="max-h-48 space-y-1.5 overflow-y-auto">
                {external.map((ev) => {
                  const when = ev.start.dateTime
                    ? new Date(ev.start.dateTime).toLocaleString(dateLocale(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
                    : ev.start.date;
                  return (
                    <li key={ev.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-[6px] px-1.5 py-1 text-sm transition-colors hover:bg-paper">
                        <input
                          type="checkbox"
                          checked={picked.has(ev.id)}
                          onChange={(e) => {
                            const next = new Set(picked);
                            if (e.target.checked) next.add(ev.id);
                            else next.delete(ev.id);
                            setPicked(next);
                          }}
                          className="h-4 w-4 accent-[var(--accent)]"
                        />
                        <span className="truncate font-medium text-ink">{ev.summary || t("(No title)")}</span>
                        <span className="tabular ml-auto shrink-0 text-xs text-muted">{when}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  className="text-xs font-medium text-muted underline underline-offset-2 hover:text-ink"
                  onClick={() => setPicked(picked.size === external.length ? new Set() : new Set(external.map((e) => e.id)))}
                >
                  {picked.size === external.length ? t("Select none") : t("Select all")}
                </button>
                <div className="min-w-48 flex-1">
                  <UniversePicker value={target} onChange={setTarget} newName="Calendar" />
                </div>
                <Button size="sm" variant="primary" disabled={!picked.size} onClick={doImport}>
                  {picked.size ? t("Import {n} as tasks", { n: picked.size }) : t("Import as tasks")}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
