"use client";

import { CalendarDays, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { inputClass, Toggle } from "@/components/ui/Pickers";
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
    <section className="rounded-xl border border-line p-4">
      <header className="mb-3 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-[#e8f0fe] text-[#1a73e8]">
          <CalendarDays size={20} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold">{t("Google Calendar")}</h3>
          <p className="text-xs text-ink/60">
            {connected
              ? lastSync
                ? t("Connected, last synced {time}", {
                    time: new Date(lastSync).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" }),
                  })
                : t("Connected")
              : t("Tasks with a date become calendar events, and calendar changes come back.")}
          </p>
        </div>
        <span className={`h-3 w-3 rounded-full border border-line ${connected ? "bg-[#22b573]" : "bg-tone"}`} aria-hidden />
      </header>

      {!connected && (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold">{t("OAuth Client ID")}</span>
            <input
              value={google.clientId}
              placeholder={ENV_CLIENT_ID || "1234…apps.googleusercontent.com"}
              onChange={(e) => setGoogle({ clientId: e.target.value.trim() })}
              className={`${inputClass} font-mono text-xs`}
            />
          </label>
          <button type="button" onClick={() => setShowHelp((v) => !v)} className="flex items-center gap-1 text-xs font-medium underline underline-offset-2">
            {t("How do I get a Client ID?")} <ChevronDown size={14} className={showHelp ? "rotate-180" : ""} />
          </button>
          {showHelp && (
            <ol className="list-decimal space-y-1 rounded-lg bg-ink/5 py-3 pl-8 pr-3 text-xs leading-relaxed">
              <li>
                {t("Open")}{" "}
                <a className="font-medium underline" href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer">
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
                <code className="rounded bg-paper px-1">{typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}</code>.
              </li>
              <li>{t("Copy the Client ID, paste it above, then press Connect.")}</li>
            </ol>
          )}
          <Button variant="primary" size="sm" disabled={!clientId || connecting} onClick={connect}>
            {connecting && <Loader2 size={16} className="animate-spin" />} {t("Connect Google Calendar")}
          </Button>
        </div>
      )}

      {connected && (
        <div className="space-y-3">
          <Toggle
            checked={google.autoSync}
            onChange={(autoSync) => setGoogle({ autoSync })}
            label={t("Sync automatically")}
            hint={t("Adding, rescheduling, finishing or deleting a dated task updates its event.")}
          />
          <label className="block space-y-1">
            <span className="text-xs font-semibold">{t("Calendar")}</span>
            <input
              value={google.calendarId}
              onChange={(e) => setGoogle({ calendarId: e.target.value.trim() || "primary" })}
              className={`${inputClass} text-sm`}
              aria-describedby="cal-hint"
            />
            <span id="cal-hint" className="block text-[11px] text-ink/55">
              {t("“primary” is your main calendar. For another one, paste its Calendar ID from Google Calendar settings.")}
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" disabled={busy} onClick={sync}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} {t("Sync now")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => disconnectGoogle()}>
              {t("Disconnect")}
            </Button>
          </div>
          {error && <p className="text-xs font-medium text-danger">{error}</p>}

          {external && external.length > 0 && (
            <div className="rounded-lg border border-line p-3">
              <p className="mb-2 text-sm font-semibold">
                {plural(t, external.length, "{n} calendar event isn’t a task yet", "{n} calendar events aren’t tasks yet")}
              </p>
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {external.map((ev) => {
                  const when = ev.start.dateTime
                    ? new Date(ev.start.dateTime).toLocaleString(dateLocale(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
                    : ev.start.date;
                  return (
                    <li key={ev.id}>
                      <label className="flex cursor-pointer items-center gap-2 text-sm">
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
                        <span className="truncate font-medium">{ev.summary || t("(No title)")}</span>
                        <span className="ml-auto shrink-0 text-xs text-ink/55">{when}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <button
                  type="button"
                  className="text-xs font-medium underline"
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
