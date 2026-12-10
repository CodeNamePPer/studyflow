"use client";

import { motion, MotionConfig, useReducedMotion } from "motion/react";
import { ArrowUpRight, Download, History, Monitor, Moon, RotateCcw, Sun, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { GoogleCalendarSection } from "@/components/integrations/GoogleCalendarSection";
import { NotionSection } from "@/components/integrations/NotionSection";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";
import { inputBaseClass, Segmented, ShapePicker, Switch } from "@/components/ui/Pickers";
import { useGoogle } from "@/lib/integrations/google";
import { LANGS, type Lang } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { syncConfigured } from "@/lib/supabase/config";
import { HIGHLIGHTERS, THEMES, normalizeTheme, resolveMode, type ThemeId } from "@/lib/themes";
import type { BackupFile } from "@/lib/types";
import { useAuth } from "@/store/useAuth";
import { useSettings, type CanvasBg } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { describeAccountSummary } from "./account-summary";
import { resolveReducedMotionMode } from "./motion-mode";
import { AppearancePreview, SettingGroup, SettingRow, SettingsTabs } from "./SettingsPrimitives";

const PANEL_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

/** Mounted once in the root layout; opened from any Settings button. */
export function SettingsHost() {
  const t = useT();
  const { settingsOpen, settingsTab, closeSettings, openSettings } = useUI();
  const googleToken = useGoogle((s) => s.token);
  const notionToken = useSettings((s) => s.notionToken);
  const motionLevel = useSettings((s) => s.motion);
  const prefersReduced = useReducedMotion();
  const noMotion = motionLevel === "off" || prefersReduced;
  const hasActiveConnection = Boolean(googleToken || notionToken);

  return (
    <MotionConfig reducedMotion={resolveReducedMotionMode(motionLevel)}>
      <Dialog
        open={settingsOpen}
        onClose={closeSettings}
        title={t("Settings")}
        size="lg"
        fixedHeight
        subheader={
          <SettingsTabs
            activeTab={settingsTab}
            onSelect={(tab) => openSettings(tab)}
            hasActiveConnection={hasActiveConnection}
          />
        }
        bodyClassName="bg-desk px-4 py-4 sm:px-5 sm:py-5"
      >
        <motion.div
          key={settingsTab}
          role="tabpanel"
          id={`settings-panel-${settingsTab}`}
          aria-labelledby={`settings-tab-${settingsTab}`}
          initial={noMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: noMotion ? 0 : 0.14, ease: PANEL_EASE }}
        >
          {settingsTab === "look" && <LookTab />}
          {settingsTab === "tasks" && <TasksTab />}
          {settingsTab === "connections" && (
            <div className="space-y-4">
              <GoogleCalendarSection />
              <NotionSection />
            </div>
          )}
          {settingsTab === "data" && <DataTab />}
        </motion.div>
      </Dialog>
    </MotionConfig>
  );
}

function ModeThumb({ id }: { id: ThemeId }) {
  if (id === "system") {
    return (
      <span aria-hidden="true" className="relative flex h-11 w-full overflow-hidden rounded-[6px] border border-line">
        <span className="flex w-1/2 flex-col justify-between bg-[#f6f6f4] p-1.5">
          <span className="h-1.5 w-4 rounded-full bg-[#1d1e22]/75" />
          <span className="rounded-[3px] border border-[#e2e2de] bg-white p-1">
            <span className="block h-1 w-full rounded-full bg-[#1d1e22]/30" />
          </span>
        </span>
        <span className="flex w-1/2 flex-col justify-between bg-[#121316] p-1.5">
          <span className="h-1.5 w-3 rounded-full bg-accent" />
          <span className="rounded-[3px] border border-[#2a2c32] bg-[#1a1b1f] p-1">
            <span className="block h-1 w-full rounded-full bg-[#ececee]/35" />
          </span>
        </span>
      </span>
    );
  }
  const dark = id === "dark";
  return (
    <span
      aria-hidden="true"
      className={`flex h-11 w-full flex-col justify-between rounded-[6px] border p-1.5 ${
        dark ? "border-[#2a2c32] bg-[#121316]" : "border-[#e2e2de] bg-[#f6f6f4]"
      }`}
    >
      <span className="flex items-center gap-1">
        <span className="h-1.5 w-3 rounded-full bg-accent" />
        <span className={`h-1.5 w-6 rounded-full ${dark ? "bg-[#ececee]/65" : "bg-[#1d1e22]/65"}`} />
      </span>
      <span
        className={`flex items-center gap-1 rounded-[3px] border px-1.5 py-1 ${
          dark ? "border-[#2a2c32] bg-[#1a1b1f]" : "border-[#e2e2de] bg-white"
        }`}
      >
        <span className={`h-1 w-8 rounded-full ${dark ? "bg-[#ececee]/35" : "bg-[#1d1e22]/30"}`} />
        <span className={`ml-auto h-1 w-3 rounded-full ${dark ? "bg-[#9b9ea6]/45" : "bg-[#62656d]/35"}`} />
      </span>
    </span>
  );
}

