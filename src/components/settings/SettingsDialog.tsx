"use client";

import { motion } from "motion/react";
import { Download, RotateCcw, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { GoogleCalendarSection } from "@/components/integrations/GoogleCalendarSection";
import { NotionSection } from "@/components/integrations/NotionSection";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";
import { MangaButton } from "@/components/ui/MangaButton";
import { ColorPicker, inputClass, Segmented, ShapePicker, Toggle } from "@/components/ui/Pickers";
import { ACCENTS, THEMES } from "@/lib/themes";
import type { BackupFile } from "@/lib/types";
import { useSettings, type CanvasBg, type MotionLevel } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI, type SettingsTab } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "look", label: "Look" },
  { id: "tasks", label: "Tasks" },
  { id: "connections", label: "Connections" },
  { id: "data", label: "Data" },
];

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 border-b-2 border-ink/10 py-4 first:pt-1 last:border-0">
      <div>
        <h3 className="text-sm font-extrabold">{title}</h3>
        {hint && <p className="text-xs leading-snug text-ink/60">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** Mounted once in the root layout; opened from any gear button. */
export function SettingsHost() {
  const { settingsOpen, settingsTab, closeSettings, openSettings } = useUI();
  return (
    <Dialog open={settingsOpen} onClose={closeSettings} title="Settings" size="lg">
      <div role="tablist" aria-label="Settings sections" className="mb-2 flex gap-1 overflow-x-auto border-b-[2.5px] border-ink pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={settingsTab === t.id}
            onClick={() => openSettings(t.id)}
            className="relative shrink-0 rounded-md px-3 py-1.5 text-sm font-bold"
          >
            {settingsTab === t.id && (
              <motion.span layoutId="settings-tab" className="absolute inset-0 rounded-md bg-ink" transition={{ type: "spring", stiffness: 500, damping: 35 }} />
            )}
            <span className={`relative ${settingsTab === t.id ? "text-paper" : ""}`}>{t.label}</span>
          </button>
        ))}
      </div>
      {settingsTab === "look" && <LookTab />}
      {settingsTab === "tasks" && <TasksTab />}
      {settingsTab === "connections" && (
        <div className="space-y-6 py-2">
          <GoogleCalendarSection />
          <NotionSection />
        </div>
      )}
      {settingsTab === "data" && <DataTab />}
    </Dialog>
  );
}

function LookTab() {
  const s = useSettings();
  return (
    <div>
      <Row title="Theme">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={s.theme === t.id}
              onClick={() => s.set({ theme: t.id, accent: "" })}
              className={`overflow-hidden rounded-lg border-[2.5px] text-left transition ${
                s.theme === t.id ? "border-ink shadow-ink -translate-y-0.5" : "border-ink/30 hover:border-ink"
              }`}
            >
              <div className="relative h-14" style={{ background: t.vars.canvas }}>
                <span
                  className="absolute left-2 top-2 h-7 w-12 rounded-md border-2"
                  style={{ background: t.vars.paper, borderColor: t.vars.ink, boxShadow: `2px 2px 0 ${t.vars.ink}` }}
                />
                <span className="absolute right-2 top-3 h-5 w-5 rounded-full border-2" style={{ background: t.accent, borderColor: t.vars.ink }} />
                <span className="absolute bottom-2 right-2 h-3 w-8 rounded-full" style={{ background: t.vars.done }} />
              </div>
              <div className="px-2 py-1.5" style={{ background: t.vars.paper, color: t.vars.ink }}>
                <p className="text-sm font-extrabold">{t.name}</p>
                <p className="line-clamp-1 text-[10px] opacity-70">{t.hint}</p>
              </div>
            </button>
          ))}
        </div>
      </Row>
      <Row title="Accent color" hint="Buttons, the Main node and tasks in progress.">
        <ColorPicker label="Accent color" value={s.accent} colors={["", ...ACCENTS]} custom onChange={(accent) => s.set({ accent })} />
      </Row>
      <Row title="Card shape" hint="Default for every task. You can still change single tasks.">
        <ShapePicker value={s.defaultShape} onChange={(v) => v && s.set({ defaultShape: v })} />
      </Row>
      <Row title="Canvas background">
        <Segmented<CanvasBg>
          label="Canvas background"
          value={s.canvasBg}
          onChange={(canvasBg) => s.set({ canvasBg })}
          options={[
            { id: "stars", label: "Stars" },
            { id: "dots", label: "Dots" },
            { id: "grid", label: "Grid" },
            { id: "plain", label: "Plain" },
          ]}
        />
      </Row>
      <Row title="Animations" hint="Lively adds a full-screen “Done!” when you finish a task.">
        <Segmented<MotionLevel>
          label="Animations"
          value={s.motion}
          onChange={(motion) => s.set({ motion })}
          options={[
            { id: "full", label: "Lively" },
            { id: "subtle", label: "Subtle" },
            { id: "off", label: "Off" },
          ]}
        />
      </Row>
      <div className="pt-2">
        <MangaButton size="sm" variant="ghost" onClick={() => s.reset()}>
          <RotateCcw size={15} /> Reset look and task settings
        </MangaButton>
      </div>
    </div>
  );
}

