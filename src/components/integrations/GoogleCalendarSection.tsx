"use client";

import { CalendarDays, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { MangaButton } from "@/components/ui/MangaButton";
import { inputClass, Toggle } from "@/components/ui/Pickers";
import { importEvents, syncNow } from "@/lib/integrations/gcal-sync";
import { connectGoogle, disconnectGoogle, useGoogle, type GEvent } from "@/lib/integrations/google";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { NEW_UNIVERSE, resolveUniverse, UniversePicker } from "./UniversePicker";

const ENV_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

export function GoogleCalendarSection() {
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
      toast("Google Calendar connected", "success");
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
      toast(`Synced: ${r.pushed} sent to Google, ${r.pulled} updated from Google`, "success");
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
    toast(`Imported ${r.added} event${r.added === 1 ? "" : "s"} as tasks`, "success");
  };

  return (
    <section className="rounded-xl border-[2.5px] border-ink p-4">
      <header className="mb-3 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg border-[2.5px] border-ink bg-[#e8f0fe] text-[#1a73e8]">
          <CalendarDays size={20} strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-extrabold">Google Calendar</h3>
          <p className="text-xs text-ink/60">
            {connected
              ? `Connected${lastSync ? `, last synced ${new Date(lastSync).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}`
              : "Tasks with a date become calendar events, and calendar changes come back."}
          </p>
        </div>
        <span className={`h-3 w-3 rounded-full border-2 border-ink ${connected ? "bg-[#22b573]" : "bg-tone"}`} aria-hidden />
      </header>

      {!connected && (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-extrabold">OAuth Client ID</span>
            <input
              value={google.clientId}
              placeholder={ENV_CLIENT_ID || "1234…apps.googleusercontent.com"}
              onChange={(e) => setGoogle({ clientId: e.target.value.trim() })}
              className={`${inputClass} font-mono text-xs`}
            />
          </label>
          <button type="button" onClick={() => setShowHelp((v) => !v)} className="flex items-center gap-1 text-xs font-bold underline underline-offset-2">
            How do I get a Client ID? <ChevronDown size={14} className={showHelp ? "rotate-180" : ""} />
          </button>
          {showHelp && (
            <ol className="list-decimal space-y-1 rounded-lg bg-ink/5 py-3 pl-8 pr-3 text-xs leading-relaxed">
              <li>
                Open{" "}
                <a className="font-bold underline" href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer">
                  Google Cloud Console
                </a>
                , create a project and enable the <b>Google Calendar API</b>.
              </li>
              <li>
                In <b>OAuth consent screen</b>, choose External and add your own Google account under Test users.
              </li>
              <li>
                In <b>Credentials</b>, create an <b>OAuth client ID</b> of type <b>Web application</b>.
              </li>
              <li>
                Under Authorized JavaScript origins add <code className="rounded bg-paper px-1">{typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}</code>.
              </li>
              <li>Copy the Client ID, paste it above, then press Connect.</li>
            </ol>
          )}
          <MangaButton variant="primary" size="sm" disabled={!clientId || connecting} onClick={connect}>
            {connecting && <Loader2 size={16} className="animate-spin" />} Connect Google Calendar
          </MangaButton>
        </div>
      )}

      {connected && (
        <div className="space-y-3">
          <Toggle
            checked={google.autoSync}
            onChange={(autoSync) => setGoogle({ autoSync })}
            label="Sync automatically"
            hint="Adding, rescheduling, finishing or deleting a dated task updates its event."
          />
          <label className="block space-y-1">
            <span className="text-xs font-extrabold">Calendar</span>
            <input
              value={google.calendarId}
              onChange={(e) => setGoogle({ calendarId: e.target.value.trim() || "primary" })}
              className={`${inputClass} text-sm`}
              aria-describedby="cal-hint"
            />
            <span id="cal-hint" className="block text-[11px] text-ink/55">
              “primary” is your main calendar. For another one, paste its Calendar ID from Google Calendar settings.
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <MangaButton size="sm" variant="primary" disabled={busy} onClick={sync}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Sync now
            </MangaButton>
            <MangaButton size="sm" variant="ghost" onClick={() => disconnectGoogle()}>
              Disconnect
            </MangaButton>
          </div>
          {error && <p className="text-xs font-bold text-accent">{error}</p>}

          {external && external.length > 0 && (
            <div className="rounded-lg border-2 border-ink/30 p-3">
              <p className="mb-2 text-sm font-extrabold">
                {external.length} calendar event{external.length > 1 ? "s" : ""} aren’t tasks yet
              </p>
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {external.map((ev) => {
                  const when = ev.start.dateTime
                    ? new Date(ev.start.dateTime).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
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
                        <span className="truncate font-bold">{ev.summary || "(No title)"}</span>
                        <span className="ml-auto shrink-0 text-xs text-ink/55">{when}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <button
                  type="button"
                  className="text-xs font-bold underline"
                  onClick={() => setPicked(picked.size === external.length ? new Set() : new Set(external.map((e) => e.id)))}
                >
                  {picked.size === external.length ? "Select none" : "Select all"}
                </button>
                <div className="min-w-48 flex-1">
                  <UniversePicker value={target} onChange={setTarget} newName="Calendar" />
                </div>
                <MangaButton size="sm" variant="primary" disabled={!picked.size} onClick={doImport}>
                  Import {picked.size || ""} as tasks
                </MangaButton>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