const MODE_ICON: Record<ThemeId, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const CANVAS_OPTIONS: { id: CanvasBg; label: string }[] = [
  { id: "dots", label: "Dots" },
  { id: "grid", label: "Grid" },
  { id: "plain", label: "Plain" },
];

function LookTab() {
  const t = useT();
  const s = useSettings();
  const isDark = resolveMode(normalizeTheme(s.theme)) === "dark";

  return (
    <div className="space-y-5">
      <AppearancePreview canvasBg={s.canvasBg} shape={s.defaultShape} />

      <SettingGroup title={t("Theme & accent")}>
        <SettingRow title={t("Mode")} layout="stack">
          <div role="radiogroup" aria-label={t("Mode")} className="grid grid-cols-3 gap-2.5">
            {THEMES.map((theme) => {
              const active = s.theme === theme.id;
              const Icon = MODE_ICON[theme.id];
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => s.set({ theme: theme.id })}
                  className={`flex flex-col gap-2 rounded-[8px] border p-2 text-left transition-colors duration-150 ${
                    active
                      ? "border-ink bg-sunken/70 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
                      : "border-line/85 bg-paper text-muted hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  <ModeThumb id={theme.id} />
                  <span className="flex items-center gap-1.5 px-0.5 text-[12px] font-medium">
                    <Icon size={13} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{t(theme.name)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </SettingRow>

        <SettingRow
          title={t("Highlighter")}
          hint={t("Marks what needs you now: today, the current time and the task to do first.")}
          layout="stack"
        >
          <div role="radiogroup" aria-label={t("Highlighter color")} className="flex flex-wrap gap-2">
            {HIGHLIGHTERS.map((h) => {
              const active = s.accent === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => s.set({ accent: h.id })}
                  className={`inline-flex items-center gap-2 rounded-[8px] border px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "border-ink bg-sunken/70 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
                      : "border-line/85 bg-paper text-muted hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-5 shrink-0 -skew-x-6 rounded-[2px]"
                    style={{ background: isDark ? h.dark : h.light }}
                  />
                  <span>{t(h.name)}</span>
                </button>
              );
            })}
          </div>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t("Plan view")}>
        <SettingRow
          title={t("Card shape")}
          hint={t("How tasks look on the Plan view. You can still change a single task.")}
          layout="stack"
        >
          <ShapePicker value={s.defaultShape} onChange={(v) => v && s.set({ defaultShape: v })} />
        </SettingRow>

        <SettingRow title={t("Plan background")} layout="stack">
          <div role="radiogroup" aria-label={t("Plan background")} className="grid grid-cols-3 gap-2.5">
            {CANVAS_OPTIONS.map((opt) => {
              const active = s.canvasBg === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => s.set({ canvasBg: opt.id })}
                  className={`flex flex-col items-center gap-1.5 rounded-[8px] border p-2 text-[12px] font-medium transition-colors duration-150 ${
                    active
                      ? "border-ink bg-sunken/70 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
                      : "border-line/85 bg-paper text-muted hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    data-bg={opt.id}
                    className="canvas-bg block h-10 w-full rounded-[5px] border border-line"
                  />
                  <span>{t(opt.label)}</span>
                </button>
              );
            })}
          </div>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t("General")}>
        <SettingRow title={t("Language")} layout="inline">
          <Segmented<Lang>
            label={t("Language")}
            value={s.language}
            onChange={(language) => s.set({ language })}
            options={LANGS.map((l) => ({ id: l.id, label: l.label }))}
          />
        </SettingRow>

        <SettingRow
          title={t("Animations")}
          hint={t("Turn off to remove all animations. Your device’s reduce-motion setting is always respected.")}
          layout="switch"
          controlId="setting-animations"
        >
          <Switch
            id="setting-animations"
            checked={s.motion !== "off"}
            onChange={(on) => s.set({ motion: on ? "subtle" : "off" })}
          />
        </SettingRow>
      </SettingGroup>
    </div>
  );
}

function TasksTab() {
  const t = useT();
  const s = useSettings();

  return (
    <div className="space-y-5">
      <SettingGroup title={t("Workspace")}>
        <SettingRow
          title={t("Student mode")}
          hint={t("Show subjects, classes and exams. Turn off if you only use projects.")}
          layout="switch"
          controlId="setting-student-mode"
        >
          <Switch
            id="setting-student-mode"
            checked={s.studentMode}
            onChange={(studentMode) => s.set({ studentMode })}
          />
        </SettingRow>

        <SettingRow
          title={t("Task order")}
          hint={t("Lock tasks until the ones before them are done.")}
          layout="switch"
          controlId="setting-lock-flow"
        >
          <Switch
            id="setting-lock-flow"
            checked={s.lockFlow}
            onChange={(lockFlow) => s.set({ lockFlow })}
          />
        </SettingRow>

        <SettingRow
          title={t("Draw with finger")}
          hint={t("Allow finger touch to draw in notebooks. When off, fingers only scroll and zoom.")}
          layout="switch"
          controlId="setting-finger-draws"
        >
          <Switch
            id="setting-finger-draws"
            checked={s.inkFingerDraws}
            onChange={(inkFingerDraws) => s.set({ inkFingerDraws })}
          />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t("Schedule & calendar")}>
        <SettingRow
          title={t("Working hours")}
          hint={t("Shown as the open area in the Calendar view. Times outside are shaded.")}
          layout="inline"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="time"
              value={s.dayStart}
              onChange={(e) => e.target.value && s.set({ dayStart: e.target.value })}
              className={`${inputBaseClass} tabular w-[124px] max-w-full py-1.5 text-[13px]`}
              aria-label={t("Work starts")}
            />
            <span aria-hidden="true" className="text-sm text-muted">
              –
            </span>
            <input
              type="time"
              value={s.dayEnd}
              onChange={(e) => e.target.value && s.set({ dayEnd: e.target.value })}
              className={`${inputBaseClass} tabular w-[124px] max-w-full py-1.5 text-[13px]`}
              aria-label={t("Work ends")}
            />
          </div>
        </SettingRow>

        <SettingRow
          title={t("Default task length")}
          hint={t("Used when you pick a start time or click the calendar.")}
          layout="inline"
        >
          <Segmented<string>
            label={t("Default task length")}
            size="sm"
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
        </SettingRow>

        <SettingRow title={t("Week starts on")} layout="inline">
          <Segmented<string>
            label={t("Week starts on")}
            size="sm"
            value={String(s.weekStartsOn)}
            onChange={(v) => s.set({ weekStartsOn: Number(v) as 0 | 1 })}
            options={[
              { id: "1", label: t("Monday") },
              { id: "0", label: t("Sunday") },
            ]}
          />
        </SettingRow>

        <SettingRow title={t("Clock")} layout="inline">
          <Segmented<string>
            label={t("Clock")}
            size="sm"
            value={s.use24h ? "24" : "12"}
            onChange={(v) => s.set({ use24h: v === "24" })}
            options={[
              { id: "24", label: t("24-hour") },
              { id: "12", label: t("12-hour") },
            ]}
          />
        </SettingRow>
      </SettingGroup>
    </div>
  );
}

function DataTab() {
  const t = useT();
  const router = useRouter();
  const resetSettings = useSettings((s) => s.reset);
  const { status, email, sync, pending: pendingSync } = useAuth();
  const { exportAll, importAll } = useUniverseStore.getState();
  const closeSettings = useUI((s) => s.closeSettings);
  const openHistory = useUI((s) => s.openHistory);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupFile | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const account = describeAccountSummary({
    syncConfigured,
    status,
    email,
    sync,
    pending: pendingSync,
  });

  const accountHint =
    account.hintKey === "offline-pending"
      ? t("You’re offline · {n} pending", { n: account.pendingCount })
      : t(account.hintKey);

  const accountDot =
    account.tone === "success" ? "bg-success" : account.tone === "danger" ? "bg-danger" : "bg-muted/45";

  const doExport = async () => {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `todo-universe-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(t("Backup saved"), "success");
  };

  const onFile = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as BackupFile;
      if (data.app !== "todo-universe" || !Array.isArray(data.universes)) throw new Error("bad file");
      setPendingBackup(data);
    } catch {
      toast(t("That file isn’t a TODO UNIVERSE backup."), "error");
    }
  };

  return (
    <div className="space-y-5">
      <SettingGroup title={t("Account & sync")}>
        <div className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[14px] font-medium leading-snug text-ink">
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${accountDot}`} />
              <span className="truncate">{account.titleText ?? t(account.titleKey)}</span>
            </p>
            <p className={`mt-0.5 text-[12.5px] leading-relaxed ${account.tone === "danger" ? "text-danger" : "text-muted"}`}>
              {accountHint}
            </p>
          </div>
          {account.actionKey && (
            <div className="shrink-0">
              <Button
                size="sm"
                variant="paper"
                onClick={() => {
                  closeSettings();
                  router.push("/login");
                }}
              >
                {t(account.actionKey)}
                <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      </SettingGroup>

      <SettingGroup title={t("History & backup")}>
        <SettingRow
          title={t("History")}
          hint={t("View recent changes and restore previous versions from the last 30 days.")}
          layout="inline"
        >
          <Button
            size="sm"
            variant="paper"
            onClick={() => {
              closeSettings();
              openHistory();
            }}
          >
            <History size={15} strokeWidth={2} aria-hidden="true" /> {t("Open history")}
          </Button>
        </SettingRow>

        <SettingRow
          title={t("Back up")}
          hint={t("Everything is saved in this browser. Download a copy to keep it safe or move it to another device.")}
          layout="inline"
        >
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="paper" onClick={doExport}>
              <Download size={15} strokeWidth={2} aria-hidden="true" /> {t("Download backup")}
            </Button>
            <Button size="sm" variant="paper" onClick={() => fileRef.current?.click()}>
              <Upload size={15} strokeWidth={2} aria-hidden="true" /> {t("Restore from file")}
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
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t("Reset")} tone="danger">
        <SettingRow
          title={t("Reset preferences")}
          hint={t("Restore appearance, task, and calendar preferences to defaults. Your tasks, notes, and connections stay safe.")}
          layout="inline"
        >
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex h-8 shrink-0 select-none items-center gap-1.5 rounded-[6px] border border-danger/25 bg-danger/10 px-3 text-[13px] font-medium text-danger transition-colors duration-150 hover:bg-danger/15 active:opacity-85"
          >
            <RotateCcw size={14} strokeWidth={2} aria-hidden="true" /> {t("Reset")}
          </button>
        </SettingRow>
      </SettingGroup>

      <ConfirmDialog
        open={!!pendingBackup}
        title={t("Restore backup?")}
        message={t("This replaces everything here with the {n} project(s) from the backup.", { n: pendingBackup?.universes.length ?? 0 })}
        confirmLabel={t("Replace and restore")}
        onClose={() => setPendingBackup(null)}
        onConfirm={async () => {
          if (!pendingBackup) return;
          await importAll(pendingBackup, "replace");
          toast(t("Backup restored"), "success");
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        title={t("Reset preferences?")}
        message={t("This restores appearance, task, and calendar settings to defaults. Your tasks and connections won’t be touched.")}
        confirmLabel={t("Reset")}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          resetSettings();
          toast(t("Settings reset to defaults"), "success");
        }}
      />
    </div>
  );
}
