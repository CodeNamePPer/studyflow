"use client";

import { motion } from "motion/react";
import { Download, RotateCcw, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { GoogleCalendarSection } from "@/components/integrations/GoogleCalendarSection";
import { NotionSection } from "@/components/integrations/NotionSection";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { inputClass, Segmented, ShapePicker, Toggle } from "@/components/ui/Pickers";
import { HIGHLIGHTERS, THEMES, normalizeTheme, resolveMode, type ThemeId } from "@/lib/themes";
import type { BackupFile } from "@/lib/types";
import { useSettings, type CanvasBg, type MotionLevel } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI, type SettingsTab } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "look", label: "Appearance" },
  { id: "tasks", label: "Tasks" },
  { id: "connections", label: "Connections" },
  { id: "data", label: "Data" },
];

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 border-b border-line py-4 first:pt-1 last:border-0">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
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
      <div
        role="tablist"
        aria-label="Settings sections"
        className="-mx-5 -mt-4 sticky -top-4 z-10 mb-3 flex gap-1 overflow-x-auto border-b border-line bg-paper px-5 py-2.5"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={settingsTab === t.id}
            onClick={() => openSettings(t.id)}
            className="relative shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors hover:text-ink"
          >
            {settingsTab === t.id && (
              <motion.span layoutId="settings-tab" className="absolute inset-0 rounded-md bg-ink" transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} />
            )}
            <span className={`relative ${settingsTab === t.id ? "text-paper" : "text-muted hover:text-ink"}`}>{t.label}</span>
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
  const isDark = resolveMode(normalizeTheme(s.theme)) === "dark";
  return (
    <div>
      <Row title="Mode">
        <Segmented<ThemeId>
          label="Mode"
          value={s.theme}
          onChange={(theme) => s.set({ theme })}
          options={THEMES.map((t) => ({ id: t.id, label: t.name }))}
        />
      </Row>
      <Row title="Highlighter" hint="Marks what needs you now: today, the current time and the task to do first.">
        <div role="radiogroup" aria-label="Highlighter color" className="flex flex-wrap gap-2">
          {HIGHLIGHTERS.map((h) => (
            <button
              key={h.id}
              type="button"
              role="radio"
              aria-checked={s.accent === h.id}
              onClick={() => s.set({ accent: h.id })}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${
                s.accent === h.id ? "border-ink bg-sunken" : "border-line hover:bg-sunken"
              }`}
            >
              <span className="relative z-0 px-0.5">
                <span aria-hidden className="absolute inset-x-0 bottom-0.5 -z-10 h-2 rounded-sm" style={{ background: isDark ? h.dark : h.light }} />
                {h.name}
              </span>
            </button>
          ))}
        </div>
      </Row>
      <Row title="Card shape" hint="How tasks look on the Plan view. You can still change a single task.">
        <ShapePicker value={s.defaultShape} onChange={(v) => v && s.set({ defaultShape: v })} />
      </Row>
      <Row title="Plan background">
        <Segmented<CanvasBg>
          label="Plan background"
          value={s.canvasBg}
          onChange={(canvasBg) => s.set({ canvasBg })}
          options={[
            { id: "dots", label: "Dots" },
            { id: "grid", label: "Grid" },
            { id: "plain", label: "Plain" },
          ]}
        />
      </Row>
      <Row title="Motion" hint="Off removes all animation. Your device’s reduce-motion setting is always respected.">
        <Segmented<MotionLevel>
          label="Motion"
          value={s.motion === "off" ? "off" : "subtle"}
          onChange={(motion) => s.set({ motion })}
          options={[
            { id: "subtle", label: "On" },
            { id: "off", label: "Off" },
          ]}
        />
      </Row>
      <div className="pt-2">
        <Button size="sm" variant="ghost" onClick={() => s.reset()}>
          <RotateCcw size={15} /> Reset appearance and task settings
        </Button>
      </div>
    </div>
  );
}

function TasksTab() {
  const s = useSettings();
  return (
    <div>
      <Row title="Student mode">
        <Toggle
          checked={s.studentMode}
          onChange={(studentMode) => s.set({ studentMode })}
          label="Show subjects, classes and exams"
          hint="Turn off if you only use projects. Your subjects stay saved and show up as projects."
        />
      </Row>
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
          <span className="text-sm font-medium">to</span>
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
          <Button size="sm" onClick={doExport}>
            <Download size={16} /> Download backup
          </Button>
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            <Upload size={16} /> Restore from file
          </Button>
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
        message={`This replaces everything here with the ${pending?.universes.length ?? 0} project(s) from the backup.`}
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