function TasksTab() {
  const s = useSettings();
  return (
    <div>
      <Row title="Task order">
        <Toggle
          checked={s.lockFlow}
          onChange={(lockFlow) => s.set({ lockFlow })}
          label="Lock tasks until the ones before them are done"
          hint="Linked tasks show a lock and can’t be started early."
        />
      </Row>
      <Row title="Working hours" hint="Shown as the open area in the Calendar view. Times outside are shaded.">
        <div className="flex items-center gap-2">
          <input type="time" value={s.dayStart} onChange={(e) => e.target.value && s.set({ dayStart: e.target.value })} className={`${inputClass} w-32`} aria-label="Work starts" />
          <span className="text-sm font-bold">to</span>
          <input type="time" value={s.dayEnd} onChange={(e) => e.target.value && s.set({ dayEnd: e.target.value })} className={`${inputClass} w-32`} aria-label="Work ends" />
        </div>
      </Row>
      <Row title="Default task length" hint="Used when you pick a start time or click the calendar.">
        <Segmented<string>
          label="Default task length"
          value={String(s.defaultDuration)}
          onChange={(v) => s.set({ defaultDuration: Number(v) })}
          options={[
            { id: "15", label: "15m" },
            { id: "30", label: "30m" },
            { id: "60", label: "1h" },
            { id: "90", label: "1.5h" },
            { id: "120", label: "2h" },
          ]}
        />
      </Row>
      <Row title="Calendar">
        <div className="flex flex-wrap gap-3">
          <Segmented<string>
            label="Week starts on"
            value={String(s.weekStartsOn)}
            onChange={(v) => s.set({ weekStartsOn: Number(v) as 0 | 1 })}
            options={[
              { id: "1", label: "Monday" },
              { id: "0", label: "Sunday" },
            ]}
          />
          <Segmented<string>
            label="Clock"
            value={s.use24h ? "24" : "12"}
            onChange={(v) => s.set({ use24h: v === "24" })}
            options={[
              { id: "24", label: "24-hour" },
              { id: "12", label: "12-hour" },
            ]}
          />
        </div>
      </Row>
    </div>
  );
}

function DataTab() {
  const { exportAll, importAll } = useUniverseStore.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);

  const doExport = async () => {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `todo-universe-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Backup saved", "success");
  };

  const onFile = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as BackupFile;
      if (data.app !== "todo-universe" || !Array.isArray(data.universes)) throw new Error("bad file");
      setPending(data);
    } catch {
      toast("That file isn’t a TODO UNIVERSE backup.", "error");
    }
  };

  return (
    <div>
      <Row title="Back up" hint="Everything is saved in this browser. Download a copy to keep it safe or move it to another device.">
        <div className="flex flex-wrap gap-2">
          <MangaButton size="sm" onClick={doExport}>
            <Download size={16} /> Download backup
          </MangaButton>
          <MangaButton size="sm" onClick={() => fileRef.current?.click()}>
            <Upload size={16} /> Restore from file
          </MangaButton>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </Row>
      <ConfirmDialog
        open={!!pending}
        title="Restore backup?"
        message={`This replaces everything here with the ${pending?.universes.length ?? 0} universe(s) from the backup.`}
        confirmLabel="Replace and restore"
        onClose={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return;
          await importAll(pending, "replace");
          toast("Backup restored", "success");
        }}
      />
    </div>
  );
}
