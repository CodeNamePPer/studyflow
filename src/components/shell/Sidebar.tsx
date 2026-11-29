"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarCheck2, FolderKanban, GraduationCap, Inbox, Plus, Settings2 } from "lucide-react";
import { useMemo, useState } from "react";
import { UniverseDialog } from "@/components/gallery/UniverseDialog";
import { SubjectDialog } from "@/components/subjects/SubjectDialog";
import { useNow } from "@/lib/hooks";
import { currentSemester } from "@/lib/study";
import type { Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { isOverdue, toDateStr } from "@/lib/time";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { AccountStatus } from "./AccountStatus";
import { useT } from "@/lib/i18n/useT";

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${
        active ? "bg-paper font-medium text-ink shadow-ink-sm" : "text-muted hover:bg-paper/60 hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

function SpaceLink({ space, href, pathname, due }: { space: Universe; href: string; pathname: string; due: number }) {
  const active = pathname === href;
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${
          active ? "bg-paper font-medium shadow-ink-sm" : "text-ink/80 hover:bg-paper/60"
        }`}
      >
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: space.color }} />
        {space.type === "subject" && space.code && <span className="tabular shrink-0 text-xs font-semibold text-muted">{space.code}</span>}
        <span className="truncate">{space.name}</span>
        {due > 0 && <span className="tabular ml-auto text-xs text-muted">{due}</span>}
      </Link>
    </li>
  );
}

export function Sidebar() {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const universes = useUniverseStore((s) => s.universes);
  const nodes = useUniverseStore((s) => s.nodes);
  const createUniverse = useUniverseStore((s) => s.createUniverse);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const openSettings = useUI((s) => s.openSettings);
  const semesters = useUniverseStore((s) => s.semesters);
  const studentMode = useSettings((s) => s.studentMode);
  const language = useSettings((s) => s.language);
  const setSettings = useSettings((s) => s.set);
  const [creating, setCreating] = useState(false);
  const [creatingSubject, setCreatingSubject] = useState(false);
  const now = useNow();

  const sorted = useMemo(() => Object.values(universes).sort((a, b) => a.name.localeCompare(b.name)), [universes]);
  const projects = studentMode ? sorted.filter((u) => u.type !== "subject") : sorted;
  // this semester's subjects, plus any not in a semester
  const current = useMemo(() => (now ? currentSemester(Object.values(semesters), toDateStr(new Date(now))) : null), [semesters, now]);
  const subjects = studentMode
    ? sorted
        .filter((u) => u.type === "subject" && (!u.semesterId || !semesters[u.semesterId] || u.semesterId === current?.id))
        .sort((a, b) => (a.code || a.name).localeCompare(b.code || b.name))
    : [];

  const inboxCount = useMemo(
    () => Object.values(nodes).filter((n) => n.kind === "task" && n.universeId === null && n.status !== "done").length,
    [nodes],
  );

  // open tasks due today or earlier, per project
  const dueCount = useMemo(() => {
    const m = new Map<string, number>();
    if (!now) return m;
    const today = toDateStr(new Date(now));
    for (const n of Object.values(nodes)) {
      if (n.kind !== "task" || n.status === "done" || !n.date || !n.universeId) continue;
      if (n.date < today || n.date === today || isOverdue(n)) m.set(n.universeId, (m.get(n.universeId) ?? 0) + 1);
    }
    return m;
  }, [nodes, now]);

  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sunken px-3 py-4 lg:flex">
      <div className="mb-5 flex items-center justify-between px-2.5">
        <span className="text-[15px] font-semibold">StudyFlow</span>
        <button
          type="button"
          onClick={() => setSettings({ language: language === "th" ? "en" : "th" })}
          aria-label={t("Switch language")}
          title={t("Switch language")}
          className="rounded border border-line bg-paper px-1.5 py-0.5 text-[11px] font-semibold text-muted transition-colors hover:border-ink/40 hover:text-ink"
        >
          {language === "th" ? "TH" : "EN"}
        </button>
      </div>

      <button
        type="button"
        onClick={() => setQuickAdd(true)}
        className="mb-4 flex h-9 items-center gap-2 rounded-md bg-ink px-3 text-sm font-medium text-paper transition-colors hover:bg-ink/85"
      >
        <Plus size={16} strokeWidth={2} />
        {t("Add task")}
        <kbd className="ml-auto rounded border border-paper/25 px-1.5 text-[11px] font-normal text-paper/70">Q</kbd>
      </button>

      <nav aria-label={t("Main")} className="space-y-0.5">
        <NavLink href="/" active={pathname === "/"}>
          <CalendarCheck2 size={16} strokeWidth={2} />
          {t("Today")}
        </NavLink>
        <NavLink href="/inbox" active={pathname === "/inbox"}>
          <Inbox size={16} strokeWidth={2} />
          {t("Inbox")}
          {inboxCount > 0 && <span className="tabular ml-auto text-xs text-muted">{inboxCount}</span>}
        </NavLink>
        {studentMode && (
          <NavLink href="/subjects" active={pathname === "/subjects"}>
            <GraduationCap size={16} strokeWidth={2} />
            {t("Subjects")}
          </NavLink>
        )}
        <NavLink href="/projects" active={pathname === "/projects"}>
          <FolderKanban size={16} strokeWidth={2} />
          {t("Projects")}
        </NavLink>
      </nav>

      <div className="mt-6 flex min-h-0 flex-1 flex-col overflow-y-auto">
        {studentMode && (
          <>
            <div className="mb-1 flex items-center justify-between px-2.5">
              <span className="text-xs text-muted">{current ? current.name : t("Your subjects")}</span>
              <button
                type="button"
                aria-label={t("New subject")}
                title={t("New subject")}
                onClick={() => setCreatingSubject(true)}
                className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-paper hover:text-ink"
              >
                <Plus size={14} strokeWidth={2} />
              </button>
            </div>
            <ul className="mb-5 space-y-0.5">
              {subjects.map((s) => (
                <SpaceLink key={s.id} space={s} href={`/subjects/${s.id}`} pathname={pathname} due={dueCount.get(s.id) ?? 0} />
              ))}
              {subjects.length === 0 && <li className="px-2.5 text-xs text-muted">{t("No subjects yet.")}</li>}
            </ul>
          </>
        )}
        <div className="mb-1 flex items-center justify-between px-2.5">
          <span className="text-xs text-muted">{t("Your projects")}</span>
          <button
            type="button"
            aria-label={t("New project")}
            title={t("New project")}
            onClick={() => setCreating(true)}
            className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-paper hover:text-ink"
          >
            <Plus size={14} strokeWidth={2} />
          </button>
        </div>
        <ul className="space-y-0.5">
          {projects.map((p) => (
            <SpaceLink key={p.id} space={p} href={`/projects/${p.id}`} pathname={pathname} due={dueCount.get(p.id) ?? 0} />
          ))}
          {projects.length === 0 && <li className="px-2.5 text-xs text-muted">{t("No projects yet.")}</li>}
        </ul>
      </div>

      <div className="mt-3 space-y-1 border-t border-line pt-3">
        <AccountStatus />
        <button
          type="button"
          onClick={() => openSettings()}
          className="flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted hover:bg-paper/60 hover:text-ink"
        >
          <Settings2 size={16} strokeWidth={2} />
          {t("Settings")}
        </button>
      </div>

      <SubjectDialog
        open={creatingSubject}
        semesterId={current?.id ?? null}
        onClose={() => setCreatingSubject(false)}
        onSaved={(id) => router.push(`/subjects/${id}`)}
      />
      <UniverseDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSave={async (draft) => {
          const id = await createUniverse(draft);
          router.push(`/projects/${id}`);
        }}
      />
    </aside>
  );
}
